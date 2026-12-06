import type { AgentActivityEvent, AgentDecision, AgentRuntime, AgentTool } from "@/types/agent"
import { DEMO_AS_OF } from "@/lib/mocks/constants"

/**
 * Agent IA de démonstration.
 *
 * L’agent n’est pas encore branché : ces valeurs décrivent l’interface de
 * supervision, pas une exécution réelle.
 */

const STARTED_AT = "2026-11-07T03:10:00.000Z"

/** Outils mis à disposition de l’agent. */
export const DEMO_TOOLS: AgentTool[] = [
  {
    id: "news",
    name: "Financial News",
    description: "Press wires and company filings",
    availability: "operational",
    lastUsedAt: "2026-12-04T17:26:00.000Z",
    callsCount: 214,
    latencyMs: 684,
    errorsCount: 0,
  },
  {
    id: "market-data",
    name: "Stock Market Data",
    description: "Quotes, candles and fundamentals",
    availability: "operational",
    lastUsedAt: "2026-12-04T17:31:00.000Z",
    callsCount: 412,
    latencyMs: 212,
    errorsCount: 2,
  },
  {
    id: "screener",
    name: "Stock Screener",
    description: "Multi-criteria equity screening",
    availability: "operational",
    lastUsedAt: "2026-12-04T16:58:00.000Z",
    callsCount: 96,
    latencyMs: 1_480,
    errorsCount: 0,
  },
  {
    id: "browser",
    name: "Web Browser",
    description: "Page retrieval and extraction",
    availability: "degraded",
    lastUsedAt: "2026-12-04T17:04:00.000Z",
    callsCount: 138,
    latencyMs: 3_240,
    errorsCount: 11,
  },
  {
    id: "x",
    name: "X / Twitter",
    description: "Ticker sentiment and volume",
    availability: "operational",
    lastUsedAt: "2026-12-04T17:12:00.000Z",
    callsCount: 121,
    latencyMs: 905,
    errorsCount: 1,
  },
  {
    id: "reddit",
    name: "Reddit",
    description: "Retail sentiment on finance subreddits",
    availability: "operational",
    lastUsedAt: "2026-12-04T16:47:00.000Z",
    callsCount: 87,
    latencyMs: 1_120,
    errorsCount: 0,
  },
  {
    id: "memory",
    name: "Agent Memory",
    description: "Theses, constraints and past decisions",
    availability: "operational",
    lastUsedAt: "2026-12-04T17:29:00.000Z",
    callsCount: 158,
    latencyMs: 96,
    errorsCount: 0,
  },
  {
    id: "broker",
    name: "Internal Broker",
    description: "Paper-trading order routing",
    availability: "operational",
    lastUsedAt: "2026-12-04T15:12:00.000Z",
    callsCount: 58,
    latencyMs: 340,
    errorsCount: 0,
  },
]

/** Le compteur d’appels d’outils ne peut pas diverger de la liste ci-dessus. */
const TOOL_CALLS = DEMO_TOOLS.reduce((total, tool) => total + tool.callsCount, 0)

const TOKENS_IN = 3_880_000
const TOKENS_OUT = 240_000
/** Tarif du modèle, en dollars par million de jetons. */
const PRICE_IN = 3
const PRICE_OUT = 15

export const DEMO_AGENT: AgentRuntime = {
  state: "analyzing",
  model: "claude-opus-5",
  currentTask: "Reassessing semiconductor exposure after ASML guidance revision",
  lastAnalysisAt: "2026-12-04T17:26:00.000Z",
  nextRunAt: "2026-12-04T18:00:00.000Z",
  startedAt: STARTED_AT,
  uptimeMs: new Date(DEMO_AS_OF).getTime() - new Date(STARTED_AT).getTime(),
  decisionsCount: 47,
  toolCallsCount: TOOL_CALLS,
  cost: (TOKENS_IN / 1_000_000) * PRICE_IN + (TOKENS_OUT / 1_000_000) * PRICE_OUT,
  tokensIn: TOKENS_IN,
  tokensOut: TOKENS_OUT,
}

/**
 * Dernières décisions. `confidence` est le niveau déclaré par l’agent,
 * pas une probabilité validée statistiquement.
 */
export const DEMO_DECISIONS: AgentDecision[] = [
  {
    id: "DEC-1184",
    symbol: "NVDA",
    assetName: "NVIDIA",
    action: "BUY",
    rationale:
      "Data-centre backlog revised upwards and three supply-chain checks aligned. Adding to the position below the 190 resistance.",
    confidence: 0.78,
    risk: "moderate",
    createdAt: "2026-12-04T15:08:00.000Z",
    execution: "executed",
    sourcesCount: 14,
  },
  {
    id: "DEC-1183",
    symbol: "LVMH",
    assetName: "LVMH Moët Hennessy",
    action: "SELL",
    rationale:
      "Third consecutive quarter of slowing Asian demand. Trimming a third of the position to cap the drawdown.",
    confidence: 0.64,
    risk: "elevated",
    createdAt: "2026-12-04T14:41:00.000Z",
    execution: "pending",
    sourcesCount: 11,
  },
  {
    id: "DEC-1182",
    symbol: "ASML",
    assetName: "ASML Holding",
    action: "HOLD",
    rationale:
      "Guidance cut already priced in and the order book is intact. Thesis unchanged, position left untouched.",
    confidence: 0.71,
    risk: "moderate",
    createdAt: "2026-12-04T13:55:00.000Z",
    execution: "skipped",
    sourcesCount: 9,
  },
  {
    id: "DEC-1181",
    symbol: "TTE",
    assetName: "TotalEnergies",
    action: "BUY",
    rationale:
      "Brent holding above 78 and dividend cover improving. Topping up the energy sleeve to its target weight.",
    confidence: 0.69,
    risk: "moderate",
    createdAt: "2026-12-04T10:14:00.000Z",
    execution: "executed",
    sourcesCount: 8,
  },
  {
    id: "DEC-1180",
    symbol: "UNH",
    assetName: "UnitedHealth Group",
    action: "SELL",
    rationale:
      "Regulatory headline risk ahead of the hearing. Order rejected: it would have breached the sector floor.",
    confidence: 0.58,
    risk: "high",
    createdAt: "2026-12-03T18:57:00.000Z",
    execution: "rejected",
    sourcesCount: 12,
  },
  {
    id: "DEC-1179",
    symbol: "AMD",
    assetName: "Advanced Micro Devices",
    action: "WATCH",
    rationale:
      "Accelerator roadmap gaining traction but the valuation is stretched. Added to the watchlist pending a pullback.",
    confidence: 0.52,
    risk: "moderate",
    createdAt: "2026-12-03T16:20:00.000Z",
    execution: "skipped",
    sourcesCount: 7,
  },
]

/** Flux chronologique de l’activité de l’agent, du plus récent au plus ancien. */
export const DEMO_ACTIVITY: AgentActivityEvent[] = (
  [
    { id: "ACT-512", kind: "analysis", label: "Market analysis completed", detail: "Semiconductors · 6 tickers", source: "Agent Memory", at: "2026-12-04T17:29:00.000Z", status: "success" },
    { id: "ACT-511", kind: "news", label: "Financial news retrieved", detail: "18 articles · ASML, NVDA", source: "Financial News", at: "2026-12-04T17:26:00.000Z", status: "success" },
    { id: "ACT-510", kind: "sentiment", label: "X sentiment analyzed", detail: "NVDA · 2,140 posts · net +0.31", source: "X / Twitter", at: "2026-12-04T17:12:00.000Z", status: "success" },
    { id: "ACT-509", kind: "risk", label: "Risk assessment completed", detail: "Exposure 89.2% · within limits", source: "Agent Memory", at: "2026-12-04T17:06:00.000Z", status: "success" },
    { id: "ACT-508", kind: "news", label: "Web page retrieval failed", detail: "Timeout after 3 attempts", source: "Web Browser", at: "2026-12-04T17:04:00.000Z", status: "failed" },
    { id: "ACT-507", kind: "screener", label: "Screener executed", detail: "42 matches · large-cap momentum", source: "Stock Screener", at: "2026-12-04T16:58:00.000Z", status: "success" },
    { id: "ACT-506", kind: "sentiment", label: "Reddit sentiment analyzed", detail: "r/investing · 860 comments", source: "Reddit", at: "2026-12-04T16:47:00.000Z", status: "success" },
    { id: "ACT-505", kind: "execution", label: "Order executed", detail: "NVDA · 25 @ 186.90", source: "Internal Broker", at: "2026-12-04T15:12:00.000Z", status: "success" },
    { id: "ACT-504", kind: "order", label: "Sell order submitted", detail: "LVMH · 15 @ 603.20", source: "Internal Broker", at: "2026-12-04T14:48:00.000Z", status: "pending" },
    { id: "ACT-503", kind: "opportunity", label: "Investment opportunity identified", detail: "TTE · energy sleeve underweight", source: "Stock Screener", at: "2026-12-04T10:08:00.000Z", status: "info" },
    { id: "ACT-502", kind: "rebalance", label: "Portfolio rebalanced", detail: "3 sectors brought back to target", source: "Internal Broker", at: "2026-12-03T20:30:00.000Z", status: "success" },
    { id: "ACT-501", kind: "memory", label: "Memory updated", detail: "2 theses revised · 1 constraint added", source: "Agent Memory", at: "2026-12-03T20:12:00.000Z", status: "success" },
  ] satisfies AgentActivityEvent[]
).sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
