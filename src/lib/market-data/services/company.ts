/**
 * Données d'entreprise : profil, fondamentaux, analystes, initiés, dépôts.
 *
 * Chaque lecture suit le même contrat : la donnée vient de la base, est
 * rafraîchie si son TTL est dépassé, et arrive accompagnée de sa provenance.
 * Rien n'est calculé ici qui ne soit déjà en base — les agrégats ont été
 * dérivés à l'écriture (cf. `datasets.ts`), ce qui garantit qu'un consensus
 * affiché correspond toujours aux avis stockés.
 *
 * `getCompanyOverview` assemble tout en un appel : c'est la vue qu'un agent
 * utilise pour instruire un dossier, avec une fraîcheur par section plutôt
 * qu'une fraîcheur globale qui mentirait sur la moitié des champs.
 */

import { Dataset } from "@/generated/prisma/enums"
import { prisma } from "@/lib/db/client"
import { ttlForDataset } from "@/lib/market-data/config"
import {
  earningsSurprisesSpec,
  filingsSpec,
  fundamentalsSpec,
  insiderSentimentSpec,
  insiderTransactionsSpec,
  peersSpec,
  profileSpec,
  recommendationsSpec,
} from "@/lib/market-data/datasets"
import { ensureDataset, metaFromOutcome, resolveSymbol, type SymbolRef } from "@/lib/market-data/ensure"
import { missingMeta } from "@/lib/market-data/freshness"
import { FINNHUB_CAPABILITIES } from "@/lib/market-data/providers/finnhub/capabilities"
import type { Capability, CapabilityKey } from "@/lib/market-data/providers/types"
import type { ReadOptions, Sourced, SymbolIdentity } from "@/lib/market-data/types"
import { decimalToNumber, millionsToUnits } from "@/lib/market-data/units"

// ---------------------------------------------------------------------------
// Profil
// ---------------------------------------------------------------------------

export type CompanyProfileView = {
  symbol: string
  name: string | null
  country: string | null
  currency: string | null
  exchangeName: string | null
  /** Secteur au sens du fournisseur. Ce n'est pas une nomenclature GICS. */
  industry: string | null
  ipoDate: Date | null
  /** Capitalisation en unités de `currency` (et non en millions). */
  marketCap: number | null
  marketCapMillions: number | null
  sharesOutstandingMillions: number | null
  floatingSharesMillions: number | null
  logoUrl: string | null
  websiteUrl: string | null
  phone: string | null
  /**
   * `true` quand le fournisseur ne publie pas de profil pour ce titre — le
   * cas de tous les ETF. Ce n'est pas une erreur de récupération.
   */
  hasNoProfile: boolean
}

export async function getProfile(
  symbol: string,
  options: ReadOptions = {}
): Promise<Sourced<CompanyProfileView | null>> {
  const ref = await resolveSymbol(symbol)
  const outcome = await ensureDataset(ref, profileSpec, options)
  const row = await prisma.companyProfile.findUnique({ where: { symbolId: ref.id } })

  if (!row) {
    return { data: null, meta: metaFromOutcome(Dataset.PROFILE, outcome, { hasData: false }) }
  }

  const marketCapMillions = decimalToNumber(row.marketCapMillions)
  const notes = row.isEmpty
    ? ["Le fournisseur ne publie pas de profil d'entreprise pour ce titre (cas des ETF)."]
    : []

  return {
    data: {
      symbol: ref.symbol,
      name: row.name,
      country: row.country,
      currency: row.currency,
      exchangeName: row.exchangeName,
      industry: row.industry,
      ipoDate: row.ipoDate,
      marketCap: millionsToUnits(marketCapMillions),
      marketCapMillions,
      sharesOutstandingMillions: decimalToNumber(row.sharesOutstandingMillions),
      floatingSharesMillions: decimalToNumber(row.floatingSharesMillions),
      logoUrl: row.logoUrl,
      websiteUrl: row.websiteUrl,
      phone: row.phone,
      hasNoProfile: row.isEmpty,
    },
    meta: metaFromOutcome(Dataset.PROFILE, outcome, { hasData: true, notes }),
  }
}

// ---------------------------------------------------------------------------
// Fondamentaux
// ---------------------------------------------------------------------------

export type FundamentalsView = {
  symbol: string
  /**
   * Métriques normalisées : ratios en décimal, montants en devise de
   * cotation, volumes et valeur d'entreprise en millions.
   */
  metrics: Record<string, number | Date | null>
  /** Réponse brute du fournisseur, aux unités d'origine. */
  raw: unknown
  /** Séries annuelles et trimestrielles publiées avec les métriques. */
  series: unknown
  /**
   * Nombre de métriques non nulles reçues. Mesure de complétude : 19 pour un
   * ETF ou une micro-capitalisation (métriques de prix seules), jusqu'à 97
   * pour une société de taille moyenne.
   */
  metricCount: number
}

export async function getFundamentals(
  symbol: string,
  options: ReadOptions = {}
): Promise<Sourced<FundamentalsView | null>> {
  const ref = await resolveSymbol(symbol)
  const outcome = await ensureDataset(ref, fundamentalsSpec, options)
  const row = await prisma.fundamentals.findUnique({ where: { symbolId: ref.id } })

  if (!row) {
    return { data: null, meta: metaFromOutcome(Dataset.FUNDAMENTALS, outcome, { hasData: false }) }
  }

  const { symbolId, rawMetrics, series, metricCount, source, fetchedAt, ...metrics } = row
  void symbolId
  void source

  const notes: string[] = []
  if (metricCount > 0 && metricCount <= 20) {
    notes.push(
      `Complétude faible : ${metricCount} métriques publiées, essentiellement ` +
        "des indicateurs de prix. Aucun ratio comptable exploitable pour ce titre."
    )
  }

  return {
    data: {
      symbol: ref.symbol,
      metrics: {
        ...metrics,
        enterpriseValueMillions: decimalToNumber(row.enterpriseValueMillions),
      },
      raw: rawMetrics,
      series,
      metricCount,
    },
    meta: metaFromOutcome(Dataset.FUNDAMENTALS, outcome, {
      hasData: true,
      dataAt: fetchedAt,
      notes,
    }),
  }
}

// ---------------------------------------------------------------------------
// Analystes
// ---------------------------------------------------------------------------

export type AnalystView = {
  symbol: string
  consensus: {
    period: Date
    strongBuy: number
    buy: number
    hold: number
    sell: number
    strongSell: number
    analystCount: number
    /** 1 = achat fort unanime, 5 = vente forte unanime. */
    consensusScore: number
  } | null
  history: {
    period: Date
    strongBuy: number
    buy: number
    hold: number
    sell: number
    strongSell: number
  }[]
  /**
   * Capacités d'analyse non disponibles sur l'offre en cours, avec leur
   * raison. Déclarées explicitement pour que l'agent ne confonde jamais
   * « aucun objectif de cours publié » et « objectifs de cours inaccessibles ».
   */
  unavailable: { capability: CapabilityKey; endpoint: string | null; reason: string }[]
}

const PREMIUM_ANALYST_CAPABILITIES: CapabilityKey[] = [
  "priceTargets",
  "upgradeDowngrade",
  "analystEstimates",
]

export async function getAnalystView(
  symbol: string,
  options: ReadOptions = {}
): Promise<Sourced<AnalystView>> {
  const ref = await resolveSymbol(symbol)
  const outcome = await ensureDataset(ref, recommendationsSpec, options)

  const [summary, trends] = await Promise.all([
    prisma.recommendationSummary.findUnique({ where: { symbolId: ref.id } }),
    prisma.recommendationTrend.findMany({
      where: { symbolId: ref.id },
      orderBy: { period: "desc" },
      take: 24,
    }),
  ])

  return {
    data: {
      symbol: ref.symbol,
      consensus: summary
        ? {
            period: summary.period,
            strongBuy: summary.strongBuy,
            buy: summary.buy,
            hold: summary.hold,
            sell: summary.sell,
            strongSell: summary.strongSell,
            analystCount: summary.analystCount,
            consensusScore: summary.consensusScore,
          }
        : null,
      history: trends.map((trend) => ({
        period: trend.period,
        strongBuy: trend.strongBuy,
        buy: trend.buy,
        hold: trend.hold,
        sell: trend.sell,
        strongSell: trend.strongSell,
      })),
      unavailable: describeUnavailable(PREMIUM_ANALYST_CAPABILITIES),
    },
    meta: metaFromOutcome(Dataset.RECOMMENDATIONS, outcome, {
      hasData: summary !== null,
      dataAt: summary?.period ?? null,
    }),
  }
}

export type EarningsView = {
  symbol: string
  summary: {
    lastPeriod: Date | null
    lastSurpriseRatio: number | null
    avgSurpriseRatio: number | null
    beatCount: number
    periodCount: number
  } | null
  surprises: {
    period: Date
    year: number | null
    quarter: number | null
    epsActual: number | null
    epsEstimate: number | null
    /** Surprise relative en ratio décimal. */
    surpriseRatio: number | null
  }[]
}

/**
 * Résultats publiés contre consensus.
 *
 * Uniquement du passé : les estimations prospectives (`/stock/eps-estimate`)
 * sont réservées aux offres payantes.
 */
export async function getEarnings(
  symbol: string,
  options: ReadOptions = {}
): Promise<Sourced<EarningsView>> {
  const ref = await resolveSymbol(symbol)
  const outcome = await ensureDataset(ref, earningsSurprisesSpec, options)

  const [summary, surprises] = await Promise.all([
    prisma.earningsSummary.findUnique({ where: { symbolId: ref.id } }),
    prisma.earningsSurprise.findMany({
      where: { symbolId: ref.id },
      orderBy: { period: "desc" },
      take: 20,
    }),
  ])

  return {
    data: {
      symbol: ref.symbol,
      summary: summary
        ? {
            lastPeriod: summary.lastPeriod,
            lastSurpriseRatio: summary.lastSurpriseRatio,
            avgSurpriseRatio: summary.avgSurpriseRatio,
            beatCount: summary.beatCount,
            periodCount: summary.periodCount,
          }
        : null,
      surprises: surprises.map((row) => ({
        period: row.period,
        year: row.year,
        quarter: row.quarter,
        epsActual: row.epsActual,
        epsEstimate: row.epsEstimate,
        surpriseRatio: row.surpriseRatio,
      })),
    },
    meta: metaFromOutcome(Dataset.EARNINGS_SURPRISES, outcome, {
      hasData: surprises.length > 0,
      dataAt: summary?.lastPeriod ?? null,
      notes: ["Résultats passés uniquement : les estimations d'analystes sont réservées aux offres payantes."],
    }),
  }
}

// ---------------------------------------------------------------------------
// Initiés
// ---------------------------------------------------------------------------

export type InsiderView = {
  symbol: string
  summary: {
    /** Moyenne du MSPR sur les trois derniers mois publiés (-100 à 100). */
    mspr3Month: number | null
    netShareChange3Month: number | null
    transactionCount3Month: number
    lastTransactionDate: Date | null
  } | null
  transactions: {
    personName: string | null
    shareChange: number | null
    shareCount: number | null
    transactionPrice: number | null
    transactionCode: string | null
    transactionDate: Date | null
    filedDate: Date | null
  }[]
  sentiment: { year: number; month: number; mspr: number | null; shareChange: number | null }[]
}

export async function getInsiderView(
  symbol: string,
  options: ReadOptions = {}
): Promise<Sourced<InsiderView>> {
  const ref = await resolveSymbol(symbol)

  // Les deux jeux sont indépendants chez le fournisseur mais répondent à la
  // même question : l'un donne les opérations, l'autre leur tendance.
  const [transactionsOutcome] = await Promise.all([
    ensureDataset(ref, insiderTransactionsSpec, options),
    ensureDataset(ref, insiderSentimentSpec, options),
  ])

  const [summary, transactions, sentiment] = await Promise.all([
    prisma.insiderSummary.findUnique({ where: { symbolId: ref.id } }),
    prisma.insiderTransaction.findMany({
      where: { symbolId: ref.id },
      orderBy: { transactionDate: "desc" },
      take: 50,
    }),
    prisma.insiderSentiment.findMany({
      where: { symbolId: ref.id },
      orderBy: [{ year: "desc" }, { month: "desc" }],
      take: 12,
    }),
  ])

  return {
    data: {
      symbol: ref.symbol,
      summary: summary
        ? {
            mspr3Month: summary.mspr3Month,
            netShareChange3Month: summary.netShareChange3Month,
            transactionCount3Month: summary.transactionCount3Month,
            lastTransactionDate: summary.lastTransactionDate,
          }
        : null,
      transactions: transactions.map((row) => ({
        personName: row.personName,
        shareChange: row.shareChange,
        shareCount: row.shareCount,
        transactionPrice: row.transactionPrice,
        transactionCode: row.transactionCode,
        transactionDate: row.transactionDate,
        filedDate: row.filedDate,
      })),
      sentiment: sentiment.map((row) => ({
        year: row.year,
        month: row.month,
        mspr: row.mspr,
        shareChange: row.shareChange,
      })),
    },
    meta: metaFromOutcome(Dataset.INSIDER_TRANSACTIONS, transactionsOutcome, {
      hasData: transactions.length > 0,
      dataAt: summary?.lastTransactionDate ?? null,
    }),
  }
}

// ---------------------------------------------------------------------------
// Dépôts réglementaires
// ---------------------------------------------------------------------------

export type FilingView = {
  accessNumber: string
  form: string | null
  filedDate: Date | null
  acceptedAt: Date | null
  reportUrl: string | null
  filingUrl: string | null
}

export async function getFilings(
  symbol: string,
  options: ReadOptions & { limit?: number } = {}
): Promise<Sourced<FilingView[]>> {
  const ref = await resolveSymbol(symbol)
  const outcome = await ensureDataset(ref, filingsSpec, options)

  const rows = await prisma.secFiling.findMany({
    where: { symbolId: ref.id },
    orderBy: { filedDate: "desc" },
    take: Math.min(Math.max(options.limit ?? 25, 1), 100),
  })

  return {
    data: rows.map((row) => ({
      accessNumber: row.accessNumber,
      form: row.form,
      filedDate: row.filedDate,
      acceptedAt: row.acceptedAt,
      reportUrl: row.reportUrl,
      filingUrl: row.filingUrl,
    })),
    meta: metaFromOutcome(Dataset.FILINGS, outcome, {
      hasData: rows.length > 0,
      dataAt: rows[0]?.filedDate ?? null,
    }),
  }
}

// ---------------------------------------------------------------------------
// Pairs
// ---------------------------------------------------------------------------

export async function getPeers(symbol: string, options: ReadOptions = {}): Promise<Sourced<string[]>> {
  const ref = await resolveSymbol(symbol)
  const outcome = await ensureDataset(ref, peersSpec, options)

  const rows = await prisma.symbolPeer.findMany({
    where: { symbolId: ref.id },
    orderBy: { rank: "asc" },
    select: { peerSymbol: true },
  })

  return {
    data: rows.map((row) => row.peerSymbol),
    meta: metaFromOutcome(Dataset.PEERS, outcome, { hasData: rows.length > 0 }),
  }
}

// ---------------------------------------------------------------------------
// Vue d'ensemble
// ---------------------------------------------------------------------------

export type CompanyOverview = {
  identity: SymbolIdentity
  profile: Sourced<CompanyProfileView | null>
  fundamentals: Sourced<FundamentalsView | null>
  analysts: Sourced<AnalystView>
  earnings: Sourced<EarningsView>
  insiders: Sourced<InsiderView>
  peers: Sourced<string[]>
  /** Capacités inaccessibles sur l'offre en cours, avec leur raison. */
  unavailable: { capability: CapabilityKey; endpoint: string | null; reason: string }[]
}

/**
 * Dossier complet d'un titre.
 *
 * Les sections sont récupérées en parallèle : chacune a son propre TTL, et
 * c'est le gouverneur de quota qui sérialise réellement les appels. Une
 * section en échec n'empêche pas les autres d'arriver — son `meta` le dit.
 */
export async function getCompanyOverview(
  symbol: string,
  options: ReadOptions = {}
): Promise<CompanyOverview> {
  const ref = await resolveSymbol(symbol)

  const [profile, fundamentals, analysts, earnings, insiders, peers] = await Promise.all([
    getProfile(ref.symbol, options),
    getFundamentals(ref.symbol, options),
    getAnalystView(ref.symbol, options),
    getEarnings(ref.symbol, options),
    getInsiderView(ref.symbol, options),
    getPeers(ref.symbol, options),
  ])

  return {
    identity: identityOf(ref),
    profile,
    fundamentals,
    analysts,
    earnings,
    insiders,
    peers,
    unavailable: describeUnavailable(
      (Object.keys(FINNHUB_CAPABILITIES) as CapabilityKey[]).filter(
        (key) => FINNHUB_CAPABILITIES[key].status !== "available"
      )
    ),
  }
}

function identityOf(ref: SymbolRef): SymbolIdentity {
  return {
    symbol: ref.symbol,
    displaySymbol: ref.displaySymbol,
    description: ref.description,
    assetKind: ref.assetKind,
    mic: ref.mic,
    currency: ref.currency,
    isListed: ref.isListed,
  }
}

/** Décrit les capacités indisponibles, avec la raison mesurée. */
function describeUnavailable(
  keys: readonly CapabilityKey[]
): { capability: CapabilityKey; endpoint: string | null; reason: string }[] {
  return keys.map((capability) => {
    const entry: Capability = FINNHUB_CAPABILITIES[capability]
    return {
      capability,
      endpoint: entry.endpoint,
      reason:
        entry.note ??
        (entry.status === "premium"
          ? "Réservé aux offres payantes du fournisseur."
          : "Non publié par le fournisseur."),
    }
  })
}

/** Métadonnées d'un jeu de données jamais récupéré — utilisé par la façade. */
export function pendingMeta(dataset: Dataset, endpoint: string | null) {
  return missingMeta(endpoint, ttlForDataset(dataset))
}
