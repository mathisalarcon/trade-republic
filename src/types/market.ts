import type { TrendDirection } from "@/types/finance"

/** État d’une place de marché. */
export type MarketSession = "open" | "closed" | "pre-market" | "after-hours"

export type MarketIndex = {
  id: string
  name: string
  /** Place de cotation, pour l’état de session. */
  exchange: string
  value: number
  /** Variation du jour, absolue puis relative (`0.0038` = +0,38 %). */
  change: number
  changePercent: number
  direction: TrendDirection
  session: MarketSession
  /** Série courte pour la sparkline intrajournalière. */
  history: number[]
  /** `true` pour les indices où une hausse n’est pas une bonne nouvelle (VIX). */
  invertedSentiment?: boolean
}

export type MarketOverview = {
  /** Horodatage de la photographie des marchés (ISO UTC). */
  asOf: string
  indices: MarketIndex[]
}
