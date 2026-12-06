/**
 * Gouverneur de quota.
 *
 * L'offre gratuite de Finnhub autorise 60 appels par minute, tous processus
 * confondus. Or Aurion en fait tourner au moins deux : l'application Next et
 * le worker de synchronisation. Un compteur en mémoire par processus ne peut
 * donc pas tenir la promesse « respecter strictement les quotas » — deux
 * compteurs à 55 font 110 appels.
 *
 * La réservation passe par une ligne de `quota_windows`, une par minute, et
 * un `UPDATE` conditionnel : `SET used = used + 1 WHERE used < plafond`.
 * MariaDB garantit l'atomicité de cette opération, et le nombre de lignes
 * affectées dit si le créneau a été obtenu. C'est le seul point de vérité,
 * partagé par tous les processus.
 *
 * Trois règles organisent le partage :
 *
 *   1. L'agent et l'interface peuvent consommer jusqu'au plafond de sécurité.
 *   2. La synchronisation de fond s'arrête plus tôt, en laissant intacte une
 *      réserve de créneaux. Elle exploite donc tout le quota inutilisé, sans
 *      jamais pouvoir affamer une demande prioritaire.
 *   3. Toute demande prioritaire pose une pause courte, relevée à chaque
 *      nouvelle demande. Le worker la constate avant son appel suivant et
 *      rend la main en moins d'une seconde, sans redémarrage ni signal.
 *
 * Les en-têtes `x-ratelimit-*` du fournisseur recalent le compteur après
 * chaque appel : si notre vision diverge de la sienne, c'est la sienne qui
 * fait foi.
 */

import { CallPriority } from "@/generated/prisma/enums"
import { prisma } from "@/lib/db/client"
import { getConfig } from "@/lib/market-data/config"
import { MarketDataError } from "@/lib/market-data/errors"
import { sleep, startOfMinute } from "@/lib/market-data/time"
import type { RequestPriority } from "@/lib/market-data/types"

const PRIORITY_TO_COLUMN: Record<RequestPriority, CallPriority> = {
  agent: CallPriority.AGENT,
  interactive: CallPriority.INTERACTIVE,
  sync: CallPriority.SYNC,
}

export function toCallPriority(priority: RequestPriority): CallPriority {
  return PRIORITY_TO_COLUMN[priority]
}

/** `true` pour les priorités qui passent avant la synchronisation. */
export function isPriorityRequest(priority: RequestPriority): boolean {
  return priority !== "sync"
}

export type QuotaSnapshot = {
  windowStart: Date
  limitPerMinute: number
  /** Plafond que le service s'impose, sous la limite du fournisseur. */
  safetyCap: number
  /** Plafond applicable à la synchronisation de fond. */
  syncCap: number
  used: number
  agentUsed: number
  interactiveUsed: number
  syncUsed: number
  rejected: number
  /** Créneaux encore disponibles pour une demande prioritaire. */
  availableForPriority: number
  /** Créneaux encore disponibles pour la synchronisation. */
  availableForSync: number
  /** Dernière valeur de `x-ratelimit-remaining` renvoyée par le fournisseur. */
  providerRemaining: number | null
  providerResetAt: Date | null
  syncEnabled: boolean
  syncPausedUntil: Date | null
  /** `true` si la synchronisation doit s'abstenir à cet instant. */
  syncPaused: boolean
}

/** Plafond applicable à une priorité donnée. */
function capFor(priority: RequestPriority): number {
  const { safetyCap, priorityHeadroom } = getConfig().quota
  return isPriorityRequest(priority) ? safetyCap : Math.max(1, safetyCap - priorityHeadroom)
}

/**
 * Tente une réservation sans attendre.
 *
 * `null` signifie « créneau obtenu ». Toute autre valeur est la raison du
 * refus, utilisable telle quelle dans un message d'erreur.
 */
export async function tryReserve(priority: RequestPriority): Promise<"quota" | "paused" | null> {
  const config = getConfig()
  const windowStart = startOfMinute(new Date())
  const cap = capFor(priority)

  if (!isPriorityRequest(priority)) {
    const control = await readControl()
    if (!control.syncEnabled) return "paused"
    if (control.syncPausedUntil && control.syncPausedUntil.getTime() > Date.now()) return "paused"
  }

  // La fenêtre doit exister avant d'être incrémentée. `ON DUPLICATE KEY` rend
  // l'opération idempotente entre processus concurrents.
  await prisma.$executeRaw`
    INSERT INTO quota_windows (window_start, limit_per_minute, used, agent_used, interactive_used, sync_used, rejected, updated_at)
    VALUES (${windowStart}, ${config.quota.limitPerMinute}, 0, 0, 0, 0, 0, NOW(3))
    ON DUPLICATE KEY UPDATE limit_per_minute = VALUES(limit_per_minute)
  `

  const isAgent = priority === "agent" ? 1 : 0
  const isInteractive = priority === "interactive" ? 1 : 0
  const isSync = priority === "sync" ? 1 : 0

  // Le fournisseur reste l'autorité : si son compteur annonce la fenêtre
  // saturée, on s'abstient même si le nôtre pense avoir de la marge.
  const providerGuard = isPriorityRequest(priority) ? 0 : config.quota.priorityHeadroom

  const granted = await prisma.$executeRaw`
    UPDATE quota_windows
       SET used = used + 1,
           agent_used = agent_used + ${isAgent},
           interactive_used = interactive_used + ${isInteractive},
           sync_used = sync_used + ${isSync},
           updated_at = NOW(3)
     WHERE window_start = ${windowStart}
       AND used < ${cap}
       AND (provider_remaining IS NULL
            OR provider_reset_at IS NULL
            OR provider_reset_at <= NOW(3)
            OR provider_remaining > ${providerGuard})
  `

  if (granted === 1) return null

  await prisma.$executeRaw`
    UPDATE quota_windows SET rejected = rejected + 1, updated_at = NOW(3)
     WHERE window_start = ${windowStart}
  `
  return "quota"
}

/**
 * Réserve un créneau, en patientant si nécessaire.
 *
 * La fenêtre de quota se renouvelle chaque minute : attendre quelques
 * centaines de millisecondes suffit souvent. Passé le délai configuré, l'appel
 * échoue avec `quota_exhausted` — à charge de l'appelant de servir la donnée
 * en base, marquée périmée, plutôt que de propager une erreur.
 */
export async function reserve(
  priority: RequestPriority,
  options: { signal?: AbortSignal; waitMs?: number } = {}
): Promise<void> {
  const { quota } = getConfig()
  const deadline = Date.now() + (options.waitMs ?? quota.waitTimeoutMs)

  for (;;) {
    if (options.signal?.aborted) {
      throw new MarketDataError("quota_exhausted", "Réservation de quota annulée")
    }

    const refusal = await tryReserve(priority)
    if (refusal === null) return

    if (Date.now() >= deadline) {
      throw new MarketDataError(
        "quota_exhausted",
        refusal === "paused"
          ? "Synchronisation en pause au profit des demandes prioritaires"
          : "Quota du fournisseur saturé pour la minute en cours",
        { details: { priority, refusal } }
      )
    }

    await sleep(quota.pollIntervalMs, options.signal)
  }
}

/**
 * Restitue un créneau réservé mais finalement inutilisé.
 *
 * Appelée quand l'appel est abandonné avant d'avoir atteint le fournisseur :
 * le créneau n'a pas été consommé chez lui, il ne doit pas l'être chez nous.
 */
export async function release(priority: RequestPriority): Promise<void> {
  const windowStart = startOfMinute(new Date())
  const isAgent = priority === "agent" ? 1 : 0
  const isInteractive = priority === "interactive" ? 1 : 0
  const isSync = priority === "sync" ? 1 : 0

  await prisma.$executeRaw`
    UPDATE quota_windows
       SET used = GREATEST(used - 1, 0),
           agent_used = GREATEST(agent_used - ${isAgent}, 0),
           interactive_used = GREATEST(interactive_used - ${isInteractive}, 0),
           sync_used = GREATEST(sync_used - ${isSync}, 0),
           updated_at = NOW(3)
     WHERE window_start = ${windowStart}
  `
}

/**
 * Recale le compteur sur les en-têtes du fournisseur.
 *
 * `x-ratelimit-remaining` est la seule mesure fiable du quota restant : notre
 * compteur ignore les appels passés par d'autres moyens (un test manuel, un
 * script) alors que le fournisseur, lui, les a comptés.
 */
export async function recordProviderQuota(headers: Headers): Promise<void> {
  const remaining = Number.parseInt(headers.get("x-ratelimit-remaining") ?? "", 10)
  const limit = Number.parseInt(headers.get("x-ratelimit-limit") ?? "", 10)
  const reset = Number.parseInt(headers.get("x-ratelimit-reset") ?? "", 10)

  if (!Number.isFinite(remaining)) return

  const windowStart = startOfMinute(new Date())
  const resetAt = Number.isFinite(reset) ? new Date(reset * 1000) : null
  const limitValue = Number.isFinite(limit) ? limit : getConfig().quota.limitPerMinute

  await prisma.$executeRaw`
    UPDATE quota_windows
       SET provider_remaining = ${remaining},
           provider_reset_at = ${resetAt},
           limit_per_minute = ${limitValue},
           updated_at = NOW(3)
     WHERE window_start = ${windowStart}
  `
}

/**
 * Suspend la synchronisation pour laisser passer une demande prioritaire.
 *
 * Volontairement « au plus tard » : si plusieurs demandes arrivent, la pause
 * la plus lointaine gagne, et l'enrichissement ne reprend qu'une fois le
 * calme revenu.
 */
export async function pauseSyncForPriority(): Promise<void> {
  const until = new Date(Date.now() + getConfig().quota.syncPauseMs)
  await prisma.$executeRaw`
    INSERT INTO service_control (id, sync_enabled, sync_paused_until, updated_at)
    VALUES (1, TRUE, ${until}, NOW(3))
    ON DUPLICATE KEY UPDATE
      sync_paused_until = GREATEST(COALESCE(sync_paused_until, ${until}), ${until}),
      updated_at = NOW(3)
  `
}

/** Active ou désactive durablement la synchronisation de fond. */
export async function setSyncEnabled(enabled: boolean, note?: string): Promise<void> {
  await prisma.$executeRaw`
    INSERT INTO service_control (id, sync_enabled, note, updated_at)
    VALUES (1, ${enabled}, ${note ?? null}, NOW(3))
    ON DUPLICATE KEY UPDATE sync_enabled = ${enabled}, note = ${note ?? null}, updated_at = NOW(3)
  `
}

type ControlState = {
  syncEnabled: boolean
  syncPausedUntil: Date | null
}

async function readControl(): Promise<ControlState> {
  const row = await prisma.serviceControl.findUnique({ where: { id: 1 } })
  return {
    syncEnabled: row?.syncEnabled ?? true,
    syncPausedUntil: row?.syncPausedUntil ?? null,
  }
}

/** `true` si la synchronisation doit s'abstenir à cet instant. */
export async function isSyncPaused(): Promise<boolean> {
  const control = await readControl()
  if (!control.syncEnabled) return true
  return control.syncPausedUntil !== null && control.syncPausedUntil.getTime() > Date.now()
}

/** État complet du quota, pour le monitoring. */
export async function snapshot(): Promise<QuotaSnapshot> {
  const config = getConfig()
  const windowStart = startOfMinute(new Date())
  const [window, control] = await Promise.all([
    prisma.quotaWindow.findUnique({ where: { windowStart } }),
    readControl(),
  ])

  const used = window?.used ?? 0
  const safetyCap = config.quota.safetyCap
  const syncCap = Math.max(1, safetyCap - config.quota.priorityHeadroom)

  return {
    windowStart,
    limitPerMinute: window?.limitPerMinute ?? config.quota.limitPerMinute,
    safetyCap,
    syncCap,
    used,
    agentUsed: window?.agentUsed ?? 0,
    interactiveUsed: window?.interactiveUsed ?? 0,
    syncUsed: window?.syncUsed ?? 0,
    rejected: window?.rejected ?? 0,
    availableForPriority: Math.max(0, safetyCap - used),
    availableForSync: Math.max(0, syncCap - used),
    providerRemaining: window?.providerRemaining ?? null,
    providerResetAt: window?.providerResetAt ?? null,
    syncEnabled: control.syncEnabled,
    syncPausedUntil: control.syncPausedUntil,
    syncPaused:
      !control.syncEnabled ||
      (control.syncPausedUntil !== null && control.syncPausedUntil.getTime() > Date.now()),
  }
}

/** Supprime les fenêtres de quota hors période de conservation. */
export async function pruneWindows(): Promise<number> {
  const cutoff = new Date(Date.now() - getConfig().retention.quotaWindowDays * 86_400_000)
  const result = await prisma.quotaWindow.deleteMany({ where: { windowStart: { lt: cutoff } } })
  return result.count
}
