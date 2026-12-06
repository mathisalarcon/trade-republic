/**
 * Types financiers transverses.
 *
 * Convention : les montants sont des nombres dans la devise de base du
 * compte (pas de centimes entiers), les ratios des nombres décimaux
 * (`0.0432` = 4,32 %). Le formatage est centralisé dans `lib/formatters`.
 */

export type Currency = "USD" | "EUR"

/** Sens d’une variation. `flat` couvre l’exact zéro. */
export type TrendDirection = "up" | "down" | "flat"

/** Périodes proposées par les sélecteurs de graphique. */
export type Timeframe = "1D" | "1W" | "1M" | "3M" | "6M" | "YTD" | "1Y" | "ALL"

/** Variation d’une valeur, en absolu et en relatif. */
export type Change = {
  /** Variation absolue, devise de base. */
  absolute: number
  /** Variation relative. `0.0432` = +4,32 %. */
  relative: number
  direction: TrendDirection
}

/** Point d’une série temporelle. `t` est un ISO 8601 (UTC). */
export type SeriesPoint = {
  t: string
  value: number
}

export type AssetClass = "equity" | "etf" | "commodity" | "cash"

export type Sector =
  | "Technology"
  | "Financials"
  | "Healthcare"
  | "Energy"
  | "Consumer Discretionary"
  | "Commodities"
  | "Cash"

export type Region = "North America" | "Europe" | "Cash"

/** Niveau de risque déclaré. Échelle ordonnée. */
export type RiskLevel = "low" | "moderate" | "elevated" | "high"

export type OrderSide = "buy" | "sell"

export type OrderStatus = "filled" | "partial" | "pending" | "cancelled" | "rejected"
