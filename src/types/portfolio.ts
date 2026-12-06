import type {
  AssetClass,
  Change,
  OrderSide,
  OrderStatus,
  Region,
  RiskLevel,
  Sector,
  SeriesPoint,
} from "@/types/finance"

/**
 * Portefeuille — entrées brutes et agrégats dérivés.
 *
 * Seules les `*Input` sont des données « sources » : tout le reste est
 * calculé par `lib/finance.ts`, ce qui garantit la cohérence des chiffres
 * affichés dans le dashboard.
 */

/** Position telle que la renverrait le broker : aucune valeur dérivée. */
export type PositionInput = {
  symbol: string
  name: string
  assetClass: AssetClass
  sector: Sector
  region: Region
  quantity: number
  /** Prix de revient unitaire moyen. */
  averageEntryPrice: number
  currentPrice: number
  /** Clôture de la veille — base du P&L du jour. */
  previousClose: number
  /** Couleur de la pastille de l’actif (token ou hex de la charte). */
  accentColor: string
  /** Historique court pour la sparkline (30 derniers points). */
  history: number[]
}

/** Position enrichie des valeurs dérivées. */
export type Position = PositionInput & {
  marketValue: number
  costBasis: number
  unrealizedPnl: number
  /** Rendement depuis l’entrée. `0.0432` = +4,32 %. */
  totalReturn: number
  dailyPnl: number
  dailyChange: number
  /** Poids dans la valeur totale du portefeuille. */
  weight: number
}

export type PortfolioSummary = {
  currency: "USD"
  totalValue: number
  availableCash: number
  investedCapital: number
  /** Somme des dépôts nets depuis l’ouverture du compte. */
  netDeposits: number
  costBasis: number
  dailyPnl: Change
  totalPnl: Change
  unrealizedPnl: number
  realizedPnl: number
  /** Performance depuis l’ouverture, nette des dépôts. */
  portfolioReturn: number
}

export type AllocationSlice = {
  key: string
  label: string
  value: number
  /** Part de la valeur totale. `0.1234` = 12,34 %. */
  weight: number
  color: string
}

export type AllocationBreakdown = {
  id: "asset" | "sector" | "region" | "assetClass"
  label: string
  slices: AllocationSlice[]
}

export type PerformanceSeries = {
  /** Valeur du portefeuille, un point par séance. */
  portfolio: SeriesPoint[]
  /** Séance en cours, pas de cinq minutes — alimente la période « 1D ». */
  intraday: SeriesPoint[]
  /** Benchmark rebasé sur la valeur de départ du portefeuille. */
  benchmark: SeriesPoint[]
  /** Mouvements de trésorerie à marquer sur le graphique. */
  cashFlows: CashFlow[]
}

export type CashFlow = {
  t: string
  type: "deposit" | "withdrawal"
  amount: number
}

export type RiskOverview = {
  /** Part investie de la valeur totale. */
  exposure: number
  cashRatio: number
  largestPosition: { symbol: string; weight: number }
  /** Perte maximale depuis un plus haut, sur la série complète. Négatif. */
  maxDrawdown: number
  /** Poids cumulé des trois premières positions. */
  concentration: number
  dailyLossLimit: {
    /** Seuil quotidien, en part de la valeur totale. Positif. */
    limit: number
    /** Consommation du seuil aujourd’hui, de 0 à 1. */
    used: number
  }
  level: RiskLevel
}

export type Order = {
  id: string
  symbol: string
  side: OrderSide
  quantity: number
  price: number
  status: OrderStatus
  submittedAt: string
}
