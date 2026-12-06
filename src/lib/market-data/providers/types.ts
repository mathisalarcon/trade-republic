/**
 * Contrat d'un fournisseur de données de marché.
 *
 * Le service ne connaît que cette interface : Finnhub en est la première
 * implémentation, pas un socle. Brancher un second fournisseur consiste à
 * fournir un objet conforme et à déclarer ses capacités — aucun service
 * métier, aucun dépôt, aucune route n'a à changer.
 *
 * Deux principes guident la forme de ces types :
 *
 *   * **Normalisation à la frontière.** Les objets renvoyés ici sont déjà aux
 *     conventions du projet (ratios décimaux, dates `Date`, `null` pour les
 *     absences). Les bizarreries d'un fournisseur ne débordent jamais sur le
 *     reste du code.
 *   * **Capacités déclarées.** Un fournisseur dit ce qu'il sait faire. Une
 *     capacité réservée aux offres payantes est déclarée comme telle : le
 *     service n'essaie pas, ne consomme pas de quota, et sait l'expliquer.
 */

import type { Dataset } from "@/generated/prisma/enums"
import type { IsoDate } from "@/lib/market-data/time"

// ---------------------------------------------------------------------------
// Capacités
// ---------------------------------------------------------------------------

/** Clé fonctionnelle d'une capacité, indépendante de l'URL d'un fournisseur. */
export type CapabilityKey =
  | "symbolCatalog"
  | "symbolSearch"
  | "companyProfile"
  | "peers"
  | "quote"
  | "priceHistory"
  | "basicFinancials"
  | "standardizedFinancials"
  | "financialsAsReported"
  | "recommendationTrends"
  | "priceTargets"
  | "upgradeDowngrade"
  | "analystEstimates"
  | "earningsSurprises"
  | "insiderTransactions"
  | "insiderSentiment"
  | "secFilings"
  | "generalNews"
  | "companyNews"
  | "newsSentiment"
  | "earningsCalendar"
  | "ipoCalendar"
  | "economicCalendar"
  | "marketStatus"
  | "marketHolidays"
  | "dividends"
  | "splits"
  | "technicalIndicators"
  | "indexConstituents"
  | "sectorMetrics"
  | "forexRates"

export type CapabilityStatus =
  /** Vérifiée accessible sur l'offre en cours. */
  | "available"
  /** L'endpoint existe mais l'offre en cours n'y donne pas accès. */
  | "premium"
  /** Le fournisseur ne publie pas cette donnée. */
  | "unsupported"

export type Capability = {
  status: CapabilityStatus
  /** Endpoint concerné, pour la traçabilité et le monitoring. */
  endpoint: string | null
  /** Jeu de données alimenté, quand la capacité en alimente un. */
  dataset?: Dataset
  /** Constat de vérification ou limitation à connaître. */
  note?: string
}

export type CapabilityMap = Readonly<Record<CapabilityKey, Capability>>

// ---------------------------------------------------------------------------
// Objets normalisés
// ---------------------------------------------------------------------------

/** Entrée du catalogue de symboles. */
export type ProviderSymbol = {
  symbol: string
  displaySymbol: string | null
  description: string | null
  /** Libellé de type brut du fournisseur, conservé tel quel. */
  rawType: string | null
  mic: string | null
  currency: string | null
  figi: string | null
  figiComposite: string | null
  shareClassFigi: string | null
  isin: string | null
  symbol2: string | null
}

export type ProviderSearchResult = {
  symbol: string
  displaySymbol: string | null
  description: string | null
  type: string | null
}

export type ProviderProfile = {
  symbol: string
  name: string | null
  country: string | null
  currency: string | null
  estimateCurrency: string | null
  exchangeName: string | null
  ipoDate: Date | null
  /** Capitalisation en millions de `currency`, unité du fournisseur. */
  marketCapMillions: number | null
  sharesOutstandingMillions: number | null
  floatingSharesMillions: number | null
  /** Secteur au sens du fournisseur. Ce n'est pas une nomenclature GICS. */
  industry: string | null
  logoUrl: string | null
  phone: string | null
  websiteUrl: string | null
  /** `true` quand le fournisseur ne connaît pas de profil pour ce titre. */
  isEmpty: boolean
}

export type ProviderQuote = {
  symbol: string
  current: number | null
  changeAbsolute: number | null
  /** Variation du jour en ratio décimal. */
  changeRatio: number | null
  dayHigh: number | null
  dayLow: number | null
  dayOpen: number | null
  previousClose: number | null
  /** Horodatage du cours chez le fournisseur, jamais l'heure de l'appel. */
  quoteAt: Date | null
}

/**
 * Métriques fondamentales.
 *
 * `normalized` porte les champs attendus par le screener, aux conventions du
 * projet. `raw` conserve la réponse intégrale aux unités du fournisseur, et
 * `series` ses séries annuelles et trimestrielles.
 */
export type ProviderMetrics = {
  symbol: string
  normalized: NormalizedMetrics
  raw: Record<string, unknown>
  series: Record<string, unknown> | null
  /** Nombre de métriques non nulles — mesure de complétude. */
  metricCount: number
}

/** Métriques normalisées : ratios décimaux, aucune unité implicite. */
export type NormalizedMetrics = {
  peTtm: number | null
  peAnnual: number | null
  forwardPe: number | null
  pegTtm: number | null
  forwardPeg: number | null
  pbQuarterly: number | null
  psTtm: number | null
  pfcfShareTtm: number | null
  evEbitdaTtm: number | null
  evRevenueTtm: number | null
  priceToTangibleBook: number | null
  enterpriseValueMillions: number | null
  grossMarginTtm: number | null
  operatingMarginTtm: number | null
  netMarginTtm: number | null
  netMargin5Y: number | null
  roeTtm: number | null
  roe5Y: number | null
  roaTtm: number | null
  roiTtm: number | null
  revenueGrowthTtmYoy: number | null
  revenueGrowthQuarterlyYoy: number | null
  revenueGrowth3Y: number | null
  revenueGrowth5Y: number | null
  epsGrowthTtmYoy: number | null
  epsGrowthQuarterlyYoy: number | null
  epsGrowth3Y: number | null
  epsGrowth5Y: number | null
  ebitdaCagr5Y: number | null
  freeCashFlowCagr5Y: number | null
  totalDebtToEquityQuarterly: number | null
  longTermDebtToEquityQuarterly: number | null
  currentRatioQuarterly: number | null
  quickRatioQuarterly: number | null
  netInterestCoverageTtm: number | null
  assetTurnoverTtm: number | null
  inventoryTurnoverTtm: number | null
  dividendYieldTtm: number | null
  dividendYieldIndicated: number | null
  dividendPerShareTtm: number | null
  dividendGrowthRate5Y: number | null
  payoutRatioTtm: number | null
  epsTtm: number | null
  epsAnnual: number | null
  bookValuePerShare: number | null
  tangibleBookValuePerShare: number | null
  cashFlowPerShareTtm: number | null
  revenuePerShareTtm: number | null
  cashPerShareQuarterly: number | null
  beta: number | null
  fiftyTwoWeekHigh: number | null
  fiftyTwoWeekLow: number | null
  fiftyTwoWeekHighDate: Date | null
  fiftyTwoWeekLowDate: Date | null
  priceReturn5D: number | null
  priceReturn13W: number | null
  priceReturn26W: number | null
  priceReturn52W: number | null
  priceReturnMtd: number | null
  priceReturnYtd: number | null
  volumeAvg10DayMillions: number | null
  volumeAvg3MonthMillions: number | null
  returnStdDev3Month: number | null
}

export type ProviderRecommendation = {
  period: Date
  strongBuy: number
  buy: number
  hold: number
  sell: number
  strongSell: number
}

export type ProviderEarningsSurprise = {
  period: Date
  year: number | null
  quarter: number | null
  epsActual: number | null
  epsEstimate: number | null
  surprise: number | null
  /** Surprise relative en ratio décimal. */
  surpriseRatio: number | null
}

export type ProviderInsiderTransaction = {
  personName: string | null
  shareCount: number | null
  shareChange: number | null
  transactionPrice: number | null
  transactionCode: string | null
  transactionDate: Date | null
  filedDate: Date | null
}

export type ProviderInsiderSentiment = {
  year: number
  month: number
  shareChange: number | null
  /** MSPR tel que publié, de -100 à 100. */
  mspr: number | null
}

export type ProviderFiling = {
  accessNumber: string
  cik: string | null
  form: string | null
  filedDate: Date | null
  acceptedAt: Date | null
  reportUrl: string | null
  filingUrl: string | null
}

export type ProviderNewsArticle = {
  providerId: bigint
  category: string | null
  publishedAt: Date
  headline: string
  summary: string | null
  publisher: string | null
  url: string | null
  imageUrl: string | null
  related: string | null
}

export type ProviderEarningsEvent = {
  symbol: string
  eventDate: Date
  /** `bmo` avant ouverture, `amc` après clôture, `dmh` en séance. */
  hour: string | null
  quarter: number | null
  year: number | null
  epsEstimate: number | null
  epsActual: number | null
  revenueEstimate: bigint | null
  revenueActual: bigint | null
}

export type ProviderIpoEvent = {
  symbol: string
  eventDate: Date
  name: string | null
  exchange: string | null
  status: string | null
  priceRange: string | null
  numberOfShares: bigint | null
  totalSharesValue: bigint | null
}

export type ProviderMarketStatus = {
  exchange: string
  isOpen: boolean
  session: string | null
  holidayName: string | null
  timezone: string | null
  observedAt: Date | null
}

export type ProviderHoliday = {
  holidayDate: Date
  eventName: string | null
  tradingHour: string | null
}

// ---------------------------------------------------------------------------
// Interface
// ---------------------------------------------------------------------------

/** Contexte d'un appel : priorité, titre concerné, annulation. */
export type ProviderCallContext = {
  priority: import("@/lib/market-data/types").RequestPriority
  symbol?: string
  signal?: AbortSignal
}

/**
 * Fournisseur de données de marché.
 *
 * Chaque méthode correspond à une capacité. Une méthode dont la capacité est
 * `premium` ou `unsupported` lève `MarketDataError` avec le code
 * correspondant, sans consommer de quota.
 */
export type MarketDataProvider = {
  readonly name: string
  readonly capabilities: CapabilityMap

  /** `true` si la capacité est utilisable sur l'offre en cours. */
  supports(capability: CapabilityKey): boolean

  listSymbols(exchange: string, context: ProviderCallContext): Promise<ProviderSymbol[]>
  searchSymbols(query: string, context: ProviderCallContext): Promise<ProviderSearchResult[]>
  getProfile(symbol: string, context: ProviderCallContext): Promise<ProviderProfile>
  getPeers(symbol: string, context: ProviderCallContext): Promise<string[]>
  getQuote(symbol: string, context: ProviderCallContext): Promise<ProviderQuote>
  getMetrics(symbol: string, context: ProviderCallContext): Promise<ProviderMetrics>
  getRecommendations(symbol: string, context: ProviderCallContext): Promise<ProviderRecommendation[]>
  getEarningsSurprises(symbol: string, context: ProviderCallContext): Promise<ProviderEarningsSurprise[]>
  getInsiderTransactions(symbol: string, context: ProviderCallContext): Promise<ProviderInsiderTransaction[]>
  getInsiderSentiment(
    symbol: string,
    range: { from: IsoDate; to: IsoDate },
    context: ProviderCallContext
  ): Promise<ProviderInsiderSentiment[]>
  getFilings(symbol: string, context: ProviderCallContext): Promise<ProviderFiling[]>
  getGeneralNews(category: string, context: ProviderCallContext): Promise<ProviderNewsArticle[]>
  getCompanyNews(
    symbol: string,
    range: { from: IsoDate; to: IsoDate },
    context: ProviderCallContext
  ): Promise<ProviderNewsArticle[]>
  getEarningsCalendar(
    range: { from: IsoDate; to: IsoDate },
    context: ProviderCallContext
  ): Promise<ProviderEarningsEvent[]>
  getIpoCalendar(
    range: { from: IsoDate; to: IsoDate },
    context: ProviderCallContext
  ): Promise<ProviderIpoEvent[]>
  getMarketStatus(exchange: string, context: ProviderCallContext): Promise<ProviderMarketStatus>
  getMarketHolidays(exchange: string, context: ProviderCallContext): Promise<ProviderHoliday[]>
}
