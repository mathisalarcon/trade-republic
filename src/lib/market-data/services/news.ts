/**
 * Actualités.
 *
 * Choix de dimensionnement assumé : les actualités d'entreprise sont
 * récupérées **à la demande**, pas en masse. Les stocker pour les 5 560
 * sociétés de l'univers coûterait un appel par titre et par passage, soit
 * l'essentiel du quota quotidien, pour des articles que personne ne lirait.
 * Un cache de quinze minutes suffit à absorber plusieurs consultations
 * successives du même dossier par l'agent.
 *
 * Le flux général, lui, est un seul appel pour tout le monde : il est
 * rafraîchi périodiquement par le worker.
 *
 * L'offre gratuite donne un an d'historique d'actualités d'entreprise.
 * Au-delà, le fournisseur ne renvoie rien — et le service ne complète pas.
 */

import { CoverageStatus, Dataset, GlobalDataset } from "@/generated/prisma/enums"
import { prisma } from "@/lib/db/client"
import { getConfig, ttlForDataset } from "@/lib/market-data/config"
import { markFailure, markSuccess, readCoverage } from "@/lib/market-data/coverage"
import {
  ensureGlobalDataset,
  metaFromGlobalOutcome,
  resolveSymbol,
  type GlobalSpec,
} from "@/lib/market-data/ensure"
import { toMarketDataError } from "@/lib/market-data/errors"
import { availabilityFromCoverage, buildMeta, isExpired } from "@/lib/market-data/freshness"
import { getProvider } from "@/lib/market-data/providers"
import type { ProviderNewsArticle } from "@/lib/market-data/providers/types"
import { addDays, dateInZone, type IsoDate } from "@/lib/market-data/time"
import type { ReadOptions, Sourced } from "@/lib/market-data/types"

export type NewsArticleView = {
  id: number
  headline: string
  summary: string | null
  publisher: string | null
  url: string | null
  imageUrl: string | null
  category: string | null
  publishedAt: Date
  /** Titres auxquels le fournisseur rattache l'article. */
  related: string | null
}

export type CompanyNewsRange = {
  /** Début de la plage demandée, au format `YYYY-MM-DD`. */
  from?: IsoDate
  to?: IsoDate
  limit?: number
}

/**
 * Actualités d'une entreprise sur une plage de dates.
 *
 * Trois raisons d'appeler le fournisseur, et aucune autre : le cache a
 * expiré, l'appelant force le rafraîchissement, ou la plage demandée est plus
 * ancienne que le plus vieil article déjà stocké pour ce titre. Ce dernier
 * cas est le seul moyen honnête de répondre à « donne-moi les actualités de
 * mars » quand on n'a en base que celles de décembre.
 */
export async function getCompanyNews(
  symbol: string,
  range: CompanyNewsRange = {},
  options: ReadOptions = {}
): Promise<Sourced<NewsArticleView[]>> {
  const config = getConfig()
  const ref = await resolveSymbol(symbol)
  const provider = getProvider()

  const now = new Date()
  const lookbackDays = Math.min(config.news.defaultLookbackDays, config.news.maxLookbackDays)
  const to = range.to ?? dateInZone(now, "UTC")
  const from = range.from ?? dateInZone(addDays(now, -lookbackDays), "UTC")
  const limit = Math.min(Math.max(range.limit ?? 25, 1), 250)

  const policy = options.policy ?? "cache-first"
  const coverage = await readCoverage(ref.id, Dataset.COMPANY_NEWS)

  // Le plus ancien article stocké borne ce que le cache peut honorer.
  const oldestStored = await prisma.newsArticle.findFirst({
    where: { links: { some: { symbolId: ref.id } } },
    orderBy: { publishedAt: "asc" },
    select: { publishedAt: true },
  })

  const rangeStart = new Date(`${from}T00:00:00.000Z`)
  const rangeNotCovered =
    oldestStored === null || rangeStart.getTime() < oldestStored.publishedAt.getTime()

  const shouldFetch =
    policy !== "cache-only" &&
    (policy === "force-refresh" || coverage.fetchedAt === null || isExpired(coverage.expiresAt) || rangeNotCovered)

  let fetched = false
  let errorNote: string | null = null

  if (shouldFetch) {
    try {
      const articles = await provider.getCompanyNews(
        ref.symbol,
        { from, to },
        { priority: options.priority ?? "interactive", symbol: ref.symbol, signal: undefined }
      )
      await storeArticles(articles, ref.id)
      await markSuccess(ref.id, Dataset.COMPANY_NEWS, { fieldCount: articles.length, empty: articles.length === 0 })
      fetched = true
    } catch (error) {
      const normalized = toMarketDataError(error, "/company-news")
      await markFailure(ref.id, Dataset.COMPANY_NEWS, normalized.code)
      errorNote =
        normalized.code === "quota_exhausted"
          ? "Quota saturé : actualités servies depuis la base, non rafraîchies."
          : `Échec de rafraîchissement des actualités (${normalized.code}).`
    }
  }

  const rows = await prisma.newsArticle.findMany({
    where: {
      links: { some: { symbolId: ref.id } },
      publishedAt: { gte: rangeStart, lte: new Date(`${to}T23:59:59.999Z`) },
    },
    orderBy: { publishedAt: "desc" },
    take: limit,
  })

  const refreshed = await readCoverage(ref.id, Dataset.COMPANY_NEWS)
  const notes: string[] = []
  if (errorNote) notes.push(errorNote)
  if (rows.length === 0 && refreshed.status === CoverageStatus.OK) {
    notes.push(`Aucun article publié par le fournisseur pour ${ref.symbol} entre le ${from} et le ${to}.`)
  }

  return {
    data: rows.map(toArticleView),
    meta: buildMeta({
      endpoint: "/company-news",
      origin: rows.length === 0 ? "none" : fetched ? "provider" : "database",
      availability: availabilityFromCoverage(refreshed.status),
      fetchedAt: refreshed.fetchedAt,
      dataAt: rows[0]?.publishedAt ?? null,
      ttlSeconds: ttlForDataset(Dataset.COMPANY_NEWS),
      notes,
    }),
  }
}

// ---------------------------------------------------------------------------
// Flux général
// ---------------------------------------------------------------------------

function generalNewsSpec(category: string): GlobalSpec<ProviderNewsArticle[]> {
  return {
    dataset: GlobalDataset.GENERAL_NEWS,
    capability: "generalNews",
    fetch: (context) => getProvider().getGeneralNews(category, context),
    persist: async (articles) => {
      await storeArticles(articles, null)
      return { itemCount: articles.length }
    },
  }
}

/** Flux général d'actualités de marché. */
export async function getGeneralNews(
  options: ReadOptions & { category?: string; limit?: number } = {}
): Promise<Sourced<NewsArticleView[]>> {
  const category = options.category ?? getConfig().news.generalCategory
  const outcome = await ensureGlobalDataset(generalNewsSpec(category), options)

  const rows = await prisma.newsArticle.findMany({
    where: { category },
    orderBy: { publishedAt: "desc" },
    take: Math.min(Math.max(options.limit ?? 30, 1), 200),
  })

  return {
    data: rows.map(toArticleView),
    meta: metaFromGlobalOutcome(GlobalDataset.GENERAL_NEWS, outcome, {
      hasData: rows.length > 0,
      dataAt: rows[0]?.publishedAt ?? null,
    }),
  }
}

// ---------------------------------------------------------------------------
// Écriture
// ---------------------------------------------------------------------------

/**
 * Stocke les articles et, le cas échéant, les rattache à un titre.
 *
 * Le rattachement passe par une table de liaison : un même article peut
 * concerner plusieurs sociétés, et le dupliquer par titre ferait grossir la
 * base sans rien apporter.
 */
async function storeArticles(articles: readonly ProviderNewsArticle[], symbolId: number | null): Promise<void> {
  const source = getProvider().name
  const fetchedAt = new Date()

  for (const article of articles) {
    const data = {
      category: article.category,
      publishedAt: article.publishedAt,
      headline: article.headline,
      summary: article.summary,
      publisher: article.publisher,
      url: article.url,
      imageUrl: article.imageUrl,
      related: article.related,
      fetchedAt,
    }

    const stored = await prisma.newsArticle.upsert({
      where: { source_providerId: { source, providerId: article.providerId } },
      create: { source, providerId: article.providerId, ...data },
      update: data,
      select: { id: true },
    })

    if (symbolId !== null) {
      await prisma.newsLink.upsert({
        where: { articleId_symbolId: { articleId: stored.id, symbolId } },
        create: { articleId: stored.id, symbolId },
        update: {},
      })
    }
  }
}

function toArticleView(row: {
  id: number
  headline: string
  summary: string | null
  publisher: string | null
  url: string | null
  imageUrl: string | null
  category: string | null
  publishedAt: Date
  related: string | null
}): NewsArticleView {
  return {
    id: row.id,
    headline: row.headline,
    summary: row.summary,
    publisher: row.publisher,
    url: row.url,
    imageUrl: row.imageUrl,
    category: row.category,
    publishedAt: row.publishedAt,
    related: row.related,
  }
}

/**
 * Purge les articles hors période de conservation.
 *
 * Les conditions d'utilisation de Finnhub interdisent la redistribution et
 * imposent la suppression des données à la fin de l'accès : borner
 * l'accumulation est autant une hygiène de base qu'une obligation.
 */
export async function pruneNews(): Promise<number> {
  const cutoff = addDays(new Date(), -getConfig().retention.newsDays)
  const result = await prisma.newsArticle.deleteMany({ where: { publishedAt: { lt: cutoff } } })
  return result.count
}
