import type { MarketIndex, MarketOverview, MarketSession } from "@/types/market"
import { directionOf } from "@/lib/formatters"
import { buildSparkline } from "@/lib/mocks/series"
import { DEMO_AS_OF } from "@/lib/mocks/constants"

/**
 * Marchés de démonstration.
 *
 * Seuls le cours et la clôture de la veille sont saisis : variation absolue,
 * variation relative et sens en découlent.
 */

type IndexInput = {
  id: string
  name: string
  exchange: string
  value: number
  previousClose: number
  session: MarketSession
  seed: number
  /** Une hausse du VIX n’est pas une bonne nouvelle. */
  invertedSentiment?: boolean
}

const INDEX_INPUTS: IndexInput[] = [
  { id: "SPX", name: "S&P 500", exchange: "NYSE", value: 6842.17, previousClose: 6816.26, session: "open", seed: 201 },
  { id: "NDX", name: "NASDAQ 100", exchange: "NASDAQ", value: 25118.4, previousClose: 24966.22, session: "open", seed: 202 },
  { id: "DJI", name: "Dow Jones", exchange: "NYSE", value: 48203.55, previousClose: 48145.76, session: "open", seed: 203 },
  { id: "CAC", name: "CAC 40", exchange: "Euronext Paris", value: 8412.66, previousClose: 8432.9, session: "closed", seed: 204 },
  { id: "SX5E", name: "EURO STOXX 50", exchange: "Eurex", value: 5604.18, previousClose: 5610.35, session: "closed", seed: 205 },
  { id: "VIX", name: "VIX", exchange: "CBOE", value: 13.84, previousClose: 14.26, session: "open", seed: 206, invertedSentiment: true },
]

const indices: MarketIndex[] = INDEX_INPUTS.map(
  ({ seed, previousClose, invertedSentiment, ...index }) => {
    const change = index.value - previousClose
    return {
      ...index,
      change,
      changePercent: previousClose === 0 ? 0 : change / previousClose,
      direction: directionOf(change),
      invertedSentiment,
      history: buildSparkline({ seed, length: 40, first: previousClose, last: index.value, volatility: 0.5 }),
    }
  }
)

export const DEMO_MARKETS: MarketOverview = { asOf: DEMO_AS_OF, indices }

/** Bandeau de l’en-tête : les trois indices suivis en priorité. */
export const DEMO_TICKER = indices.filter((index) => ["SPX", "NDX", "VIX"].includes(index.id))
