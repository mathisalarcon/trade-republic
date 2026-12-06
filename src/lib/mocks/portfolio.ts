import type { PerformanceSeries, Order, PositionInput } from "@/types/portfolio"
import { buildAllocations, buildRiskOverview, derivePortfolio } from "@/lib/finance"
import {
  buildIntradaySeries,
  buildSparkline,
  buildValueSeries,
  normalizedShape,
  tradingDays,
} from "@/lib/mocks/series"
import { DEMO_AS_OF } from "@/lib/mocks/constants"

/**
 * Portefeuille de démonstration — paper trading.
 *
 * Seules les positions brutes, la trésorerie et les apports sont saisis ici.
 * Valorisation, P&L, allocation et risque en découlent par le calcul
 * (`lib/finance.ts`) : les chiffres du dashboard ne peuvent pas diverger.
 */

/** Ouverture du compte de démonstration. */
const ACCOUNT_OPENED_AT = "2026-01-05T00:00:00.000Z"

/** Trésorerie non investie. */
const AVAILABLE_CASH = 31_284.65

/** Apports nets depuis l’ouverture. */
export const DEMO_CASH_FLOWS: PerformanceSeries["cashFlows"] = [
  { t: ACCOUNT_OPENED_AT, type: "deposit", amount: 225_000 },
  { t: "2026-06-15T00:00:00.000Z", type: "deposit", amount: 25_000 },
]

const NET_DEPOSITS = DEMO_CASH_FLOWS.reduce(
  (total, flow) => total + (flow.type === "deposit" ? flow.amount : -flow.amount),
  0
)

/** Seuil de perte journalière du compte, en part de la valeur totale. */
const DAILY_LOSS_LIMIT = 0.02

const POSITION_INPUTS: PositionInput[] = [
  {
    symbol: "MSFT",
    name: "Microsoft",
    assetClass: "equity",
    sector: "Technology",
    region: "North America",
    quantity: 95,
    averageEntryPrice: 412.6,
    currentPrice: 468.2,
    previousClose: 471.55,
    accentColor: "var(--color-cyan-400)",
    history: buildSparkline({ seed: 101, first: 452.8, last: 468.2 }),
  },
  {
    symbol: "GLD",
    name: "SPDR Gold Shares",
    assetClass: "etf",
    sector: "Commodities",
    region: "North America",
    quantity: 150,
    averageEntryPrice: 238.1,
    currentPrice: 261.4,
    previousClose: 259.85,
    accentColor: "var(--color-amber-400)",
    history: buildSparkline({ seed: 102, first: 249.3, last: 261.4 }),
  },
  {
    symbol: "ASML",
    name: "ASML Holding",
    assetClass: "equity",
    sector: "Technology",
    region: "Europe",
    quantity: 42,
    averageEntryPrice: 705.4,
    currentPrice: 812.9,
    previousClose: 802.15,
    accentColor: "var(--color-violet-400)",
    history: buildSparkline({ seed: 103, first: 764.5, last: 812.9 }),
  },
  {
    symbol: "NVDA",
    name: "NVIDIA",
    assetClass: "equity",
    sector: "Technology",
    region: "North America",
    quantity: 180,
    averageEntryPrice: 142.3,
    currentPrice: 187.45,
    previousClose: 184.1,
    accentColor: "var(--color-green-400)",
    history: buildSparkline({ seed: 104, first: 168.2, last: 187.45 }),
  },
  {
    symbol: "LVMH",
    name: "LVMH Moët Hennessy",
    assetClass: "equity",
    sector: "Consumer Discretionary",
    region: "Europe",
    quantity: 55,
    averageEntryPrice: 648.2,
    currentPrice: 601.75,
    previousClose: 607.4,
    accentColor: "var(--color-violet-300)",
    history: buildSparkline({ seed: 105, first: 638.9, last: 601.75 }),
  },
  {
    symbol: "JPM",
    name: "JPMorgan Chase",
    assetClass: "equity",
    sector: "Financials",
    region: "North America",
    quantity: 120,
    averageEntryPrice: 221.7,
    currentPrice: 254.8,
    previousClose: 252.1,
    accentColor: "var(--color-cyan-600)",
    history: buildSparkline({ seed: 106, first: 240.4, last: 254.8 }),
  },
  {
    symbol: "TTE",
    name: "TotalEnergies",
    assetClass: "equity",
    sector: "Energy",
    region: "Europe",
    quantity: 310,
    averageEntryPrice: 62.45,
    currentPrice: 68.3,
    previousClose: 67.95,
    accentColor: "var(--color-green-600)",
    history: buildSparkline({ seed: 107, first: 64.8, last: 68.3 }),
  },
  {
    symbol: "UNH",
    name: "UnitedHealth Group",
    assetClass: "equity",
    sector: "Healthcare",
    region: "North America",
    quantity: 70,
    averageEntryPrice: 318.9,
    currentPrice: 294.15,
    previousClose: 291.8,
    accentColor: "var(--color-red-400)",
    history: buildSparkline({ seed: 108, first: 305.6, last: 294.15 }),
  },
]

const { positions, summary } = derivePortfolio(POSITION_INPUTS, {
  availableCash: AVAILABLE_CASH,
  netDeposits: NET_DEPOSITS,
})

export const DEMO_POSITIONS = positions
export const DEMO_PORTFOLIO = summary
export const DEMO_ALLOCATIONS = buildAllocations(positions, AVAILABLE_CASH)

/* --------------------------------------------------------------------------
   Courbe de performance
   La forme est aléatoire mais déterministe ; les bornes, elles, sont exactes :
   la série se termine sur la valeur réelle du portefeuille.
   -------------------------------------------------------------------------- */
const SESSIONS = tradingDays(ACCOUNT_OPENED_AT, DEMO_AS_OF)

/** Indice de référence : S&P 500, performance annuelle de démonstration. */
const BENCHMARK_RETURN = 0.1124

/** Ouverture de la séance américaine du jour de référence. */
const SESSION_OPEN = "2026-12-04T14:30:00.000Z"

export const DEMO_PERFORMANCE: PerformanceSeries = {
  intraday: buildIntradaySeries({
    seed: 77,
    startIso: SESSION_OPEN,
    endIso: DEMO_AS_OF,
    stepMinutes: 5,
    // La séance part de la clôture de la veille et finit sur la valeur du jour.
    first: summary.totalValue - summary.dailyPnl.absolute,
    last: summary.totalValue,
  }),
  portfolio: buildValueSeries({
    days: SESSIONS,
    deposits: DEMO_CASH_FLOWS.map((flow) => ({ at: flow.t, amount: flow.amount })),
    totalPnl: summary.totalPnl.absolute,
    shape: normalizedShape(SESSIONS.length, { seed: 42, volatility: 0.6, drift: 0.04 }),
  }),
  benchmark: buildValueSeries({
    days: SESSIONS,
    deposits: DEMO_CASH_FLOWS.map((flow) => ({ at: flow.t, amount: flow.amount })),
    totalPnl: NET_DEPOSITS * BENCHMARK_RETURN,
    shape: normalizedShape(SESSIONS.length, { seed: 500, volatility: 0.45, drift: 0.06 }),
  }),
  cashFlows: DEMO_CASH_FLOWS,
}

export const DEMO_RISK = buildRiskOverview(
  positions,
  summary,
  DEMO_PERFORMANCE.portfolio,
  DAILY_LOSS_LIMIT
)

/** Derniers ordres transmis au broker interne. */
export const DEMO_ORDERS: Order[] = [
  { id: "ORD-2941", symbol: "NVDA", side: "buy", quantity: 25, price: 186.9, status: "filled", submittedAt: "2026-12-04T15:12:00.000Z" },
  { id: "ORD-2940", symbol: "LVMH", side: "sell", quantity: 15, price: 603.2, status: "pending", submittedAt: "2026-12-04T14:48:00.000Z" },
  { id: "ORD-2939", symbol: "TTE", side: "buy", quantity: 60, price: 68.05, status: "filled", submittedAt: "2026-12-04T10:21:00.000Z" },
  { id: "ORD-2938", symbol: "UNH", side: "sell", quantity: 20, price: 293.4, status: "cancelled", submittedAt: "2026-12-03T19:02:00.000Z" },
]
