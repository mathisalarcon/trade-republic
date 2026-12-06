/**
 * Boucle de synchronisation.
 *
 * Elle n'a qu'une responsabilité : choisir quoi faire ensuite, et céder la
 * place au bon moment. Tout le travail réel est dans `tasks.ts`.
 *
 * L'ordre de priorité est fixe et délibéré : les jeux globaux d'abord (un
 * appel pour tout l'univers), puis le relevé de clôture s'il est dû (fenêtre
 * qui ne se rattrape pas), puis l'enrichissement fondamental (le gros du
 * travail, indéfiniment reportable d'un lot).
 *
 * Deux garde-fous encadrent chaque appel :
 *
 *   * **la pause prioritaire** — toute demande de l'agent ou de l'interface
 *     pose un verrou de quelques secondes, vérifié avant chaque appel. La
 *     boucle s'interrompt au milieu d'un lot sans attendre sa fin ;
 *   * **la réserve de quota** — la synchronisation ne peut pas réserver les
 *     derniers créneaux de la minute. Elle exploite donc tout le quota
 *     inutilisé, mais jamais celui qui pourrait manquer à une demande
 *     prioritaire.
 */

import * as quota from "@/lib/market-data/quota/governor"
import { getConfig } from "@/lib/market-data/config"
import { sleep } from "@/lib/market-data/time"
import {
  countPendingWork,
  runCloseSweep,
  runEnrichmentBatch,
  runGlobalTasks,
  runMaintenance,
  shouldRunCloseSweep,
} from "@/lib/market-data/sync/tasks"

export type JobName = "global" | "close" | "enrichment" | "maintenance"

export const ALL_JOBS: JobName[] = ["global", "close", "enrichment", "maintenance"]

export type RunnerOptions = {
  /** Tâches autorisées. Toutes par défaut. */
  jobs?: JobName[]
  /** Un seul passage, puis sortie. Pratique en cron ou pour un test. */
  once?: boolean
  signal?: AbortSignal
  /** Journalisation. `console.log` par défaut. */
  log?: (message: string) => void
}

/** Horodatage court, pour des journaux lisibles sous PM2. */
function stamp(): string {
  return new Date().toISOString().replace("T", " ").slice(0, 19)
}

/**
 * Exécute la boucle jusqu'à l'annulation.
 *
 * Renvoie le nombre de passages effectués — utile en mode `once` et dans les
 * tests.
 */
export async function runSyncLoop(options: RunnerOptions = {}): Promise<number> {
  const config = getConfig()
  const jobs = new Set(options.jobs ?? ALL_JOBS)
  const log = options.log ?? ((message: string) => console.log(`[market-data] ${stamp()} ${message}`))
  const signal = options.signal

  let passes = 0
  let lastMaintenanceAt = 0

  log(
    `démarrage · fournisseur ${config.provider.name} · ` +
      `plafond ${config.quota.safetyCap}/min dont ${config.quota.priorityHeadroom} réservés aux demandes prioritaires · ` +
      `tâches : ${[...jobs].join(", ")}`
  )

  while (!signal?.aborted) {
    passes += 1
    let didWork = false

    // Une demande prioritaire est en cours : la synchronisation s'abstient.
    if (await quota.isSyncPaused()) {
      if (options.once) break
      await sleep(Math.min(config.quota.syncPauseMs, 2_000), signal)
      continue
    }

    if (jobs.has("global")) {
      const outcome = await runGlobalTasks(signal)
      if (outcome.callsUsed > 0) {
        didWork = true
        log(outcome.summary)
      }
    }

    if (jobs.has("close") && !signal?.aborted) {
      const decision = await shouldRunCloseSweep()
      if (decision.run) {
        const outcome = await runCloseSweep(decision.tradingDate, { signal })
        if (outcome.callsUsed > 0) {
          didWork = true
          log(outcome.summary)
        }
      }
    }

    if (jobs.has("enrichment") && !signal?.aborted) {
      // La boucle interroge le gouverneur avant chaque appel du lot : c'est
      // ce qui rend l'enrichissement interruptible à la granularité de
      // l'appel, et non du lot.
      const outcome = await runEnrichmentBatch({
        signal,
        onBeforeCall: async () => {
          if (await quota.isSyncPaused()) return false
          const snapshot = await quota.snapshot()
          return snapshot.availableForSync > 0
        },
      })

      if (outcome.callsUsed > 0) {
        didWork = true
        log(outcome.summary)
      }
    }

    if (jobs.has("maintenance") && Date.now() - lastMaintenanceAt > 3_600_000) {
      lastMaintenanceAt = Date.now()
      const outcome = await runMaintenance()
      log(outcome.summary)
    }

    if (options.once) break

    if (!didWork) {
      const pending = await countPendingWork()
      log(
        pending === 0
          ? `rien à faire · prochaine vérification dans ${Math.round(config.sync.idleDelayMs / 1000)} s`
          : `${pending} lignes en attente mais aucun créneau de quota disponible · pause`
      )
      await sleep(config.sync.idleDelayMs, signal)
    }
  }

  log(`arrêt après ${passes} passage${passes > 1 ? "s" : ""}`)
  return passes
}
