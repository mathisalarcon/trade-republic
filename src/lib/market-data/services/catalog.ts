/**
 * Catalogue boursier.
 *
 * L'intégralité des symboles publiés par le fournisseur est stockée, gré à
 * gré compris : 31 154 lignes pour un seul appel. Seul l'enrichissement est
 * sélectif, et c'est ici qu'il se décide — chaque symbole reçoit sa nature
 * d'instrument et son niveau d'enrichissement, dont découle la liste des
 * jeux de données que le worker ira chercher.
 *
 * L'écriture passe par des insertions en masse (`INSERT … ON DUPLICATE KEY
 * UPDATE` par lots de 500) plutôt que par 31 000 `upsert` unitaires : la
 * différence est d'un ordre de grandeur, et la synchronisation du catalogue
 * doit rester une opération de quelques secondes.
 */

import { CoverageStatus, EnrichmentTier, GlobalDataset } from "@/generated/prisma/enums"
import { prisma } from "@/lib/db/client"
import {
  LISTED_MICS,
  PRIMARY_EXCHANGE_CODE,
  US_EXCHANGES,
  assetKindFromRawType,
  datasetsForTier,
  enrichmentTierFor,
  ttlForGlobalDataset,
} from "@/lib/market-data/config"
import { markGlobalFailure, markGlobalSuccess, readGlobalState } from "@/lib/market-data/coverage"
import { toMarketDataError } from "@/lib/market-data/errors"
import { availabilityFromCoverage, buildMeta, missingMeta } from "@/lib/market-data/freshness"
import { getProvider } from "@/lib/market-data/providers"
import type { ProviderSymbol } from "@/lib/market-data/providers/types"
import type { ReadOptions, Sourced, SymbolIdentity } from "@/lib/market-data/types"

const CATALOG_ENDPOINT = "/stock/symbol"
const CHUNK_SIZE = 500

export type CatalogSyncResult = {
  /** Symboles renvoyés par le fournisseur. */
  received: number
  /** Lignes insérées ou mises à jour. */
  written: number
  /** Symboles disparus du catalogue, désactivés. */
  deactivated: number
  /** Lignes de suivi de couverture créées. */
  coverageRowsCreated: number
  durationMs: number
}

/**
 * Synchronise le catalogue.
 *
 * Les symboles absents de la réponse du fournisseur sont désactivés, jamais
 * supprimés : leurs cours, fondamentaux et actualités historiques restent
 * exploitables, et une radiation est une information en soi.
 */
export async function syncCatalog(
  options: { priority?: ReadOptions["priority"]; signal?: AbortSignal } = {}
): Promise<CatalogSyncResult> {
  const startedAt = Date.now()
  const provider = getProvider()

  await syncExchanges()

  let symbols: ProviderSymbol[]
  try {
    symbols = await provider.listSymbols(PRIMARY_EXCHANGE_CODE, {
      priority: options.priority ?? "sync",
      signal: options.signal,
    })
  } catch (error) {
    const normalized = toMarketDataError(error, CATALOG_ENDPOINT)
    await markGlobalFailure(GlobalDataset.CATALOG, normalized.code)
    throw normalized
  }

  const runStart = new Date()
  let written = 0

  for (let index = 0; index < symbols.length; index += CHUNK_SIZE) {
    written += await writeSymbolChunk(symbols.slice(index, index + CHUNK_SIZE), runStart)
  }

  const deactivated = await deactivateMissing(runStart)
  const coverageRowsCreated = await createMissingCoverageRows()

  await markGlobalSuccess(GlobalDataset.CATALOG, { itemCount: symbols.length })

  return {
    received: symbols.length,
    written,
    deactivated,
    coverageRowsCreated,
    durationMs: Date.now() - startedAt,
  }
}

/** Écrit les places de cotation connues du service. */
export async function syncExchanges(): Promise<void> {
  for (const exchange of US_EXCHANGES) {
    await prisma.exchange.upsert({
      where: { mic: exchange.mic },
      create: exchange,
      update: {
        name: exchange.name,
        country: exchange.country,
        currency: exchange.currency,
        timezone: exchange.timezone,
        isListed: exchange.isListed,
      },
    })
  }
}

/**
 * Insère ou met à jour un lot de symboles.
 *
 * `first_seen_at` est délibérément absent de la clause de mise à jour : la
 * date de première apparition d'un titre au catalogue est une donnée
 * historique. `enrichment_tier` est protégé lui aussi — un titre promu en
 * `FULL` parce que ses métriques se sont révélées fournies ne doit pas être
 * rétrogradé au prochain passage.
 */
async function writeSymbolChunk(chunk: ProviderSymbol[], seenAt: Date): Promise<number> {
  if (chunk.length === 0) return 0

  const columns = [
    "symbol",
    "display_symbol",
    "description",
    "raw_type",
    "asset_kind",
    "mic",
    "currency",
    "figi",
    "figi_composite",
    "share_class_figi",
    "isin",
    "symbol2",
    "is_listed",
    "enrichment_tier",
    "active",
    "first_seen_at",
    "last_seen_at",
  ]

  const values: unknown[] = []
  for (const entry of chunk) {
    const assetKind = assetKindFromRawType(entry.rawType)
    const isListed = entry.mic !== null && LISTED_MICS.has(entry.mic)
    const tier = enrichmentTierFor(assetKind, isListed)

    values.push(
      entry.symbol,
      entry.displaySymbol,
      entry.description,
      entry.rawType,
      assetKind,
      entry.mic,
      entry.currency,
      entry.figi,
      entry.figiComposite,
      entry.shareClassFigi,
      entry.isin,
      entry.symbol2,
      isListed,
      tier,
      true,
      seenAt,
      seenAt
    )
  }

  const placeholders = chunk.map(() => `(${columns.map(() => "?").join(", ")})`).join(", ")

  const sql = `
    INSERT INTO symbols (${columns.join(", ")})
    VALUES ${placeholders}
    ON DUPLICATE KEY UPDATE
      display_symbol = VALUES(display_symbol),
      description = VALUES(description),
      raw_type = VALUES(raw_type),
      asset_kind = VALUES(asset_kind),
      mic = VALUES(mic),
      currency = VALUES(currency),
      figi = VALUES(figi),
      figi_composite = VALUES(figi_composite),
      share_class_figi = VALUES(share_class_figi),
      isin = VALUES(isin),
      symbol2 = VALUES(symbol2),
      is_listed = VALUES(is_listed),
      enrichment_tier = IF(enrichment_tier = 'FULL', 'FULL', VALUES(enrichment_tier)),
      active = TRUE,
      delisted_at = NULL,
      last_seen_at = VALUES(last_seen_at)
  `

  return prisma.$executeRawUnsafe(sql, ...values)
}

/** Désactive les symboles absents du dernier catalogue reçu. */
async function deactivateMissing(runStart: Date): Promise<number> {
  const result = await prisma.symbol.updateMany({
    where: { active: true, lastSeenAt: { lt: runStart } },
    data: { active: false, delistedAt: runStart },
  })
  return result.count
}

/**
 * Crée les lignes de couverture manquantes, par ensembles.
 *
 * Une insertion ensembliste par jeu de données (`INSERT IGNORE … SELECT`)
 * plutôt qu'une boucle sur 13 500 titres : l'index unique
 * (symbole, jeu de données) se charge d'ignorer l'existant.
 */
async function createMissingCoverageRows(): Promise<number> {
  let created = 0

  for (const tier of [EnrichmentTier.FULL, EnrichmentTier.PRICE_ONLY]) {
    for (const dataset of datasetsForTier(tier)) {
      created += await prisma.$executeRawUnsafe(
        `INSERT IGNORE INTO data_coverage (symbol_id, dataset, status, attempts, priority_boost)
         SELECT id, ?, ?, 0, 0 FROM symbols WHERE enrichment_tier = ? AND active = TRUE`,
        dataset,
        CoverageStatus.PENDING,
        tier
      )
    }
  }

  return created
}

// ---------------------------------------------------------------------------
// Lecture
// ---------------------------------------------------------------------------

export type CatalogStats = {
  total: number
  active: number
  listed: number
  byAssetKind: Record<string, number>
  byEnrichmentTier: Record<string, number>
  byExchange: Record<string, number>
}

/** Photographie du catalogue, pour le monitoring et la documentation. */
export async function getCatalogStats(): Promise<Sourced<CatalogStats>> {
  const state = await readGlobalState(GlobalDataset.CATALOG)

  const [total, active, listed, byKind, byTier, byMic] = await Promise.all([
    prisma.symbol.count(),
    prisma.symbol.count({ where: { active: true } }),
    prisma.symbol.count({ where: { active: true, isListed: true } }),
    prisma.symbol.groupBy({ by: ["assetKind"], _count: { _all: true }, where: { active: true } }),
    prisma.symbol.groupBy({ by: ["enrichmentTier"], _count: { _all: true }, where: { active: true } }),
    prisma.symbol.groupBy({ by: ["mic"], _count: { _all: true }, where: { active: true } }),
  ])

  const data: CatalogStats = {
    total,
    active,
    listed,
    byAssetKind: Object.fromEntries(byKind.map((row) => [row.assetKind, row._count._all])),
    byEnrichmentTier: Object.fromEntries(byTier.map((row) => [row.enrichmentTier, row._count._all])),
    byExchange: Object.fromEntries(byMic.map((row) => [row.mic ?? "(inconnu)", row._count._all])),
  }

  return {
    data,
    meta: buildMeta({
      endpoint: CATALOG_ENDPOINT,
      origin: state.fetchedAt ? "database" : "none",
      availability: availabilityFromCoverage(state.status),
      fetchedAt: state.fetchedAt,
      ttlSeconds: ttlForGlobalDataset(GlobalDataset.CATALOG),
    }),
  }
}

export type SymbolSearchHit = SymbolIdentity & {
  /** Niveau d'enrichissement appliqué à ce titre. */
  enrichmentTier: EnrichmentTier
  /** `true` si des fondamentaux ont déjà été récupérés. */
  hasFundamentals: boolean
}

/**
 * Recherche un titre dans le catalogue local.
 *
 * Aucun appel au fournisseur : les 31 154 symboles sont déjà en base, et
 * `/search` n'apporterait rien de plus pour les titres américains. Les
 * correspondances exactes de ticker remontent en tête, puis les préfixes,
 * puis les occurrences dans la raison sociale.
 */
export async function searchSymbols(
  query: string,
  options: { limit?: number; listedOnly?: boolean; activeOnly?: boolean } = {}
): Promise<Sourced<SymbolSearchHit[]>> {
  const term = query.trim()
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 100)

  if (term === "") {
    return { data: [], meta: missingMeta(null, 0, "available", ["Requête vide."]) }
  }

  const rows = await prisma.symbol.findMany({
    where: {
      ...(options.activeOnly === false ? {} : { active: true }),
      ...(options.listedOnly ? { isListed: true } : {}),
      OR: [{ symbol: { startsWith: term } }, { description: { contains: term } }],
    },
    select: {
      symbol: true,
      displaySymbol: true,
      description: true,
      assetKind: true,
      mic: true,
      currency: true,
      isListed: true,
      enrichmentTier: true,
      fundamentals: { select: { fetchedAt: true } },
    },
    take: limit * 3,
  })

  const upper = term.toUpperCase()
  const scored = rows
    .map((row) => ({
      row,
      score:
        row.symbol === upper ? 0 : row.symbol.startsWith(upper) ? 1 : row.isListed ? 2 : 3,
    }))
    .sort((a, b) => a.score - b.score || a.row.symbol.length - b.row.symbol.length)
    .slice(0, limit)

  const data: SymbolSearchHit[] = scored.map(({ row }) => ({
    symbol: row.symbol,
    displaySymbol: row.displaySymbol,
    description: row.description,
    assetKind: row.assetKind,
    mic: row.mic,
    currency: row.currency,
    isListed: row.isListed,
    enrichmentTier: row.enrichmentTier,
    hasFundamentals: row.fundamentals !== null,
  }))

  const state = await readGlobalState(GlobalDataset.CATALOG)

  return {
    data,
    meta: buildMeta({
      endpoint: CATALOG_ENDPOINT,
      origin: "database",
      availability: availabilityFromCoverage(state.status),
      fetchedAt: state.fetchedAt,
      ttlSeconds: ttlForGlobalDataset(GlobalDataset.CATALOG),
      notes: ["Recherche effectuée sur le catalogue local, sans appel au fournisseur."],
    }),
  }
}

/** Identité d'un titre, sans ses données de marché. */
export async function getSymbolIdentity(symbol: string): Promise<Sourced<SymbolIdentity | null>> {
  const row = await prisma.symbol.findUnique({
    where: { symbol: symbol.trim().toUpperCase() },
    select: {
      symbol: true,
      displaySymbol: true,
      description: true,
      assetKind: true,
      mic: true,
      currency: true,
      isListed: true,
    },
  })

  const state = await readGlobalState(GlobalDataset.CATALOG)

  return {
    data: row,
    meta: buildMeta({
      endpoint: CATALOG_ENDPOINT,
      origin: row ? "database" : "none",
      availability: row ? availabilityFromCoverage(state.status) : "not_found",
      fetchedAt: state.fetchedAt,
      ttlSeconds: ttlForGlobalDataset(GlobalDataset.CATALOG),
    }),
  }
}

// Les pairs sectoriels sont servis par `services/company.ts`, avec le reste du
// dossier d'entreprise : ils relèvent de la lecture d'un titre, pas du
// catalogue.
