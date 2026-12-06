/**
 * Rafraîchissement à la demande.
 *
 * C'est le point d'entrée dont l'agent se sert quand il veut une donnée à
 * jour maintenant, et non « la dernière connue ». Deux modes, qui répondent à
 * deux besoins différents :
 *
 *   * `await` — les appels sont exécutés tout de suite, en priorité absolue
 *     sur la synchronisation de fond, et la fonction rend la main quand c'est
 *     fait. Pour un titre que l'agent est en train d'analyser.
 *   * `background` — rien n'est appelé : les jeux demandés passent en tête de
 *     la file du worker. Pour une liste de titres repérés par un screening,
 *     dont on veut les fondamentaux frais sans attendre.
 *
 * Dans les deux cas, le rapport dit exactement ce qui a été rafraîchi, ce qui
 * a échoué et pourquoi. Un échec n'est pas une exception : c'est une ligne du
 * rapport, et la donnée précédente reste servie par les lectures normales.
 */

import { CoverageStatus, Dataset, EnrichmentTier } from "@/generated/prisma/enums"
import { getConfig, datasetsForTier } from "@/lib/market-data/config"
import { boostPriority, readCoverageMap } from "@/lib/market-data/coverage"
import { isSyncable, specFor } from "@/lib/market-data/datasets"
import { ensureDataset, resolveSymbol } from "@/lib/market-data/ensure"
import { MarketDataError, type MarketDataErrorCode } from "@/lib/market-data/errors"
import * as quota from "@/lib/market-data/quota/governor"
import type { QuotaSnapshot } from "@/lib/market-data/quota/governor"
import { secondsBetween } from "@/lib/market-data/time"
import type { RequestPriority } from "@/lib/market-data/types"

export type RefreshMode = "await" | "background"

export type RefreshOptions = {
  /** Jeux à rafraîchir. Par défaut, ceux du niveau d'enrichissement du titre. */
  datasets?: Dataset[]
  mode?: RefreshMode
  priority?: RequestPriority
  /** Délai d'attente par jeu de données, en mode `await`. */
  timeoutMs?: number
}

export type DatasetRefreshResult = {
  dataset: Dataset
  /** `true` si un appel au fournisseur a eu lieu et a abouti. */
  refreshed: boolean
  status: CoverageStatus
  errorCode: MarketDataErrorCode | null
  errorMessage: string | null
  fetchedAt: Date | null
  ageSeconds: number | null
}

export type RefreshReport = {
  symbol: string
  mode: RefreshMode
  results: DatasetRefreshResult[]
  /** Jeux mis en tête de file, en mode `background`. */
  queued: Dataset[]
  quota: QuotaSnapshot
  durationMs: number
}

/**
 * Rafraîchit un titre.
 *
 * Les jeux sont traités séquentiellement : le gouverneur de quota sérialise
 * de toute façon les appels, et les lancer en parallèle ne ferait qu'empiler
 * des attentes tout en rendant l'ordre imprévisible. Ici, l'ordre compte —
 * le profil et les fondamentaux arrivent avant les dépôts réglementaires.
 */
export async function refreshSymbol(
  symbol: string,
  options: RefreshOptions = {}
): Promise<RefreshReport> {
  const startedAt = Date.now()
  const ref = await resolveSymbol(symbol)
  const mode = options.mode ?? "await"
  const priority = options.priority ?? "agent"

  if (ref.enrichmentTier === EnrichmentTier.EXCLUDED && options.datasets === undefined) {
    throw new MarketDataError(
      "bad_request",
      `${ref.symbol} est un instrument écarté de l'enrichissement (${ref.assetKind}). ` +
        "Précisez explicitement les jeux de données si le rafraîchissement est voulu.",
      { details: { symbol: ref.symbol, assetKind: ref.assetKind } }
    )
  }

  const requested = options.datasets ?? [...datasetsForTier(ref.enrichmentTier)]
  const datasets = requested.filter((dataset) => isSyncable(dataset))

  if (datasets.length === 0) {
    throw new MarketDataError("bad_request", "Aucun jeu de données rafraîchissable dans la demande", {
      details: { requested },
    })
  }

  if (mode === "background") {
    await boostPriority(ref.id, datasets)
    const coverage = await readCoverageMap(ref.id, datasets)
    const now = new Date()

    return {
      symbol: ref.symbol,
      mode,
      results: datasets.map((dataset) => {
        const record = coverage.get(dataset)
        return {
          dataset,
          refreshed: false,
          status: record?.status ?? CoverageStatus.PENDING,
          errorCode: null,
          errorMessage: null,
          fetchedAt: record?.fetchedAt ?? null,
          ageSeconds: record?.fetchedAt ? secondsBetween(record.fetchedAt, now) : null,
        }
      }),
      queued: datasets,
      quota: await quota.snapshot(),
      durationMs: Date.now() - startedAt,
    }
  }

  const results: DatasetRefreshResult[] = []
  const now = new Date()

  for (const dataset of datasets) {
    const outcome = await ensureDataset(ref, specFor(dataset), {
      policy: "force-refresh",
      priority,
      timeoutMs: options.timeoutMs ?? getConfig().provider.timeoutMs,
    })

    results.push({
      dataset,
      refreshed: outcome.fetched,
      status: outcome.coverage.status,
      errorCode: outcome.errorCode,
      errorMessage: outcome.errorMessage,
      fetchedAt: outcome.coverage.fetchedAt,
      ageSeconds: outcome.coverage.fetchedAt ? secondsBetween(outcome.coverage.fetchedAt, now) : null,
    })
  }

  return {
    symbol: ref.symbol,
    mode,
    results,
    queued: [],
    quota: await quota.snapshot(),
    durationMs: Date.now() - startedAt,
  }
}

/**
 * Rafraîchit plusieurs titres.
 *
 * En mode `await`, le coût en quota est le produit du nombre de titres par le
 * nombre de jeux : à 55 appels par minute, rafraîchir dix titres sur neuf
 * jeux prend près de deux minutes. Le mode `background` est presque toujours
 * le bon choix au-delà de quelques titres — d'où l'avertissement renvoyé.
 */
export async function refreshSymbols(
  symbols: readonly string[],
  options: RefreshOptions = {}
): Promise<{ reports: RefreshReport[]; warnings: string[] }> {
  const reports: RefreshReport[] = []
  const warnings: string[] = []
  const mode = options.mode ?? "await"

  if (mode === "await" && symbols.length > 5) {
    warnings.push(
      `${symbols.length} titres demandés en mode « await » : l'appel va durer plusieurs minutes ` +
        "sous la contrainte de quota. Le mode « background » rend la main immédiatement."
    )
  }

  for (const symbol of symbols) {
    try {
      reports.push(await refreshSymbol(symbol, options))
    } catch (error) {
      warnings.push(
        `${symbol} : ${error instanceof Error ? error.message : "échec de rafraîchissement"}`
      )
    }
  }

  return { reports, warnings }
}
