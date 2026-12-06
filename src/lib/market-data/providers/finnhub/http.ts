/**
 * Client HTTP Finnhub.
 *
 * C'est le seul point du service qui parle au fournisseur, et le seul qui
 * consomme du quota. Chaque appel y est soumis à la même discipline :
 *
 *   1. **Capacité vérifiée** — une capacité connue comme payante est refusée
 *      sur place. Pas d'appel, pas de quota dépensé pour un 403 attendu.
 *   2. **Priorité honorée** — une demande de l'agent ou de l'interface
 *      suspend la synchronisation de fond avant de réserver son créneau.
 *   3. **Quota réservé** — la réservation est partagée entre processus
 *      (cf. `quota/governor.ts`) ; sans créneau, l'appel n'a pas lieu.
 *   4. **Réponse validée** — le corps est confronté à un schéma. Une réponse
 *      inattendue devient une erreur explicite, jamais une donnée douteuse
 *      qui remonterait jusqu'à l'agent.
 *   5. **Appel journalisé** — endpoint, statut, durée, classe d'erreur. C'est
 *      la matière du monitoring par endpoint.
 *
 * Les erreurs non réessayables (`premium`, `not_found`, `unauthorized`) ne
 * sont jamais relancées : le résultat est acquis, insister coûterait du quota
 * pour rien.
 */

import type { ZodType } from "zod"
import { prisma } from "@/lib/db/client"
import { getConfig } from "@/lib/market-data/config"
import { MarketDataError, TERMINAL_CODES, toMarketDataError } from "@/lib/market-data/errors"
import * as quota from "@/lib/market-data/quota/governor"
import { sleep } from "@/lib/market-data/time"
import { capabilityOf } from "@/lib/market-data/providers/finnhub/capabilities"
import type { CapabilityKey, ProviderCallContext } from "@/lib/market-data/providers/types"

export type RequestOptions<T> = {
  capability: CapabilityKey
  /** Endpoint appelé. Peut préciser la capacité (`/stock/eps-estimate`). */
  endpoint: string
  params?: Record<string, string | number | boolean | undefined | null>
  schema: ZodType<T>
  context: ProviderCallContext
}

/** Exécute un appel au fournisseur, quota et journalisation compris. */
export async function finnhubRequest<T>(options: RequestOptions<T>): Promise<T> {
  const config = getConfig()
  const capability = capabilityOf(options.capability)

  if (capability.status === "premium") {
    throw new MarketDataError(
      "premium",
      `L'endpoint ${capability.endpoint ?? options.endpoint} est réservé aux offres payantes de Finnhub`,
      { endpoint: options.endpoint, details: { capability: options.capability, note: capability.note } }
    )
  }
  if (capability.status === "unsupported") {
    throw new MarketDataError("unsupported", `Capacité ${options.capability} non publiée par Finnhub`, {
      endpoint: options.endpoint,
    })
  }
  if (!config.provider.apiKey) {
    throw new MarketDataError("unauthorized", "FINNHUB_API_KEY est absente de l'environnement", {
      endpoint: options.endpoint,
    })
  }

  let lastError: MarketDataError | null = null

  for (let attempt = 0; attempt <= config.provider.maxRetries; attempt += 1) {
    try {
      return await executeOnce(options)
    } catch (error) {
      const normalized = toMarketDataError(error, options.endpoint)
      lastError = normalized

      if (TERMINAL_CODES.has(normalized.code) || !normalized.retryable) break
      if (attempt === config.provider.maxRetries) break

      // Progression exponentielle : une limite de débit se desserre en
      // quelques centaines de millisecondes, une panne réseau demande plus.
      const delay = config.provider.retryBaseDelayMs * 2 ** attempt
      await sleep(delay, options.context.signal)
    }
  }

  throw lastError ?? new MarketDataError("provider_error", "Échec inexpliqué", { endpoint: options.endpoint })
}

async function executeOnce<T>(options: RequestOptions<T>): Promise<T> {
  const config = getConfig()
  const { context } = options

  // Une demande prioritaire fait reculer la synchronisation avant même de
  // réserver : le worker constate la pause et libère le quota.
  if (quota.isPriorityRequest(context.priority)) {
    await quota.pauseSyncForPriority()
  }

  await quota.reserve(context.priority, { signal: context.signal })

  const url = buildUrl(options.endpoint, options.params)
  const startedAt = Date.now()
  const timeout = AbortSignal.timeout(config.provider.timeoutMs)
  const signal = context.signal ? AbortSignal.any([context.signal, timeout]) : timeout

  let response: Response
  try {
    response = await fetch(url, {
      signal,
      headers: { Accept: "application/json" },
      // Le service gère son propre cache en base : celui de Next ferait
      // doublon et masquerait la fraîcheur réelle de la donnée.
      cache: "no-store",
    })
  } catch (error) {
    // L'appel n'a pas atteint le fournisseur : le créneau n'a pas été
    // consommé chez lui, on le rend.
    await quota.release(context.priority).catch(() => undefined)
    const normalized = toMarketDataError(error, options.endpoint)
    await logCall(options, null, normalized.code, Date.now() - startedAt)
    throw normalized
  }

  await quota.recordProviderQuota(response.headers).catch(() => undefined)

  const body = await response.text()
  const durationMs = Date.now() - startedAt

  if (!response.ok) {
    const failure = classifyFailure(response.status, body, options.endpoint)
    await logCall(options, response.status, failure.code, durationMs)
    throw failure
  }

  let parsedJson: unknown
  try {
    parsedJson = body.trim() === "" ? null : JSON.parse(body)
  } catch (error) {
    await logCall(options, response.status, "invalid_response", durationMs)
    throw new MarketDataError("invalid_response", "Réponse non JSON du fournisseur", {
      endpoint: options.endpoint,
      httpStatus: response.status,
      cause: error,
    })
  }

  const parsed = options.schema.safeParse(parsedJson)
  if (!parsed.success) {
    await logCall(options, response.status, "invalid_response", durationMs)
    throw new MarketDataError("invalid_response", "Réponse non conforme au schéma attendu", {
      endpoint: options.endpoint,
      httpStatus: response.status,
      details: { issues: parsed.error.issues.slice(0, 5) },
    })
  }

  await logCall(options, response.status, null, durationMs)
  return parsed.data
}

function buildUrl(
  endpoint: string,
  params: Record<string, string | number | boolean | undefined | null> = {}
): string {
  const config = getConfig()
  const url = new URL(`${config.provider.baseUrl}${endpoint}`)
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue
    url.searchParams.set(key, String(value))
  }
  url.searchParams.set("token", config.provider.apiKey)
  return url.toString()
}

/**
 * Traduit un échec HTTP en erreur de domaine.
 *
 * Finnhub répond indifféremment 401 ou 403 avec le même corps
 * (`You don't have access to this resource.`) selon l'endpoint : c'est le
 * message, et non le statut, qui distingue une restriction d'offre d'une clé
 * invalide. Mesuré sur `/stock/symbol?exchange=PA` (401) et
 * `/stock/candle` (403).
 */
function classifyFailure(status: number, body: string, endpoint: string): MarketDataError {
  const message = extractMessage(body)
  const looksLikeAccessRestriction = /don't have access|no access|premium/i.test(message)

  if (status === 429) {
    return new MarketDataError("rate_limited", "Limite de débit du fournisseur atteinte", {
      endpoint,
      httpStatus: status,
    })
  }
  if (status === 403 || (status === 401 && looksLikeAccessRestriction)) {
    return new MarketDataError("premium", message || "Accès refusé par le fournisseur", {
      endpoint,
      httpStatus: status,
    })
  }
  if (status === 401) {
    return new MarketDataError("unauthorized", message || "Clé d'API refusée", {
      endpoint,
      httpStatus: status,
    })
  }
  if (status === 404) {
    return new MarketDataError("not_found", message || "Ressource inconnue", {
      endpoint,
      httpStatus: status,
    })
  }
  if (status === 422 || status === 400) {
    return new MarketDataError("bad_request", message || "Requête refusée", {
      endpoint,
      httpStatus: status,
    })
  }
  return new MarketDataError("provider_error", message || `Erreur HTTP ${status}`, {
    endpoint,
    httpStatus: status,
  })
}

function extractMessage(body: string): string {
  try {
    const parsed: unknown = JSON.parse(body)
    if (parsed && typeof parsed === "object" && "error" in parsed) {
      const error = (parsed as { error: unknown }).error
      if (typeof error === "string") return error
    }
  } catch {
    // Corps non JSON : on retombe sur le texte brut, tronqué.
  }
  return body.slice(0, 200)
}

/**
 * Journalise l'appel.
 *
 * Volontairement silencieuse en cas d'échec : un défaut de journalisation ne
 * doit jamais faire échouer une récupération de donnée réussie.
 */
async function logCall<T>(
  options: RequestOptions<T>,
  httpStatus: number | null,
  errorCode: string | null,
  durationMs: number
): Promise<void> {
  try {
    await prisma.apiCall.create({
      data: {
        provider: getConfig().provider.name,
        endpoint: options.endpoint.slice(0, 64),
        symbol: options.context.symbol?.slice(0, 64) ?? null,
        priority: quota.toCallPriority(options.context.priority),
        httpStatus,
        ok: errorCode === null,
        errorCode,
        durationMs,
      },
    })
  } catch {
    // Journal indisponible : l'appel reste valide.
  }
}
