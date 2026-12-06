/**
 * Tâches de synchronisation.
 *
 * Trois familles, par ordre de rentabilité décroissante en quota :
 *
 *   1. **Jeux globaux** — un appel couvre tout l'univers : catalogue, jours
 *      fériés, état de séance, calendriers de résultats et d'introductions,
 *      flux général d'actualités. Quelques appels par jour, pour une valeur
 *      maximale. Ils passent toujours en premier.
 *   2. **Relevé de clôture** — un appel par titre, une fois par séance,
 *      après la fermeture. C'est ce qui constitue l'historique de cours que
 *      l'offre gratuite ne fournit pas.
 *   3. **Enrichissement fondamental** — un appel par titre et par jeu,
 *      ordonné par échéance. C'est le gros du travail, et c'est précisément
 *      celui qui doit céder la place dès qu'une demande prioritaire arrive.
 *
 * Le relevé de clôture est volontairement **événementiel** et non périodique :
 * les cours ne sont pas interrogés en boucle. Entre deux clôtures, un cours ne
 * se rafraîchit que si quelqu'un le demande.
 */

import { CoverageStatus, Dataset, EnrichmentTier, SyncJobStatus } from "@/generated/prisma/enums"
import { prisma } from "@/lib/db/client"
import { getConfig } from "@/lib/market-data/config"
import { isSyncable, specFor } from "@/lib/market-data/datasets"
import { ensureDataset, type SymbolRef } from "@/lib/market-data/ensure"
import { getGeneralNews } from "@/lib/market-data/services/news"
import {
  getEarningsCalendar,
  getIpoCalendar,
  getMarketHolidays,
  getMarketStatus,
  isTradingDay,
} from "@/lib/market-data/services/calendar"
import { syncCatalog } from "@/lib/market-data/services/catalog"
import { pruneNews } from "@/lib/market-data/services/news"
import { pruneOperationalData } from "@/lib/market-data/services/monitoring"
import { marketWallClock, type IsoDate } from "@/lib/market-data/time"

/** Heure de clôture des marchés américains, en heure locale de la place. */
const MARKET_CLOSE_HOUR = 16

/** Marge après la clôture avant de relever les cours de la séance. */
const CLOSE_SWEEP_DELAY_MINUTES = 20

export type TaskOutcome = {
  /** Appels au fournisseur effectivement consommés. */
  callsUsed: number
  /** Travail restant sur cette tâche. */
  remaining: number
  /** Résumé lisible, journalisé par le worker. */
  summary: string
}

// ---------------------------------------------------------------------------
// Jeux globaux
// ---------------------------------------------------------------------------

/**
 * Rafraîchit les jeux globaux arrivés à échéance.
 *
 * Le catalogue est traité à part : c'est le seul qui crée des lignes de
 * couverture, donc le seul dont dépend tout le reste. S'il n'a jamais été
 * synchronisé, rien d'autre n'a de sens.
 */
export async function runGlobalTasks(signal?: AbortSignal): Promise<TaskOutcome> {
  const options = { priority: "sync" as const, policy: "cache-first" as const }
  let callsUsed = 0
  const done: string[] = []

  const catalogState = await prisma.datasetState.findUnique({ where: { dataset: "CATALOG" } })
  const catalogDue =
    catalogState === null ||
    catalogState.expiresAt === null ||
    catalogState.expiresAt.getTime() <= Date.now()

  if (catalogDue) {
    const result = await syncCatalog({ priority: "sync", signal })
    callsUsed += 1
    done.push(
      `catalogue : ${result.received} symboles, ${result.deactivated} désactivés, ` +
        `${result.coverageRowsCreated} lignes de suivi créées`
    )
  }

  // Les jours fériés conditionnent la planification du relevé de clôture :
  // sans eux, le worker ne sait pas si aujourd'hui est une séance.
  const holidays = await getMarketHolidays(options)
  if (holidays.meta.origin === "provider") {
    callsUsed += 1
    done.push(`jours fériés : ${holidays.data.length} dates connues`)
  }

  const status = await getMarketStatus(options)
  if (status.meta.origin === "provider") {
    callsUsed += 1
    done.push(`séance : ${status.data?.isOpen ? "ouverte" : "fermée"}`)
  }

  const earnings = await getEarningsCalendar({}, options)
  if (earnings.meta.origin === "provider") {
    callsUsed += 1
    done.push(`calendrier de résultats : ${earnings.data.length} publications`)
  }

  const ipos = await getIpoCalendar({}, options)
  if (ipos.meta.origin === "provider") {
    callsUsed += 1
    done.push(`introductions en bourse : ${ipos.data.length} opérations`)
  }

  const news = await getGeneralNews(options)
  if (news.meta.origin === "provider") {
    callsUsed += 1
    done.push(`flux général : ${news.data.length} articles`)
  }

  return {
    callsUsed,
    remaining: 0,
    summary: done.length === 0 ? "jeux globaux à jour" : done.join(" · "),
  }
}

// ---------------------------------------------------------------------------
// Relevé de clôture
// ---------------------------------------------------------------------------

export type CloseSweepDecision =
  | { run: false; reason: string }
  | { run: true; tradingDate: IsoDate; resumed: boolean }

/**
 * Décide s'il faut relever les clôtures maintenant.
 *
 * Quatre conditions, toutes nécessaires : la séance du jour doit exister
 * (ni week-end, ni jour férié), être terminée depuis la marge prévue, et le
 * relevé de cette séance ne doit pas déjà être achevé. Quand le calendrier
 * des jours fériés est inconnu, le relevé est reporté : enregistrer une
 * clôture un jour sans séance inscrirait une donnée fausse dans un historique
 * qu'on ne pourra pas reconstituer autrement.
 */
export async function shouldRunCloseSweep(now: Date = new Date()): Promise<CloseSweepDecision> {
  const clock = marketWallClock(now)
  const tradingDay = await isTradingDay(clock.date)

  if (tradingDay === null) {
    return { run: false, reason: "jours fériés inconnus : relevé de clôture reporté" }
  }
  if (!tradingDay) {
    return { run: false, reason: `${clock.date} n'est pas une séance` }
  }

  const minutesSinceClose = (clock.hour - MARKET_CLOSE_HOUR) * 60 + clock.minute
  if (minutesSinceClose < CLOSE_SWEEP_DELAY_MINUTES) {
    return { run: false, reason: `séance du ${clock.date} non terminée` }
  }

  const job = await prisma.syncJob.findUnique({ where: { key: CLOSE_SWEEP_JOB } })
  const meta = (job?.meta ?? null) as { tradingDate?: string } | null

  if (job && meta?.tradingDate === clock.date && job.status === SyncJobStatus.DONE) {
    return { run: false, reason: `clôtures du ${clock.date} déjà relevées` }
  }

  const resumed = job?.status === SyncJobStatus.RUNNING && meta?.tradingDate === clock.date
  return { run: true, tradingDate: clock.date, resumed }
}

export const CLOSE_SWEEP_JOB = "daily-close"
export const ENRICHMENT_JOB = "enrichment"

/**
 * Relève les cours de clôture de la séance, par lots.
 *
 * Le curseur est persisté à chaque lot : un redémarrage de PM2 reprend au
 * titre suivant, sans redemander les 4 000 déjà relevés. Les titres écartés
 * de l'enrichissement sont ignorés — un warrant n'a pas d'historique utile.
 */
export async function runCloseSweep(
  tradingDate: IsoDate,
  options: { batchSize?: number; signal?: AbortSignal } = {}
): Promise<TaskOutcome> {
  const config = getConfig()
  const batchSize = options.batchSize ?? config.sync.batchSize

  const job = await prisma.syncJob.findUnique({ where: { key: CLOSE_SWEEP_JOB } })
  const meta = (job?.meta ?? null) as { tradingDate?: string } | null
  const fresh = meta?.tradingDate !== tradingDate

  const total = await prisma.symbol.count({
    where: { active: true, enrichmentTier: { not: EnrichmentTier.EXCLUDED } },
  })

  const cursor = fresh ? 0 : (job?.cursorSymbolId ?? 0)

  if (fresh) {
    await prisma.syncJob.upsert({
      where: { key: CLOSE_SWEEP_JOB },
      create: {
        key: CLOSE_SWEEP_JOB,
        status: SyncJobStatus.RUNNING,
        cursorSymbolId: 0,
        total,
        startedAt: new Date(),
        lastRunAt: new Date(),
        meta: { tradingDate },
      },
      update: {
        status: SyncJobStatus.RUNNING,
        cursorSymbolId: 0,
        processed: 0,
        succeeded: 0,
        failed: 0,
        skipped: 0,
        total,
        startedAt: new Date(),
        finishedAt: null,
        lastRunAt: new Date(),
        meta: { tradingDate },
      },
    })
  }

  const batch = await prisma.symbol.findMany({
    where: {
      active: true,
      enrichmentTier: { not: EnrichmentTier.EXCLUDED },
      id: { gt: cursor },
    },
    orderBy: { id: "asc" },
    take: batchSize,
    select: {
      id: true,
      symbol: true,
      displaySymbol: true,
      description: true,
      assetKind: true,
      enrichmentTier: true,
      mic: true,
      currency: true,
      isListed: true,
    },
  })

  if (batch.length === 0) {
    await prisma.syncJob.update({
      where: { key: CLOSE_SWEEP_JOB },
      data: { status: SyncJobStatus.DONE, finishedAt: new Date(), lastRunAt: new Date() },
    })
    return { callsUsed: 0, remaining: 0, summary: `clôtures du ${tradingDate} relevées` }
  }

  let succeeded = 0
  let failed = 0

  for (const ref of batch) {
    if (options.signal?.aborted) break

    const outcome = await ensureDataset(ref, specFor(Dataset.QUOTE), {
      policy: "force-refresh",
      priority: "sync",
    })

    if (outcome.fetched) succeeded += 1
    else failed += 1
  }

  const lastId = batch.at(-1)?.id ?? cursor
  const processed = (fresh ? 0 : (job?.processed ?? 0)) + batch.length

  await prisma.syncJob.update({
    where: { key: CLOSE_SWEEP_JOB },
    data: {
      cursorSymbolId: lastId,
      processed,
      succeeded: { increment: succeeded },
      failed: { increment: failed },
      lastRunAt: new Date(),
    },
  })

  return {
    callsUsed: batch.length,
    remaining: Math.max(0, total - processed),
    summary: `clôtures ${tradingDate} : ${processed}/${total} titres (${succeeded} relevés, ${failed} en échec)`,
  }
}

// ---------------------------------------------------------------------------
// Enrichissement fondamental
// ---------------------------------------------------------------------------

type PendingWork = {
  coverageId: number
  symbolId: number
  dataset: Dataset
}

/**
 * Sélectionne le prochain lot à enrichir.
 *
 * L'ordre est le cœur de la « synchronisation intelligente » :
 *
 *   1. `priority_boost` décroissant — un titre demandé par l'agent en mode
 *      différé passe devant les 50 000 lignes en attente ;
 *   2. les jeux jamais récupérés avant les jeux à rafraîchir — mieux vaut
 *      une première couverture large qu'une poignée de titres parfaitement à
 *      jour pendant que le reste est vide ;
 *   3. `expires_at` croissant — le plus périmé d'abord.
 *
 * Les cours sont exclus de cette file : leur TTL de quinze minutes en ferait
 * une boucle de scrutation permanente, ce que le cadrage exclut. Ils sont
 * relevés une fois par séance et à la demande.
 */
async function selectPendingWork(limit: number): Promise<PendingWork[]> {
  const config = getConfig()

  return prisma.$queryRaw<PendingWork[]>`
    SELECT dc.id AS coverageId, dc.symbol_id AS symbolId, dc.dataset AS dataset
      FROM data_coverage dc
      JOIN symbols s ON s.id = dc.symbol_id
     WHERE s.active = TRUE
       AND s.enrichment_tier <> ${EnrichmentTier.EXCLUDED}
       AND dc.dataset <> ${Dataset.QUOTE}
       AND dc.status <> ${CoverageStatus.PREMIUM}
       AND dc.attempts < ${config.sync.maxAttempts}
       AND (dc.expires_at IS NULL OR dc.expires_at <= UTC_TIMESTAMP(3))
     ORDER BY dc.priority_boost DESC,
              (dc.fetched_at IS NULL) DESC,
              dc.expires_at ASC
     LIMIT ${limit}
  `
}

/** Nombre de lignes en attente d'enrichissement. */
export async function countPendingWork(): Promise<number> {
  const config = getConfig()

  const rows = await prisma.$queryRaw<{ total: bigint }[]>`
    SELECT COUNT(*) AS total
      FROM data_coverage dc
      JOIN symbols s ON s.id = dc.symbol_id
     WHERE s.active = TRUE
       AND s.enrichment_tier <> ${EnrichmentTier.EXCLUDED}
       AND dc.dataset <> ${Dataset.QUOTE}
       AND dc.status <> ${CoverageStatus.PREMIUM}
       AND dc.attempts < ${config.sync.maxAttempts}
       AND (dc.expires_at IS NULL OR dc.expires_at <= UTC_TIMESTAMP(3))
  `
  return Number(rows[0]?.total ?? 0)
}

/**
 * Traite un lot d'enrichissement.
 *
 * Le signal d'annulation est vérifié entre chaque appel : c'est ce qui permet
 * au worker de rendre la main en moins d'une seconde quand une demande
 * prioritaire arrive ou quand PM2 demande l'arrêt.
 */
export async function runEnrichmentBatch(
  options: { batchSize?: number; signal?: AbortSignal; onBeforeCall?: () => Promise<boolean> } = {}
): Promise<TaskOutcome> {
  const config = getConfig()
  const batchSize = options.batchSize ?? config.sync.batchSize

  const work = await selectPendingWork(batchSize)
  if (work.length === 0) {
    await prisma.syncJob.upsert({
      where: { key: ENRICHMENT_JOB },
      create: { key: ENRICHMENT_JOB, status: SyncJobStatus.IDLE, lastRunAt: new Date() },
      update: { status: SyncJobStatus.IDLE, lastRunAt: new Date() },
    })
    return { callsUsed: 0, remaining: 0, summary: "enrichissement à jour" }
  }

  const refs = new Map<number, SymbolRef | null>()
  let callsUsed = 0
  let succeeded = 0
  let failed = 0
  let skipped = 0

  for (const item of work) {
    if (options.signal?.aborted) break
    if (options.onBeforeCall && !(await options.onBeforeCall())) break

    if (!isSyncable(item.dataset)) {
      skipped += 1
      continue
    }

    let ref = refs.get(item.symbolId)
    if (ref === undefined) {
      const row = await prisma.symbol.findUnique({
        where: { id: item.symbolId },
        select: {
          id: true,
          symbol: true,
          displaySymbol: true,
          description: true,
          assetKind: true,
          enrichmentTier: true,
          mic: true,
          currency: true,
          isListed: true,
        },
      })
      ref = row
      refs.set(item.symbolId, row)
    }

    if (!ref) {
      skipped += 1
      continue
    }

    const outcome = await ensureDataset(ref, specFor(item.dataset), {
      policy: "cache-first",
      priority: "sync",
    })

    callsUsed += 1
    if (outcome.errorCode === null) succeeded += 1
    else failed += 1
  }

  const remaining = await countPendingWork()

  await prisma.syncJob.upsert({
    where: { key: ENRICHMENT_JOB },
    create: {
      key: ENRICHMENT_JOB,
      status: SyncJobStatus.RUNNING,
      processed: callsUsed,
      succeeded,
      failed,
      skipped,
      total: remaining + callsUsed,
      startedAt: new Date(),
      lastRunAt: new Date(),
    },
    update: {
      status: SyncJobStatus.RUNNING,
      processed: { increment: callsUsed },
      succeeded: { increment: succeeded },
      failed: { increment: failed },
      skipped: { increment: skipped },
      total: remaining + callsUsed,
      lastRunAt: new Date(),
    },
  })

  return {
    callsUsed,
    remaining,
    summary: `enrichissement : ${succeeded} succès, ${failed} échecs, ${skipped} ignorés, ${remaining} en attente`,
  }
}

// ---------------------------------------------------------------------------
// Entretien
// ---------------------------------------------------------------------------

/** Purge périodique des données d'exploitation et des actualités anciennes. */
export async function runMaintenance(): Promise<TaskOutcome> {
  const [operational, news] = await Promise.all([pruneOperationalData(), pruneNews()])

  return {
    callsUsed: 0,
    remaining: 0,
    summary:
      `entretien : ${operational.apiCalls} appels journalisés purgés, ` +
      `${operational.quotaWindows} fenêtres de quota, ${news} articles`,
  }
}
