import type { TrendDirection } from "@/types/finance"

/**
 * Formatage centralisé — devises, pourcentages, quantités, dates.
 *
 * Deux règles :
 * 1. Les composants n’appellent jamais `Intl` directement.
 * 2. Tout est déterministe. Les dates sont rendues en UTC et les durées
 *    relatives prennent un instant de référence explicite : aucun
 *    `Date.now()` au rendu, donc aucun écart serveur / client.
 */

const LOCALE = "en-US"
const BASE_CURRENCY = "USD"

const currency0 = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: BASE_CURRENCY,
  maximumFractionDigits: 0,
})

const currency2 = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: BASE_CURRENCY,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const number2 = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/**
 * Notation compacte, calculée à la main.
 *
 * `Intl` avec `notation: "compact"` ne donne pas exactement le même résultat
 * selon l’ICU du runtime (`$284K` côté Node, `$284.0K` côté navigateur) :
 * sur un composant client, l’écart suffit à casser l’hydratation. Cette
 * implémentation est déterministe.
 */
function compactParts(value: number): { scaled: number; suffix: string } {
  const abs = Math.abs(value)
  if (abs >= 1e12) return { scaled: value / 1e12, suffix: "T" }
  if (abs >= 1e9) return { scaled: value / 1e9, suffix: "B" }
  if (abs >= 1e6) return { scaled: value / 1e6, suffix: "M" }
  if (abs >= 1e3) return { scaled: value / 1e3, suffix: "K" }
  return { scaled: value, suffix: "" }
}

function toCompact(value: number): string {
  const { scaled, suffix } = compactParts(value)
  // Une décimale tant qu’on tient sur deux chiffres, zéro au-delà.
  const digits = suffix === "" ? 0 : Math.abs(scaled) < 100 ? 1 : 0
  return `${Math.abs(scaled).toFixed(digits)}${suffix}`
}

const integer = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 })

type CurrencyOptions = {
  /** Préfixe `+` sur les valeurs positives (P&L, variations). */
  signed?: boolean
  /** Notation compacte : `$288.3K`. Pour les axes de graphiques. */
  compact?: boolean
  /** Masque les décimales. */
  rounded?: boolean
}

/** `288292.2` → `$288,292.20`. */
export function formatCurrency(value: number, options: CurrencyOptions = {}): string {
  const { signed = false, compact = false, rounded = false } = options
  const formatted = compact
    ? `$${toCompact(value)}`
    : (rounded ? currency0 : currency2).format(Math.abs(value))
  return applySign(value, formatted, signed)
}

/** `0.0432` → `4.32%`. Les ratios sont décimaux, jamais en centièmes. */
export function formatPercent(
  value: number,
  options: { signed?: boolean; digits?: number } = {}
): string {
  const { signed = false, digits = 2 } = options
  const formatted = `${Math.abs(value * 100).toFixed(digits)}%`
  return applySign(value, formatted, signed)
}

/** Prix unitaire d’un actif. `187.45` → `187.45`. */
export function formatPrice(value: number): string {
  return number2.format(value)
}

/** Quantité détenue — entière si elle l’est, sinon 4 décimales. */
export function formatQuantity(value: number): string {
  return Number.isInteger(value)
    ? integer.format(value)
    : new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(value)
}

/** `1284` → `1,284`. */
export function formatInteger(value: number): string {
  return integer.format(value)
}

/** `4120000` → `4.1M`. Jetons, appels, volumes. */
export function formatCompact(value: number): string {
  return applySign(value, toCompact(value), false)
}

/** Valeur d’un indice : `6842.17` → `6,842.17`. */
export function formatIndexValue(value: number): string {
  return number2.format(value)
}

function applySign(value: number, formatted: string, signed: boolean): string {
  if (value < 0) return `−${formatted}`
  if (signed && value > 0) return `+${formatted}`
  return formatted
}

/** Sens d’une variation, avec une tolérance pour le zéro flottant. */
export function directionOf(value: number, epsilon = 1e-9): TrendDirection {
  if (value > epsilon) return "up"
  if (value < -epsilon) return "down"
  return "flat"
}

/* --------------------------------------------------------------------------
   Dates — toujours en UTC pour rester identiques au rendu serveur.
   -------------------------------------------------------------------------- */

const timeUtc = new Intl.DateTimeFormat(LOCALE, {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "UTC",
})

const dateTimeUtc = new Intl.DateTimeFormat(LOCALE, {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "UTC",
})

const dateUtc = new Intl.DateTimeFormat(LOCALE, {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
})

const monthUtc = new Intl.DateTimeFormat(LOCALE, { month: "short", timeZone: "UTC" })

const dayMonthUtc = new Intl.DateTimeFormat(LOCALE, { day: "2-digit", month: "short", timeZone: "UTC" })

/** `16:45` (UTC). */
export function formatTime(iso: string): string {
  return timeUtc.format(new Date(iso))
}

/** `04 Dec, 16:45` (UTC). */
export function formatDateTime(iso: string): string {
  return dateTimeUtc.format(new Date(iso))
}

/** `04 Dec 2026` (UTC). */
export function formatDate(iso: string): string {
  return dateUtc.format(new Date(iso))
}

/** Étiquette d’axe : `04 Dec` ou `Dec` selon la densité. */
export function formatAxisDate(iso: string, granularity: "day" | "month" = "day"): string {
  const date = new Date(iso)
  return granularity === "month" ? monthUtc.format(date) : dayMonthUtc.format(date)
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/**
 * Durée relative à un instant de référence explicite.
 * `formatRelativeTime("…T17:20:00Z", "…T17:32:00Z")` → `12m ago`.
 */
export function formatRelativeTime(iso: string, referenceIso: string): string {
  const delta = new Date(referenceIso).getTime() - new Date(iso).getTime()
  const past = delta >= 0
  const abs = Math.abs(delta)

  let label: string
  if (abs < MINUTE) label = "just now"
  else if (abs < HOUR) label = `${Math.floor(abs / MINUTE)}m`
  else if (abs < DAY) label = `${Math.floor(abs / HOUR)}h`
  else label = `${Math.floor(abs / DAY)}d`

  if (label === "just now") return label
  return past ? `${label} ago` : `in ${label}`
}

/** `2385720000` → `27d 14h`. Durée de fonctionnement de l’agent. */
export function formatDuration(ms: number): string {
  const days = Math.floor(ms / DAY)
  const hours = Math.floor((ms % DAY) / HOUR)
  const minutes = Math.floor((ms % HOUR) / MINUTE)
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

/** Temps de réponse d’un outil : `842` → `842 ms`, `1240` → `1.24 s`. */
export function formatLatency(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms)} ms`
}
