/**
 * Normalisation des unités du fournisseur.
 *
 * Finnhub mélange les conventions : les marges, rendements et croissances
 * sont des pourcentages (`46.52` pour 46,52 %), les capitalisations et
 * volumes sont en millions, et certains champs valent `0` là où la donnée est
 * absente. Le reste du projet, lui, suit une convention unique, posée dans
 * `src/types/finance.ts` : les ratios sont des décimales (`0.4652`).
 *
 * La conversion a lieu ici, une fois, à la frontière du fournisseur. Les
 * valeurs d'origine restent accessibles dans `fundamentals.rawMetrics` : la
 * normalisation n'efface rien, elle ajoute une lecture cohérente.
 */

/** Nombre fini, ou `null`. Filtre `NaN`, `Infinity`, `""` et `undefined`. */
export function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  const parsed = typeof value === "number" ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

/** Entier fini, ou `null`. */
export function toInt(value: unknown): number | null {
  const parsed = toNumber(value)
  return parsed === null ? null : Math.trunc(parsed)
}

/**
 * Pourcentage du fournisseur vers ratio décimal.
 *
 * `46.52` devient `0.4652`. C'est la conversion appliquée à toutes les
 * marges, rentabilités, croissances, rendements et variations de prix.
 */
export function percentToRatio(value: unknown): number | null {
  const parsed = toNumber(value)
  return parsed === null ? null : parsed / 100
}

/**
 * Chaîne non vide, ou `null`.
 *
 * Le fournisseur renvoie abondamment `""` — pour un ISIN manquant, un
 * symbole alternatif absent, un horaire de séance écourtée inexistant.
 */
export function toText(value: unknown, maxLength?: number): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (trimmed === "") return null
  return maxLength === undefined ? trimmed : trimmed.slice(0, maxLength)
}

/**
 * Date calendaire `YYYY-MM-DD` du fournisseur vers `Date` à minuit UTC.
 *
 * Tolère les horodatages complets (`2026-12-03 18:32:11`) utilisés par
 * certains endpoints de dépôts SEC.
 */
export function toDateOnly(value: unknown): Date | null {
  const text = toText(value)
  if (!text) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text)
  if (!match) return null
  const parsed = new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00.000Z`)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

/** Horodatage du fournisseur vers `Date`, en acceptant l'espace séparateur. */
export function toDateTime(value: unknown): Date | null {
  const text = toText(value)
  if (!text) return null
  const parsed = new Date(text.includes("T") ? text : text.replace(" ", "T") + "Z")
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

/** Entier 64 bits pour les colonnes `BigInt`, ou `null`. */
export function toBigInt(value: unknown): bigint | null {
  const parsed = toNumber(value)
  if (parsed === null) return null
  return BigInt(Math.trunc(parsed))
}

/**
 * Valeur en millions vers unités absolues.
 *
 * Utilisée à la lecture, pour exposer une capitalisation en dollars sans
 * jamais réécrire la donnée stockée, qui reste dans l'unité du fournisseur.
 */
export function millionsToUnits(value: number | null): number | null {
  return value === null ? null : value * 1_000_000
}

/** `Decimal` de Prisma (ou tout objet sérialisable) vers `number`. */
export function decimalToNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null
  if (typeof value === "number") return Number.isFinite(value) ? value : null
  if (typeof value === "string") return toNumber(value)
  if (typeof value === "object" && "toString" in value) return toNumber(String(value))
  return null
}

/**
 * Variation relative entre deux niveaux, en ratio décimal.
 *
 * Renvoie `null` quand la base est absente ou nulle — une variation sur une
 * base inconnue n'est pas une variation de zéro.
 */
export function changeRatio(current: number | null, base: number | null): number | null {
  if (current === null || base === null || base === 0) return null
  return (current - base) / base
}

/** Compte les valeurs non nulles d'un objet — mesure de complétude. */
export function countFilledFields(record: Record<string, unknown>): number {
  let count = 0
  for (const value of Object.values(record)) {
    if (value !== null && value !== undefined && value !== "") count += 1
  }
  return count
}
