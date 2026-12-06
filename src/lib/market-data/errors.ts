/**
 * Erreurs du service `market-data`.
 *
 * Toute défaillance est ramenée à un code stable, journalisé dans
 * `api_calls.error_code` et agrégé par le monitoring. Deux d'entre eux ne
 * sont pas des pannes et ne doivent jamais déclencher de nouvelle tentative :
 * `premium` (l'offre gratuite n'y donne pas accès) et `unsupported` (le
 * fournisseur ne publie pas cette donnée). Les relancer gaspillerait du
 * quota pour un résultat connu d'avance.
 */

export type MarketDataErrorCode =
  /** 403 du fournisseur : endpoint réservé aux offres payantes. */
  | "premium"
  /** Le fournisseur ne propose pas cette capacité. */
  | "unsupported"
  /** 429 du fournisseur : limite de débit atteinte. */
  | "rate_limited"
  /** Notre propre gouverneur a refusé l'appel pour préserver le quota. */
  | "quota_exhausted"
  /** Symbole inconnu. */
  | "not_found"
  /** Réponse reçue mais non conforme au schéma attendu. */
  | "invalid_response"
  /** Erreur réseau, DNS, TLS ou coupure. */
  | "network"
  /** Dépassement du délai d'attente. */
  | "timeout"
  /** 5xx ou erreur non classée du fournisseur. */
  | "provider_error"
  /** Clé d'API absente ou invalide. */
  | "unauthorized"
  /** Mauvais usage de la façade (paramètre invalide). */
  | "bad_request"

export class MarketDataError extends Error {
  readonly code: MarketDataErrorCode
  readonly endpoint: string | null
  readonly httpStatus: number | null
  /** `true` si une nouvelle tentative ultérieure a une chance d'aboutir. */
  readonly retryable: boolean
  readonly details: Record<string, unknown>

  constructor(
    code: MarketDataErrorCode,
    message: string,
    options: {
      endpoint?: string | null
      httpStatus?: number | null
      cause?: unknown
      details?: Record<string, unknown>
    } = {}
  ) {
    super(message, { cause: options.cause })
    this.name = "MarketDataError"
    this.code = code
    this.endpoint = options.endpoint ?? null
    this.httpStatus = options.httpStatus ?? null
    this.retryable = RETRYABLE_CODES.has(code)
    this.details = options.details ?? {}
  }
}

const RETRYABLE_CODES = new Set<MarketDataErrorCode>([
  "rate_limited",
  "quota_exhausted",
  "network",
  "timeout",
  "provider_error",
])

/** Codes qu'il ne faut jamais réessayer : le résultat est acquis. */
export const TERMINAL_CODES: ReadonlySet<MarketDataErrorCode> = new Set([
  "premium",
  "unsupported",
  "not_found",
  "unauthorized",
  "bad_request",
])

export function isMarketDataError(error: unknown): error is MarketDataError {
  return error instanceof MarketDataError
}

/** Normalise n'importe quelle exception en `MarketDataError`. */
export function toMarketDataError(error: unknown, endpoint: string | null = null): MarketDataError {
  if (isMarketDataError(error)) return error

  if (error instanceof DOMException && error.name === "AbortError") {
    return new MarketDataError("timeout", "Délai d'attente dépassé", { endpoint, cause: error })
  }
  if (error instanceof TypeError) {
    // `fetch` signale les pannes réseau par un `TypeError`.
    return new MarketDataError("network", error.message, { endpoint, cause: error })
  }
  const message = error instanceof Error ? error.message : String(error)
  return new MarketDataError("provider_error", message, { endpoint, cause: error })
}
