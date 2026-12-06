/**
 * Socle des routes `market-data`.
 *
 * Trois préoccupations, rassemblées pour que chaque route reste une ligne de
 * lecture et rien d'autre :
 *
 *   * **Sérialisation sûre.** Les lignes renvoyées par MariaDB contiennent des
 *     `BigInt` et des `Decimal` que `JSON.stringify` refuse ou dégrade. Le
 *     sérialiseur ci-dessous les normalise, et rend les dates en ISO 8601.
 *   * **Erreurs traduites.** Les codes du domaine deviennent des statuts HTTP
 *     cohérents, sans jamais perdre le code d'origine — c'est lui qui permet à
 *     l'appelant de distinguer « donnée réservée aux offres payantes » de
 *     « panne du fournisseur ».
 *   * **Pas de prérendu.** Avec Cache Components, un handler `GET` qui ne lit
 *     aucune donnée de requête peut être prérendu à la compilation — donc
 *     interroger la base pendant `next build`. `await connection()` l'évite.
 */

import { unstable_rethrow } from "next/navigation"
import { connection } from "next/server"
import { isMarketDataError, MarketDataError, type MarketDataErrorCode } from "@/lib/market-data/errors"
import type { FetchPolicy, ReadOptions, RequestPriority } from "@/lib/market-data/types"

/** Correspondance entre codes du domaine et statuts HTTP. */
const STATUS_BY_CODE: Record<MarketDataErrorCode, number> = {
  bad_request: 400,
  unauthorized: 401,
  not_found: 404,
  // La donnée existe chez le fournisseur mais l'offre en cours n'y donne pas
  // accès : ce n'est ni une erreur du client, ni une panne.
  premium: 402,
  unsupported: 501,
  rate_limited: 429,
  quota_exhausted: 429,
  timeout: 504,
  network: 502,
  provider_error: 502,
  invalid_response: 502,
}

/**
 * Sérialise en JSON ce que le pilote de base renvoie.
 *
 * `BigInt` devient un nombre, `Decimal` et autres objets porteurs de
 * `toJSON` sont laissés à leur propre sérialisation, les dates passent en ISO.
 */
function replacer(_key: string, value: unknown): unknown {
  if (typeof value === "bigint") return Number(value)
  return value
}

export function jsonResponse(data: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(data, replacer), {
    ...init,
    headers: {
      "content-type": "application/json; charset=utf-8",
      // Le service gère sa propre fraîcheur en base : un cache HTTP
      // intermédiaire ferait mentir `meta.ageSeconds`.
      "cache-control": "no-store",
      ...init.headers,
    },
  })
}

/** Réponse d'erreur, code de domaine conservé. */
export function errorResponse(error: unknown): Response {
  if (isMarketDataError(error)) {
    const status = STATUS_BY_CODE[error.code] ?? 500
    return jsonResponse(
      {
        error: {
          code: error.code,
          message: error.message,
          endpoint: error.endpoint,
          retryable: error.retryable,
          details: error.details,
        },
      },
      {
        status,
        headers: status === 429 ? { "retry-after": "60" } : {},
      }
    )
  }

  console.error("[api/market-data] erreur inattendue :", error)
  return jsonResponse(
    {
      error: {
        code: "internal_error",
        message: error instanceof Error ? error.message : "Erreur interne",
        retryable: true,
      },
    },
    { status: 500 }
  )
}

/**
 * Enveloppe une lecture de route.
 *
 * `connection()` est appelée **hors** du `try` : pendant le prérendu, Next
 * rejette volontairement cette promesse pour signaler que la route dépend de
 * la requête, et attend que le rejet remonte. L'attraper le ferait passer
 * pour une erreur applicative — et polluerait la sortie de `next build`.
 *
 * `unstable_rethrow` joue le même rôle pour les erreurs de contrôle que Next
 * lève depuis l'intérieur du handler (redirections, `notFound`, bascule en
 * rendu dynamique) : elles doivent traverser, pas devenir du JSON.
 */
export async function handle<T>(work: () => Promise<T>, init: ResponseInit = {}): Promise<Response> {
  await connection()

  try {
    return jsonResponse(await work(), init)
  } catch (error) {
    unstable_rethrow(error)
    return errorResponse(error)
  }
}

/**
 * Politique de lecture déduite des paramètres de requête.
 *
 * `?refresh=1` force un appel au fournisseur, `?cacheOnly=1` l'interdit.
 * `?priority=agent` marque la demande comme venant de l'agent, ce qui la fait
 * passer devant la synchronisation de fond.
 */
export function readOptionsFrom(searchParams: URLSearchParams): ReadOptions {
  const policy: FetchPolicy =
    searchParams.get("refresh") === "1" || searchParams.get("policy") === "force-refresh"
      ? "force-refresh"
      : searchParams.get("cacheOnly") === "1" || searchParams.get("policy") === "cache-only"
        ? "cache-only"
        : "cache-first"

  const requested = searchParams.get("priority")
  const priority: RequestPriority =
    requested === "agent" ? "agent" : requested === "sync" ? "sync" : "interactive"

  return { policy, priority }
}

/** Entier borné lu dans les paramètres de requête. */
export function intParam(
  searchParams: URLSearchParams,
  name: string,
  fallback: number,
  bounds: { min: number; max: number }
): number {
  const raw = searchParams.get(name)
  if (raw === null) return fallback
  const parsed = Number.parseInt(raw, 10)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(Math.max(parsed, bounds.min), bounds.max)
}

/** Date `YYYY-MM-DD` lue dans les paramètres, ou `undefined`. */
export function dateParam(searchParams: URLSearchParams, name: string): string | undefined {
  const raw = searchParams.get(name)
  if (raw === null) return undefined
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new MarketDataError("bad_request", `Le paramètre « ${name} » attend une date YYYY-MM-DD`)
  }
  return raw
}

/**
 * Contrôle d'accès des routes qui consomment du quota ou modifient l'état.
 *
 * Opt-in : sans `MARKET_DATA_API_TOKEN` dans l'environnement, aucune
 * vérification n'a lieu — l'application est personnelle et tourne derrière sa
 * propre machine. Dès que la variable est définie, le jeton devient
 * obligatoire sur ces routes.
 */
export function assertAuthorized(request: Request): void {
  const expected = process.env.MARKET_DATA_API_TOKEN?.trim()
  if (!expected) return

  const header = request.headers.get("authorization") ?? ""
  const provided = header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : ""

  if (provided !== expected) {
    throw new MarketDataError("unauthorized", "Jeton d'accès manquant ou invalide")
  }
}
