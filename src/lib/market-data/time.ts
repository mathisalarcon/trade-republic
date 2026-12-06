/**
 * Dates, séances et fuseaux.
 *
 * Le service manipule trois notions de temps qu'il ne faut jamais
 * confondre : l'instant où nous avons appelé le fournisseur (`fetchedAt`),
 * l'horodatage que le fournisseur attache à la donnée (`priceAt`, `quoteAt`)
 * et la séance boursière à laquelle un cours appartient (`tradingDate`).
 *
 * Un cours récupéré un samedi à 1 h du matin, heure de Paris, porte
 * l'horodatage de la clôture du vendredi à New York : sa séance est le
 * vendredi. Dater ce cours au samedi — ou au jour courant — fabriquerait une
 * séance qui n'a jamais existé.
 *
 * Aucune dépendance de fuseau n'est nécessaire : `Intl` fait le travail.
 */

import { MARKET_TIMEZONE } from "@/lib/market-data/config"

/** Format `YYYY-MM-DD`, celui attendu par les endpoints du fournisseur. */
export type IsoDate = string

const ISO_DATE_FORMATTERS = new Map<string, Intl.DateTimeFormat>()

function isoDateFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = ISO_DATE_FORMATTERS.get(timeZone)
  if (!formatter) {
    // `en-CA` produit nativement `YYYY-MM-DD`.
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
    ISO_DATE_FORMATTERS.set(timeZone, formatter)
  }
  return formatter
}

/** Date calendaire d'un instant, dans le fuseau demandé. */
export function dateInZone(instant: Date, timeZone: string = MARKET_TIMEZONE): IsoDate {
  return isoDateFormatter(timeZone).format(instant)
}

/**
 * Séance à laquelle appartient un cours, d'après son propre horodatage.
 *
 * C'est volontairement l'horodatage du cours qui décide, et non l'heure
 * courante : hors séance, les deux désignent des jours différents.
 */
export function tradingDateOf(priceAt: Date, timeZone: string = MARKET_TIMEZONE): IsoDate {
  return dateInZone(priceAt, timeZone)
}

/**
 * Convertit une date calendaire en `Date` à minuit UTC.
 *
 * Les colonnes `@db.Date` ne portent pas d'heure : normaliser à minuit UTC
 * évite qu'un décalage de fuseau fasse glisser la date d'un jour au
 * stockage comme à la relecture.
 */
export function isoDateToUtcDate(value: IsoDate): Date {
  return new Date(`${value}T00:00:00.000Z`)
}

/** Date calendaire UTC d'un instant, pour les colonnes `@db.Date`. */
export function toUtcDateOnly(instant: Date): Date {
  return isoDateToUtcDate(instant.toISOString().slice(0, 10))
}

/**
 * Horodatage Unix (secondes) du fournisseur vers `Date`.
 *
 * Finnhub renvoie `t: 0` pour un symbole qu'il ne connaît pas : ce n'est pas
 * le 1er janvier 1970, c'est une absence de donnée.
 */
export function fromUnixSeconds(seconds: number | null | undefined): Date | null {
  if (seconds === null || seconds === undefined) return null
  if (!Number.isFinite(seconds) || seconds <= 0) return null
  return new Date(seconds * 1000)
}

/** Horodatage Unix en secondes, pour les paramètres du fournisseur. */
export function toUnixSeconds(instant: Date): number {
  return Math.floor(instant.getTime() / 1000)
}

export function addDays(instant: Date, days: number): Date {
  return new Date(instant.getTime() + days * 86_400_000)
}

export function addSeconds(instant: Date, seconds: number): Date {
  return new Date(instant.getTime() + seconds * 1000)
}

/** Nombre de secondes écoulées entre deux instants, arrondi à l'entier. */
export function secondsBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 1000)
}

/** Début de la minute courante — clé des fenêtres de quota. */
export function startOfMinute(instant: Date): Date {
  const copy = new Date(instant.getTime())
  copy.setUTCSeconds(0, 0)
  return copy
}

/** Date calendaire d'aujourd'hui, dans le fuseau de la place. */
export function todayInMarketZone(now: Date = new Date()): IsoDate {
  return dateInZone(now, MARKET_TIMEZONE)
}

/**
 * `true` si la date est un samedi ou un dimanche dans le fuseau de la place.
 *
 * Le week-end se déduit du calendrier ; les jours fériés, eux, viennent du
 * fournisseur (`market_holidays`) : les inventer serait aussi faux que de
 * fabriquer un cours.
 */
export function isWeekend(date: IsoDate): boolean {
  const day = isoDateToUtcDate(date).getUTCDay()
  return day === 0 || day === 6
}

/**
 * Date et heure murale dans le fuseau de la place.
 *
 * Nécessaire pour décider si la séance est terminée : « après 16 h à New
 * York » ne se déduit pas d'un horodatage UTC sans connaître l'heure d'été en
 * vigueur ce jour-là, que `Intl` applique correctement.
 */
export function marketWallClock(now: Date = new Date()): {
  date: IsoDate
  hour: number
  minute: number
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: MARKET_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now)

  const lookup = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? "0"

  return {
    date: `${lookup("year")}-${lookup("month")}-${lookup("day")}`,
    // `hour12: false` peut rendre « 24 » pour minuit selon l'implémentation.
    hour: Number(lookup("hour")) % 24,
    minute: Number(lookup("minute")),
  }
}

/** Attente coopérative, interruptible par un signal d'annulation. */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve) => {
    const timer = setTimeout(finish, ms)
    function finish() {
      clearTimeout(timer)
      signal?.removeEventListener("abort", finish)
      resolve()
    }
    signal?.addEventListener("abort", finish, { once: true })
  })
}
