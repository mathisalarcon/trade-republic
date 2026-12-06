import type { Change, SeriesPoint } from "@/types/finance"
import type {
  AllocationBreakdown,
  AllocationSlice,
  PerformanceSeries,
  Position,
  PositionInput,
  PortfolioSummary,
  RiskOverview,
} from "@/types/portfolio"
import { directionOf } from "@/lib/formatters"

/**
 * Calculs de portefeuille.
 *
 * Toutes les valeurs affichées par le dashboard sont dérivées ici à partir
 * des seules données sources (positions brutes + trésorerie). C’est ce qui
 * garantit que valorisation, P&L, allocation et risque restent cohérents
 * entre eux — et le resteront le jour où les sources viendront d’une API.
 */

/** Variation absolue + relative, par rapport à une base. */
export function toChange(absolute: number, base: number): Change {
  const relative = base === 0 ? 0 : absolute / base
  return { absolute, relative, direction: directionOf(absolute) }
}

/** Enrichit les positions brutes et calcule l’agrégat du portefeuille. */
export function derivePortfolio(
  inputs: readonly PositionInput[],
  options: { availableCash: number; netDeposits: number }
): { positions: Position[]; summary: PortfolioSummary } {
  const { availableCash, netDeposits } = options

  const investedCapital = sum(inputs.map((p) => p.quantity * p.currentPrice))
  const totalValue = investedCapital + availableCash

  const positions: Position[] = inputs.map((input) => {
    const marketValue = input.quantity * input.currentPrice
    const costBasis = input.quantity * input.averageEntryPrice
    const unrealizedPnl = marketValue - costBasis
    const dailyChange = input.currentPrice - input.previousClose

    return {
      ...input,
      marketValue,
      costBasis,
      unrealizedPnl,
      totalReturn: costBasis === 0 ? 0 : unrealizedPnl / costBasis,
      dailyPnl: input.quantity * dailyChange,
      dailyChange: input.previousClose === 0 ? 0 : dailyChange / input.previousClose,
      weight: totalValue === 0 ? 0 : marketValue / totalValue,
    }
  })

  const costBasis = sum(positions.map((p) => p.costBasis))
  const unrealizedPnl = sum(positions.map((p) => p.unrealizedPnl))
  const dailyPnlAbsolute = sum(positions.map((p) => p.dailyPnl))
  const totalPnlAbsolute = totalValue - netDeposits

  return {
    positions,
    summary: {
      currency: "USD",
      totalValue,
      availableCash,
      investedCapital,
      netDeposits,
      costBasis,
      // La base du jour est la valeur de clôture de la veille.
      dailyPnl: toChange(dailyPnlAbsolute, totalValue - dailyPnlAbsolute),
      totalPnl: toChange(totalPnlAbsolute, netDeposits),
      unrealizedPnl,
      // Ce que les positions ouvertes n’expliquent pas vient des trades clos.
      realizedPnl: totalPnlAbsolute - unrealizedPnl,
      portfolioReturn: netDeposits === 0 ? 0 : totalPnlAbsolute / netDeposits,
    },
  }
}

/** Couleurs de répartition — séries de graphiques de la charte. */
const ALLOCATION_COLORS = [
  "var(--color-violet-500)",
  "var(--color-cyan-400)",
  "var(--color-green-400)",
  "var(--color-amber-400)",
  "var(--color-violet-300)",
  "var(--color-cyan-600)",
  "var(--color-green-600)",
  "var(--color-red-400)",
] as const

const CASH_COLOR = "var(--color-neutral-600)"

/**
 * Quatre lectures d’une même allocation. La trésorerie apparaît dans chacune :
 * les parts d’une répartition somment toujours à la valeur totale.
 */
export function buildAllocations(
  positions: readonly Position[],
  availableCash: number
): AllocationBreakdown[] {
  const totalValue = sum(positions.map((p) => p.marketValue)) + availableCash

  const byKey = (pick: (position: Position) => string): AllocationSlice[] => {
    const totals = new Map<string, number>()
    for (const position of positions) {
      const key = pick(position)
      totals.set(key, (totals.get(key) ?? 0) + position.marketValue)
    }
    return [...totals.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([label, value], index) => ({
        key: label,
        label,
        value,
        weight: totalValue === 0 ? 0 : value / totalValue,
        color: ALLOCATION_COLORS[index % ALLOCATION_COLORS.length],
      }))
  }

  const cashSlice: AllocationSlice = {
    key: "cash",
    label: "Cash",
    value: availableCash,
    weight: totalValue === 0 ? 0 : availableCash / totalValue,
    color: CASH_COLOR,
  }

  const assetSlices: AllocationSlice[] = positions
    .slice()
    .sort((a, b) => b.marketValue - a.marketValue)
    .map((position, index) => ({
      key: position.symbol,
      label: position.symbol,
      value: position.marketValue,
      weight: position.weight,
      color: ALLOCATION_COLORS[index % ALLOCATION_COLORS.length],
    }))

  const assetClassLabels: Record<string, string> = {
    equity: "Equities",
    etf: "ETF",
    commodity: "Commodities",
    cash: "Cash",
  }

  return [
    { id: "asset", label: "Asset", slices: [...assetSlices, cashSlice] },
    { id: "sector", label: "Sector", slices: [...byKey((p) => p.sector), cashSlice] },
    { id: "region", label: "Region", slices: [...byKey((p) => p.region), cashSlice] },
    {
      id: "assetClass",
      label: "Class",
      slices: [...byKey((p) => assetClassLabels[p.assetClass] ?? p.assetClass), cashSlice],
    },
  ]
}

/** Perte maximale depuis un plus haut, sur toute la série. Valeur négative. */
export function computeMaxDrawdown(series: readonly SeriesPoint[]): number {
  let peak = Number.NEGATIVE_INFINITY
  let worst = 0
  for (const { value } of series) {
    peak = Math.max(peak, value)
    if (peak > 0) worst = Math.min(worst, value / peak - 1)
  }
  return worst
}

/**
 * Synthèse de risque. Le niveau est déduit de l’exposition et de la
 * concentration — jamais saisi à la main, pour rester cohérent avec les
 * positions réellement détenues.
 */
export function buildRiskOverview(
  positions: readonly Position[],
  summary: PortfolioSummary,
  series: readonly SeriesPoint[],
  dailyLossLimitRatio: number
): RiskOverview {
  const sorted = positions.slice().sort((a, b) => b.weight - a.weight)
  const largest = sorted[0]
  const concentration = sum(sorted.slice(0, 3).map((p) => p.weight))
  const exposure = summary.totalValue === 0 ? 0 : summary.investedCapital / summary.totalValue
  const cashRatio = summary.totalValue === 0 ? 0 : summary.availableCash / summary.totalValue

  // Le seuil ne se consomme que sur une perte : une journée verte le laisse intact.
  const dailyLossRatio = Math.max(0, -summary.dailyPnl.relative)
  const used = dailyLossLimitRatio === 0 ? 0 : Math.min(1, dailyLossRatio / dailyLossLimitRatio)

  // Un seul dépassement suffit à sortir de « low » : l’échelle doit réagir
  // avant que les trois signaux ne virent au rouge ensemble.
  const score = (exposure > 0.85 ? 1 : 0) + (concentration > 0.45 ? 1 : 0) + (used > 0.5 ? 1 : 0)
  const level = (["low", "moderate", "elevated", "high"] as const)[score]

  return {
    exposure,
    cashRatio,
    largestPosition: { symbol: largest?.symbol ?? "—", weight: largest?.weight ?? 0 },
    maxDrawdown: computeMaxDrawdown(series),
    concentration,
    dailyLossLimit: { limit: dailyLossLimitRatio, used },
    level,
  }
}

/**
 * Séries courtes des indicateurs de l’overview.
 *
 * Chaque courbe est dérivée de la même source que les chiffres affichés —
 * la valorisation et les apports datés — et se termine donc exactement sur
 * la valeur de la carte qui la porte. Aucune donnée décorative.
 */
export type OverviewTrends = {
  /** Valorisation, une valeur par séance. */
  totalValue: number[]
  /** P&L du jour, pas de cinq minutes, base = clôture de la veille. */
  dailyPnl: number[]
  /** P&L total, net des apports cumulés à chaque date. */
  totalPnl: number[]
  /** Performance depuis l’ouverture, en ratio décimal. */
  portfolioReturn: number[]
}

export function buildOverviewTrends(
  performance: PerformanceSeries,
  summary: PortfolioSummary,
  options: { sessions?: number } = {}
): OverviewTrends {
  const { sessions = 90 } = options
  const window = performance.portfolio.slice(-sessions)

  // Apports cumulés à la date de chaque point : c’est la base qui transforme
  // une valorisation en performance. Un retrait la diminue.
  const deposited = window.map((point) => {
    const at = new Date(point.t).getTime()
    return sum(
      performance.cashFlows
        .filter((flow) => new Date(flow.t).getTime() <= at)
        .map((flow) => (flow.type === "deposit" ? flow.amount : -flow.amount))
    )
  })

  const totalPnl = window.map((point, index) => point.value - deposited[index])

  // La séance part de la clôture de la veille : le P&L du jour y démarre à zéro.
  const previousClose = summary.totalValue - summary.dailyPnl.absolute

  return {
    totalValue: window.map((point) => point.value),
    dailyPnl: performance.intraday.map((point) => point.value - previousClose),
    totalPnl,
    portfolioReturn: totalPnl.map((pnl, index) =>
      deposited[index] === 0 ? 0 : pnl / deposited[index]
    ),
  }
}

/** Dernier point d’une série, ou `0`. */
export function lastValue(series: readonly SeriesPoint[]): number {
  return series.at(-1)?.value ?? 0
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0)
}
