/**
 * Monitoring du service.
 *
 * Répond à cinq questions, qui sont exactement celles qu'on se pose quand on
 * exploite un service de données sous quota contraint :
 *
 *   1. Combien d'appels reste-t-il cette minute, et qui les consomme ?
 *   2. Où en est l'enrichissement de l'univers, et que reste-t-il à faire ?
 *   3. Quand les prochaines synchronisations auront-elles lieu ?
 *   4. Quelle est la couverture réelle des données, par jeu ?
 *   5. Qu'est-ce qui échoue, sur quel endpoint, et pourquoi ?
 *
 * Tout est lu en base : le monitoring ne consomme jamais de quota, et reste
 * donc consultable même lorsque le fournisseur est injoignable.
 */

import { CoverageStatus, Dataset, EnrichmentTier, GlobalDataset } from "@/generated/prisma/enums"
import { prisma } from "@/lib/db/client"
import { getConfig, ttlForDataset, ttlForGlobalDataset } from "@/lib/market-data/config"
import { CAPABILITIES_VERIFIED_ON, FINNHUB_CAPABILITIES } from "@/lib/market-data/providers/finnhub/capabilities"
import * as quota from "@/lib/market-data/quota/governor"
import type { QuotaSnapshot } from "@/lib/market-data/quota/governor"
import { addDays, secondsBetween } from "@/lib/market-data/time"

// ---------------------------------------------------------------------------
// Progression de l'enrichissement
// ---------------------------------------------------------------------------

export type DatasetProgress = {
  dataset: Dataset
  /** Titres éligibles à ce jeu de données. */
  eligible: number
  /** Titres dont la donnée a été obtenue (`OK` ou `EMPTY`). */
  covered: number
  /** Dont le fournisseur n'a aucune donnée pour ce titre. */
  empty: number
  /** Réservés aux offres payantes — jamais récupérables en gratuit. */
  premium: number
  /** En erreur technique à la dernière tentative. */
  failed: number
  /** Jamais récupérés. */
  pending: number
  /** Couverts mais périmés. */
  expired: number
  /** Part des titres éligibles effectivement couverts, entre 0 et 1. */
  completion: number
  /** Prochaine échéance de rafraîchissement. */
  nextDueAt: Date | null
  ttlSeconds: number
}

/**
 * Avancement de l'enrichissement, jeu par jeu.
 *
 * `completion` compte les jeux vides comme couverts : un ETF sans profil
 * d'entreprise est traité, il ne reste pas éternellement « à faire ». Les
 * jeux payants sont exclus du dénominateur, sans quoi la progression
 * plafonnerait sous 100 % pour une raison d'abonnement.
 */
export async function getEnrichmentProgress(): Promise<DatasetProgress[]> {
  const now = new Date()

  const [grouped, nextDue] = await Promise.all([
    prisma.dataCoverage.groupBy({
      by: ["dataset", "status"],
      _count: { _all: true },
    }),
    prisma.dataCoverage.groupBy({
      by: ["dataset"],
      _min: { expiresAt: true },
      where: { status: { notIn: [CoverageStatus.PREMIUM] } },
    }),
  ])

  const expiredCounts = await prisma.dataCoverage.groupBy({
    by: ["dataset"],
    _count: { _all: true },
    where: {
      status: { in: [CoverageStatus.OK, CoverageStatus.EMPTY] },
      expiresAt: { lte: now },
    },
  })

  const datasets = [...new Set(grouped.map((row) => row.dataset))]

  return datasets.map((dataset) => {
    const rows = grouped.filter((row) => row.dataset === dataset)
    const countOf = (status: CoverageStatus) =>
      rows.find((row) => row.status === status)?._count._all ?? 0

    const ok = countOf(CoverageStatus.OK)
    const empty = countOf(CoverageStatus.EMPTY)
    const premium = countOf(CoverageStatus.PREMIUM)
    const failed =
      countOf(CoverageStatus.ERROR) +
      countOf(CoverageStatus.RATE_LIMITED) +
      countOf(CoverageStatus.NOT_FOUND)
    const pending = countOf(CoverageStatus.PENDING) + countOf(CoverageStatus.SKIPPED)

    const eligible = rows.reduce((total, row) => total + row._count._all, 0)
    const denominator = Math.max(1, eligible - premium)
    const covered = ok + empty

    return {
      dataset,
      eligible,
      covered,
      empty,
      premium,
      failed,
      pending,
      expired: expiredCounts.find((row) => row.dataset === dataset)?._count._all ?? 0,
      completion: Math.min(1, covered / denominator),
      nextDueAt: nextDue.find((row) => row.dataset === dataset)?._min.expiresAt ?? null,
      ttlSeconds: ttlForDataset(dataset),
    }
  })
}

// ---------------------------------------------------------------------------
// Fraîcheur
// ---------------------------------------------------------------------------

export type GlobalDatasetState = {
  dataset: GlobalDataset
  status: CoverageStatus
  itemCount: number | null
  fetchedAt: Date | null
  ageSeconds: number | null
  expiresAt: Date | null
  expired: boolean
  ttlSeconds: number
  lastErrorCode: string | null
}

/** État des jeux de données globaux : catalogue, calendriers, flux, séances. */
export async function getGlobalDatasetStates(): Promise<GlobalDatasetState[]> {
  const now = new Date()
  const rows = await prisma.datasetState.findMany()
  const known = new Map(rows.map((row) => [row.dataset, row]))

  return (Object.values(GlobalDataset) as GlobalDataset[]).map((dataset) => {
    const row = known.get(dataset)
    return {
      dataset,
      status: row?.status ?? CoverageStatus.PENDING,
      itemCount: row?.itemCount ?? null,
      fetchedAt: row?.fetchedAt ?? null,
      ageSeconds: row?.fetchedAt ? secondsBetween(row.fetchedAt, now) : null,
      expiresAt: row?.expiresAt ?? null,
      expired: row?.expiresAt ? row.expiresAt.getTime() <= now.getTime() : true,
      ttlSeconds: ttlForGlobalDataset(dataset),
      lastErrorCode: row?.lastErrorCode ?? null,
    }
  })
}

// ---------------------------------------------------------------------------
// Erreurs par endpoint
// ---------------------------------------------------------------------------

export type EndpointHealth = {
  endpoint: string
  calls: number
  succeeded: number
  failed: number
  /** Part d'échecs, entre 0 et 1. */
  failureRate: number
  avgDurationMs: number
  /** Nombre d'échecs par classe d'erreur. */
  errors: Record<string, number>
  lastCallAt: Date | null
}

/**
 * Santé par endpoint sur une fenêtre glissante.
 *
 * Les erreurs sont ventilées par classe, parce que « 400 échecs » ne veut
 * rien dire : 400 refus `premium` est un état stable et attendu, 400 erreurs
 * réseau est une panne.
 */
export async function getEndpointHealth(options: { hours?: number } = {}): Promise<EndpointHealth[]> {
  const since = new Date(Date.now() - (options.hours ?? 24) * 3_600_000)

  const [totals, failures, lastCalls] = await Promise.all([
    prisma.apiCall.groupBy({
      by: ["endpoint", "ok"],
      _count: { _all: true },
      _avg: { durationMs: true },
      where: { createdAt: { gte: since } },
    }),
    prisma.apiCall.groupBy({
      by: ["endpoint", "errorCode"],
      _count: { _all: true },
      where: { createdAt: { gte: since }, ok: false },
    }),
    prisma.apiCall.groupBy({
      by: ["endpoint"],
      _max: { createdAt: true },
      where: { createdAt: { gte: since } },
    }),
  ])

  const endpoints = [...new Set(totals.map((row) => row.endpoint))]

  return endpoints
    .map((endpoint) => {
      const rows = totals.filter((row) => row.endpoint === endpoint)
      const succeeded = rows.filter((row) => row.ok).reduce((total, row) => total + row._count._all, 0)
      const failed = rows.filter((row) => !row.ok).reduce((total, row) => total + row._count._all, 0)
      const calls = succeeded + failed

      const weightedDuration = rows.reduce(
        (total, row) => total + (row._avg.durationMs ?? 0) * row._count._all,
        0
      )

      return {
        endpoint,
        calls,
        succeeded,
        failed,
        failureRate: calls === 0 ? 0 : failed / calls,
        avgDurationMs: calls === 0 ? 0 : Math.round(weightedDuration / calls),
        errors: Object.fromEntries(
          failures
            .filter((row) => row.endpoint === endpoint)
            .map((row) => [row.errorCode ?? "inconnu", row._count._all])
        ),
        lastCallAt: lastCalls.find((row) => row.endpoint === endpoint)?._max.createdAt ?? null,
      }
    })
    .sort((a, b) => b.calls - a.calls)
}

// ---------------------------------------------------------------------------
// Tâches de synchronisation
// ---------------------------------------------------------------------------

export type SyncJobState = {
  key: string
  status: string
  processed: number
  total: number
  succeeded: number
  failed: number
  skipped: number
  /** Part traitée, entre 0 et 1. */
  progress: number
  startedAt: Date | null
  finishedAt: Date | null
  lastRunAt: Date | null
  lastErrorCode: string | null
}

export async function getSyncJobs(): Promise<SyncJobState[]> {
  const rows = await prisma.syncJob.findMany({ orderBy: { key: "asc" } })

  return rows.map((row) => ({
    key: row.key,
    status: row.status,
    processed: row.processed,
    total: row.total,
    succeeded: row.succeeded,
    failed: row.failed,
    skipped: row.skipped,
    progress: row.total === 0 ? 0 : Math.min(1, row.processed / row.total),
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    lastRunAt: row.lastRunAt,
    lastErrorCode: row.lastErrorCode,
  }))
}

// ---------------------------------------------------------------------------
// Couverture de l'univers
// ---------------------------------------------------------------------------

export type UniverseCoverage = {
  /** Symboles au catalogue, gré à gré compris. */
  cataloged: number
  /** Symboles cotés et actifs. */
  listed: number
  /** Titres en enrichissement fondamental complet. */
  fullEnrichment: number
  /** Titres suivis en prix uniquement (ETF et assimilés). */
  priceOnly: number
  /** Instruments écartés (warrants, droits, units). */
  excluded: number
  /** Titres dont les fondamentaux ont été obtenus. */
  withFundamentals: number
  /** Titres dont un profil d'entreprise existe. */
  withProfile: number
  /** Titres dont un cours est connu. */
  withQuote: number
  /** Séances enregistrées dans l'historique de clôtures. */
  dailyCloseRows: number
  /** Première et dernière séance couvertes par l'historique. */
  historyStart: Date | null
  historyEnd: Date | null
}

export async function getUniverseCoverage(): Promise<UniverseCoverage> {
  const [
    cataloged,
    listed,
    fullEnrichment,
    priceOnly,
    excluded,
    withFundamentals,
    withProfile,
    withQuote,
    dailyCloseRows,
    historyRange,
  ] = await Promise.all([
    prisma.symbol.count(),
    prisma.symbol.count({ where: { active: true, isListed: true } }),
    prisma.symbol.count({ where: { active: true, enrichmentTier: EnrichmentTier.FULL } }),
    prisma.symbol.count({ where: { active: true, enrichmentTier: EnrichmentTier.PRICE_ONLY } }),
    prisma.symbol.count({ where: { active: true, enrichmentTier: EnrichmentTier.EXCLUDED } }),
    prisma.fundamentals.count(),
    prisma.companyProfile.count({ where: { isEmpty: false } }),
    prisma.latestQuote.count(),
    prisma.dailyClose.count(),
    prisma.dailyClose.aggregate({ _min: { tradingDate: true }, _max: { tradingDate: true } }),
  ])

  return {
    cataloged,
    listed,
    fullEnrichment,
    priceOnly,
    excluded,
    withFundamentals,
    withProfile,
    withQuote,
    dailyCloseRows,
    historyStart: historyRange._min.tradingDate ?? null,
    historyEnd: historyRange._max.tradingDate ?? null,
  }
}

// ---------------------------------------------------------------------------
// Synthèse
// ---------------------------------------------------------------------------

export type ServiceHealth = {
  provider: string
  /** Date de la dernière vérification de la carte des capacités. */
  capabilitiesVerifiedOn: string
  capabilities: { available: number; premium: number; unsupported: number }
  quota: QuotaSnapshot
  universe: UniverseCoverage
  datasets: DatasetProgress[]
  globalDatasets: GlobalDatasetState[]
  jobs: SyncJobState[]
  endpoints: EndpointHealth[]
  /** Anomalies détectées, formulées pour être lues telles quelles. */
  warnings: string[]
}

/**
 * État complet du service, en une lecture.
 *
 * Les avertissements ne sont pas un décor : ils signalent les situations où
 * la base peut induire en erreur — catalogue jamais synchronisé, jours fériés
 * inconnus (donc historique potentiellement mal daté), enrichissement bloqué.
 */
export async function getServiceHealth(): Promise<ServiceHealth> {
  const [quotaSnapshot, universe, datasets, globalDatasets, jobs, endpoints] = await Promise.all([
    quota.snapshot(),
    getUniverseCoverage(),
    getEnrichmentProgress(),
    getGlobalDatasetStates(),
    getSyncJobs(),
    getEndpointHealth({ hours: 24 }),
  ])

  const capabilities = Object.values(FINNHUB_CAPABILITIES).reduce(
    (totals, capability) => {
      totals[capability.status] += 1
      return totals
    },
    { available: 0, premium: 0, unsupported: 0 }
  )

  const warnings: string[] = []

  if (universe.cataloged === 0) {
    warnings.push(
      "Catalogue vide : lancez `npm run market-data:sync -- --job=catalog` pour initialiser le service."
    )
  }

  const holidays = globalDatasets.find((state) => state.dataset === GlobalDataset.MARKET_HOLIDAYS)
  if (holidays && holidays.fetchedAt === null) {
    warnings.push(
      "Jours fériés inconnus : le service ne peut pas vérifier qu'une date est une séance. " +
        "L'historique de clôtures reste correct (il est daté par l'horodatage du cours), " +
        "mais la planification des relevés de clôture est à l'aveugle."
    )
  }

  if (quotaSnapshot.syncPaused) {
    warnings.push("Synchronisation en pause : demandes prioritaires en cours, ou arrêt manuel.")
  }

  if (quotaSnapshot.availableForPriority === 0) {
    warnings.push("Aucun créneau de quota disponible cette minute, même pour une demande prioritaire.")
  }

  const blocked = datasets.filter((dataset) => dataset.failed > dataset.covered && dataset.failed > 10)
  for (const dataset of blocked) {
    warnings.push(
      `Jeu ${dataset.dataset} : ${dataset.failed} échecs pour ${dataset.covered} succès. ` +
        "Vérifiez les erreurs par endpoint."
    )
  }

  return {
    provider: getConfig().provider.name,
    capabilitiesVerifiedOn: CAPABILITIES_VERIFIED_ON,
    capabilities,
    quota: quotaSnapshot,
    universe,
    datasets,
    globalDatasets,
    jobs,
    endpoints,
    warnings,
  }
}

/** Carte des capacités, telle qu'exposée aux consommateurs. */
export function getCapabilities() {
  return {
    provider: getConfig().provider.name,
    verifiedOn: CAPABILITIES_VERIFIED_ON,
    capabilities: FINNHUB_CAPABILITIES,
  }
}

// ---------------------------------------------------------------------------
// Entretien
// ---------------------------------------------------------------------------

export type PruneResult = {
  apiCalls: number
  quotaWindows: number
  news: number
}

/**
 * Purge les données d'exploitation hors période de conservation.
 *
 * Appelée périodiquement par le worker. Les actualités sont purgées par le
 * service d'actualités, qui connaît sa propre fenêtre de conservation.
 */
export async function pruneOperationalData(): Promise<PruneResult> {
  const config = getConfig()

  const [apiCalls, quotaWindows] = await Promise.all([
    prisma.apiCall.deleteMany({
      where: { createdAt: { lt: addDays(new Date(), -config.retention.apiCallDays) } },
    }),
    quota.pruneWindows(),
  ])

  return { apiCalls: apiCalls.count, quotaWindows, news: 0 }
}
