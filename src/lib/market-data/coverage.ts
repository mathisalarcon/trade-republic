/**
 * Suivi de couverture : fraîcheur, complétude et disponibilité.
 *
 * Une ligne de `data_coverage` par couple (symbole, jeu de données). Cette
 * table remplit trois rôles à elle seule :
 *
 *   * **ordonnancer** la synchronisation — le worker prend simplement les
 *     lignes dont `expiresAt` est dépassé, triées par urgence ;
 *   * **qualifier** chaque donnée servie — c'est d'elle que viennent
 *     `availability` et `freshness` dans `Sourced<T>` ;
 *   * **filtrer** dans le screener — « uniquement les titres dont les
 *     fondamentaux ont moins de sept jours ».
 *
 * Elle consigne aussi les refus définitifs : un jeu de données classé
 * `PREMIUM` est reporté très loin dans le futur plutôt que marqué en erreur.
 * Le worker ne le reprendra donc pas à chaque tour, mais la ligne reste
 * visible — c'est une limitation d'abonnement, pas un incident.
 */

import { CoverageStatus, Dataset, GlobalDataset } from "@/generated/prisma/enums"
import { prisma } from "@/lib/db/client"
import { getConfig, ttlForDataset, ttlForGlobalDataset } from "@/lib/market-data/config"
import type { MarketDataErrorCode } from "@/lib/market-data/errors"
import { addSeconds } from "@/lib/market-data/time"

/** État de couverture tel que le lisent les services. */
export type CoverageRecord = {
  status: CoverageStatus
  fieldCount: number | null
  fetchedAt: Date | null
  expiresAt: Date | null
  attempts: number
  lastErrorCode: string | null
  lastErrorAt: Date | null
}

const EMPTY_COVERAGE: CoverageRecord = {
  status: CoverageStatus.PENDING,
  fieldCount: null,
  fetchedAt: null,
  expiresAt: null,
  attempts: 0,
  lastErrorCode: null,
  lastErrorAt: null,
}

export async function readCoverage(symbolId: number, dataset: Dataset): Promise<CoverageRecord> {
  const row = await prisma.dataCoverage.findUnique({
    where: { symbolId_dataset: { symbolId, dataset } },
  })
  return row ?? EMPTY_COVERAGE
}

/** Couverture de plusieurs jeux pour un même titre, en une requête. */
export async function readCoverageMap(
  symbolId: number,
  datasets: readonly Dataset[]
): Promise<Map<Dataset, CoverageRecord>> {
  const rows = await prisma.dataCoverage.findMany({
    where: { symbolId, dataset: { in: [...datasets] } },
  })
  const map = new Map<Dataset, CoverageRecord>()
  for (const dataset of datasets) map.set(dataset, EMPTY_COVERAGE)
  for (const row of rows) map.set(row.dataset, row)
  return map
}

/** Enregistre une récupération réussie et programme la suivante. */
export async function markSuccess(
  symbolId: number,
  dataset: Dataset,
  options: { fieldCount: number; empty?: boolean; fetchedAt?: Date }
): Promise<CoverageRecord> {
  const fetchedAt = options.fetchedAt ?? new Date()
  const expiresAt = addSeconds(fetchedAt, ttlForDataset(dataset))
  const status = options.empty ? CoverageStatus.EMPTY : CoverageStatus.OK

  const data = {
    status,
    fieldCount: options.fieldCount,
    fetchedAt,
    expiresAt,
    attempts: 0,
    lastErrorCode: null,
    lastErrorAt: null,
    priorityBoost: 0,
  }

  return prisma.dataCoverage.upsert({
    where: { symbolId_dataset: { symbolId, dataset } },
    create: { symbolId, dataset, ...data },
    update: data,
  })
}

/**
 * Enregistre un échec et décale la prochaine tentative.
 *
 * Le report dépend de la nature de l'échec, et c'est tout l'intérêt : un
 * endpoint payant est reporté d'un mois (le résultat ne changera pas avant un
 * changement d'abonnement), une panne réseau de quelques heures, une limite
 * de quota pas du tout — elle se desserre à la minute suivante.
 */
export async function markFailure(
  symbolId: number,
  dataset: Dataset,
  errorCode: MarketDataErrorCode
): Promise<CoverageRecord> {
  const config = getConfig()
  const now = new Date()
  const status = statusForError(errorCode)

  const retryInSeconds =
    status === CoverageStatus.PREMIUM
      ? config.sync.premiumBackoffSeconds
      : errorCode === "quota_exhausted" || errorCode === "rate_limited"
        ? 0
        : config.sync.errorBackoffSeconds

  const existing = await prisma.dataCoverage.findUnique({
    where: { symbolId_dataset: { symbolId, dataset } },
  })

  const data = {
    status,
    // La donnée précédemment obtenue reste exploitable : on conserve
    // `fetchedAt` pour pouvoir la servir en la marquant périmée.
    fetchedAt: existing?.fetchedAt ?? null,
    expiresAt: addSeconds(now, retryInSeconds),
    attempts: (existing?.attempts ?? 0) + 1,
    lastErrorCode: errorCode,
    lastErrorAt: now,
  }

  return prisma.dataCoverage.upsert({
    where: { symbolId_dataset: { symbolId, dataset } },
    create: { symbolId, dataset, fieldCount: null, priorityBoost: 0, ...data },
    update: data,
  })
}

function statusForError(errorCode: MarketDataErrorCode): CoverageStatus {
  switch (errorCode) {
    case "premium":
    case "unsupported":
      return CoverageStatus.PREMIUM
    case "not_found":
      return CoverageStatus.NOT_FOUND
    case "rate_limited":
    case "quota_exhausted":
      return CoverageStatus.RATE_LIMITED
    default:
      return CoverageStatus.ERROR
  }
}

/**
 * Crée les lignes de couverture manquantes pour un titre.
 *
 * Appelée après la synchronisation du catalogue : sans ces lignes, le worker
 * ne saurait pas qu'un titre attend d'être enrichi.
 */
export async function ensureCoverageRows(
  symbolId: number,
  datasets: readonly Dataset[]
): Promise<void> {
  if (datasets.length === 0) return

  await prisma.dataCoverage.createMany({
    data: datasets.map((dataset) => ({ symbolId, dataset })),
    skipDuplicates: true,
  })
}

/**
 * Met une demande en tête de file sans la traiter tout de suite.
 *
 * Utilisé quand l'agent demande un rafraîchissement « en tâche de fond » :
 * la donnée n'est pas attendue immédiatement, mais elle doit passer avant les
 * dizaines de milliers de lignes déjà en attente.
 */
export async function boostPriority(symbolId: number, datasets: readonly Dataset[]): Promise<void> {
  await prisma.dataCoverage.updateMany({
    where: { symbolId, dataset: { in: [...datasets] } },
    data: { priorityBoost: 100, expiresAt: new Date(0) },
  })
}

// ---------------------------------------------------------------------------
// Jeux de données globaux
// ---------------------------------------------------------------------------

export type GlobalStateRecord = {
  status: CoverageStatus
  itemCount: number | null
  fetchedAt: Date | null
  expiresAt: Date | null
  lastErrorCode: string | null
  lastErrorAt: Date | null
  cursor: unknown
}

export async function readGlobalState(dataset: GlobalDataset): Promise<GlobalStateRecord> {
  const row = await prisma.datasetState.findUnique({ where: { dataset } })
  return (
    row ?? {
      status: CoverageStatus.PENDING,
      itemCount: null,
      fetchedAt: null,
      expiresAt: null,
      lastErrorCode: null,
      lastErrorAt: null,
      cursor: null,
    }
  )
}

export async function markGlobalSuccess(
  dataset: GlobalDataset,
  options: { itemCount: number; fetchedAt?: Date; cursor?: unknown }
): Promise<void> {
  const fetchedAt = options.fetchedAt ?? new Date()
  const data = {
    status: CoverageStatus.OK,
    itemCount: options.itemCount,
    fetchedAt,
    expiresAt: addSeconds(fetchedAt, ttlForGlobalDataset(dataset)),
    lastErrorCode: null,
    lastErrorAt: null,
    ...(options.cursor === undefined ? {} : { cursor: options.cursor as object }),
  }

  await prisma.datasetState.upsert({
    where: { dataset },
    create: { dataset, ...data },
    update: data,
  })
}

export async function markGlobalFailure(
  dataset: GlobalDataset,
  errorCode: MarketDataErrorCode
): Promise<void> {
  const now = new Date()
  const retryInSeconds =
    errorCode === "quota_exhausted" || errorCode === "rate_limited"
      ? 0
      : getConfig().sync.errorBackoffSeconds

  const data = {
    status: statusForError(errorCode),
    expiresAt: addSeconds(now, retryInSeconds),
    lastErrorCode: errorCode,
    lastErrorAt: now,
  }

  await prisma.datasetState.upsert({
    where: { dataset },
    create: { dataset, itemCount: null, fetchedAt: null, ...data },
    update: data,
  })
}
