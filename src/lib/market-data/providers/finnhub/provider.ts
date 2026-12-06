/**
 * Implémentation Finnhub du contrat `MarketDataProvider`.
 *
 * Chaque méthode fait trois choses et rien d'autre : appeler l'endpoint sous
 * le contrôle du quota, valider la structure de la réponse, la traduire en
 * objets normalisés. Aucune logique de cache, aucune écriture en base — ce
 * n'est pas son rôle, et c'est ce qui rend le fournisseur remplaçable.
 *
 * Les listes sont filtrées des entrées inexploitables (`mapXxx` renvoie
 * `null`) plutôt que de laisser passer une ligne incomplète : une donnée
 * partielle sans identifiant ne vaut pas mieux qu'une donnée absente, et
 * coûterait plus cher à détecter plus loin.
 */

import { FINNHUB_CAPABILITIES } from "@/lib/market-data/providers/finnhub/capabilities"
import { finnhubRequest } from "@/lib/market-data/providers/finnhub/http"
import * as map from "@/lib/market-data/providers/finnhub/mappers"
import * as schemas from "@/lib/market-data/providers/finnhub/schemas"
import type {
  CapabilityKey,
  MarketDataProvider,
  ProviderCallContext,
  ProviderEarningsEvent,
  ProviderEarningsSurprise,
  ProviderFiling,
  ProviderHoliday,
  ProviderInsiderSentiment,
  ProviderInsiderTransaction,
  ProviderIpoEvent,
  ProviderMarketStatus,
  ProviderMetrics,
  ProviderNewsArticle,
  ProviderProfile,
  ProviderQuote,
  ProviderRecommendation,
  ProviderSearchResult,
  ProviderSymbol,
} from "@/lib/market-data/providers/types"
import type { IsoDate } from "@/lib/market-data/time"

/** Retire les entrées que les mappers ont jugées inexploitables. */
function compact<T>(items: (T | null)[]): T[] {
  return items.filter((item): item is T => item !== null)
}

export const finnhubProvider: MarketDataProvider = {
  name: "finnhub",
  capabilities: FINNHUB_CAPABILITIES,

  supports(capability: CapabilityKey): boolean {
    return FINNHUB_CAPABILITIES[capability].status === "available"
  },

  // — Catalogue -------------------------------------------------------------

  /**
   * Catalogue complet d'une place.
   *
   * L'endpoint répond par une redirection vers un fichier statique de 7,4 Mo
   * pour `US` : `fetch` la suit, et l'appel ne coûte qu'un créneau de quota
   * pour 31 154 symboles.
   */
  async listSymbols(exchange: string, context: ProviderCallContext): Promise<ProviderSymbol[]> {
    const payload = await finnhubRequest({
      capability: "symbolCatalog",
      endpoint: "/stock/symbol",
      params: { exchange },
      schema: schemas.symbolListSchema,
      context,
    })
    return compact(payload.map(map.mapSymbol))
  },

  async searchSymbols(query: string, context: ProviderCallContext): Promise<ProviderSearchResult[]> {
    const payload = await finnhubRequest({
      capability: "symbolSearch",
      endpoint: "/search",
      params: { q: query, exchange: "US" },
      schema: schemas.symbolSearchSchema,
      context,
    })
    return compact((payload.result ?? []).map(map.mapSearchResult))
  },

  // — Profil ----------------------------------------------------------------

  async getProfile(symbol: string, context: ProviderCallContext): Promise<ProviderProfile> {
    const payload = await finnhubRequest({
      capability: "companyProfile",
      endpoint: "/stock/profile2",
      params: { symbol },
      schema: schemas.profileSchema,
      context: { ...context, symbol },
    })
    return map.mapProfile(symbol, payload)
  },

  async getPeers(symbol: string, context: ProviderCallContext): Promise<string[]> {
    const payload = await finnhubRequest({
      capability: "peers",
      endpoint: "/stock/peers",
      params: { symbol },
      schema: schemas.peersSchema,
      context: { ...context, symbol },
    })
    // Le fournisseur inclut le titre lui-même en tête de liste.
    return payload.filter((peer) => peer !== symbol && peer.trim() !== "")
  },

  // — Cours -----------------------------------------------------------------

  async getQuote(symbol: string, context: ProviderCallContext): Promise<ProviderQuote> {
    const payload = await finnhubRequest({
      capability: "quote",
      endpoint: "/quote",
      params: { symbol },
      schema: schemas.quoteSchema,
      context: { ...context, symbol },
    })
    return map.mapQuote(symbol, payload)
  },

  // — Fondamentaux ----------------------------------------------------------

  async getMetrics(symbol: string, context: ProviderCallContext): Promise<ProviderMetrics> {
    const payload = await finnhubRequest({
      capability: "basicFinancials",
      endpoint: "/stock/metric",
      params: { symbol, metric: "all" },
      schema: schemas.metricsSchema,
      context: { ...context, symbol },
    })
    return map.mapMetrics(symbol, payload)
  },

  // — Analystes et initiés --------------------------------------------------

  async getRecommendations(
    symbol: string,
    context: ProviderCallContext
  ): Promise<ProviderRecommendation[]> {
    const payload = await finnhubRequest({
      capability: "recommendationTrends",
      endpoint: "/stock/recommendation",
      params: { symbol },
      schema: schemas.recommendationSchema,
      context: { ...context, symbol },
    })
    return compact(payload.map(map.mapRecommendation))
  },

  async getEarningsSurprises(
    symbol: string,
    context: ProviderCallContext
  ): Promise<ProviderEarningsSurprise[]> {
    const payload = await finnhubRequest({
      capability: "earningsSurprises",
      endpoint: "/stock/earnings",
      params: { symbol },
      schema: schemas.earningsSurpriseSchema,
      context: { ...context, symbol },
    })
    return compact(payload.map(map.mapEarningsSurprise))
  },

  async getInsiderTransactions(
    symbol: string,
    context: ProviderCallContext
  ): Promise<ProviderInsiderTransaction[]> {
    const payload = await finnhubRequest({
      capability: "insiderTransactions",
      endpoint: "/stock/insider-transactions",
      params: { symbol },
      schema: schemas.insiderTransactionsSchema,
      context: { ...context, symbol },
    })
    return (payload.data ?? []).map(map.mapInsiderTransaction)
  },

  async getInsiderSentiment(
    symbol: string,
    range: { from: IsoDate; to: IsoDate },
    context: ProviderCallContext
  ): Promise<ProviderInsiderSentiment[]> {
    const payload = await finnhubRequest({
      capability: "insiderSentiment",
      endpoint: "/stock/insider-sentiment",
      params: { symbol, from: range.from, to: range.to },
      schema: schemas.insiderSentimentSchema,
      context: { ...context, symbol },
    })
    return compact((payload.data ?? []).map(map.mapInsiderSentiment))
  },

  async getFilings(symbol: string, context: ProviderCallContext): Promise<ProviderFiling[]> {
    const payload = await finnhubRequest({
      capability: "secFilings",
      endpoint: "/stock/filings",
      params: { symbol },
      schema: schemas.filingsSchema,
      context: { ...context, symbol },
    })
    return compact(payload.map(map.mapFiling))
  },

  // — Actualités ------------------------------------------------------------

  async getGeneralNews(category: string, context: ProviderCallContext): Promise<ProviderNewsArticle[]> {
    const payload = await finnhubRequest({
      capability: "generalNews",
      endpoint: "/news",
      params: { category },
      schema: schemas.newsSchema,
      context,
    })
    return compact(payload.map(map.mapNewsArticle))
  },

  async getCompanyNews(
    symbol: string,
    range: { from: IsoDate; to: IsoDate },
    context: ProviderCallContext
  ): Promise<ProviderNewsArticle[]> {
    const payload = await finnhubRequest({
      capability: "companyNews",
      endpoint: "/company-news",
      params: { symbol, from: range.from, to: range.to },
      schema: schemas.newsSchema,
      context: { ...context, symbol },
    })
    return compact(payload.map(map.mapNewsArticle))
  },

  // — Calendriers -----------------------------------------------------------

  async getEarningsCalendar(
    range: { from: IsoDate; to: IsoDate },
    context: ProviderCallContext
  ): Promise<ProviderEarningsEvent[]> {
    const payload = await finnhubRequest({
      capability: "earningsCalendar",
      endpoint: "/calendar/earnings",
      params: { from: range.from, to: range.to },
      schema: schemas.earningsCalendarSchema,
      context,
    })
    return compact((payload.earningsCalendar ?? []).map(map.mapEarningsEvent))
  },

  async getIpoCalendar(
    range: { from: IsoDate; to: IsoDate },
    context: ProviderCallContext
  ): Promise<ProviderIpoEvent[]> {
    const payload = await finnhubRequest({
      capability: "ipoCalendar",
      endpoint: "/calendar/ipo",
      params: { from: range.from, to: range.to },
      schema: schemas.ipoCalendarSchema,
      context,
    })
    return compact((payload.ipoCalendar ?? []).map(map.mapIpoEvent))
  },

  async getMarketStatus(exchange: string, context: ProviderCallContext): Promise<ProviderMarketStatus> {
    const payload = await finnhubRequest({
      capability: "marketStatus",
      endpoint: "/stock/market-status",
      params: { exchange },
      schema: schemas.marketStatusSchema,
      context,
    })
    return map.mapMarketStatus(exchange, payload)
  },

  async getMarketHolidays(exchange: string, context: ProviderCallContext): Promise<ProviderHoliday[]> {
    const payload = await finnhubRequest({
      capability: "marketHolidays",
      endpoint: "/stock/market-holiday",
      params: { exchange },
      schema: schemas.marketHolidaySchema,
      context,
    })
    return compact((payload.data ?? []).map(map.mapHoliday))
  },
}
