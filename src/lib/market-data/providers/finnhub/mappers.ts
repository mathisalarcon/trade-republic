/**
 * Traduction des réponses Finnhub vers les objets normalisés du service.
 *
 * C'est ici — et seulement ici — que les conventions du fournisseur sont
 * converties en conventions du projet. Les unités ont été **mesurées** sur
 * une réponse réelle (`AAPL`, `/stock/metric?metric=all`, 6 décembre 2026),
 * et non déduites de la documentation, qui ne les précise pas :
 *
 *   * marges, rentabilités, croissances, rendements, taux de distribution et
 *     variations de cours sont des **pourcentages** (`48.79` pour 48,79 %) et
 *     deviennent des ratios décimaux ;
 *   * les multiples de valorisation, ratios d'endettement et de liquidité,
 *     rotations et beta sont déjà des **ratios** (`0.7147` pour une dette de
 *     0,71 fois les fonds propres) et ne sont pas touchés ;
 *   * capitalisation, valeur d'entreprise et volumes moyens sont en
 *     **millions**, ce que le nom du champ indique désormais explicitement.
 *
 * Confondre les deux premières familles multiplierait ou diviserait par cent
 * la moitié des filtres du screener.
 */

import {
  changeRatio,
  percentToRatio,
  toBigInt,
  toDateOnly,
  toDateTime,
  toInt,
  toNumber,
  toText,
} from "@/lib/market-data/units"
import { fromUnixSeconds } from "@/lib/market-data/time"
import type { RawObject } from "@/lib/market-data/providers/finnhub/schemas"
import type {
  NormalizedMetrics,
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

// ---------------------------------------------------------------------------
// Catalogue
// ---------------------------------------------------------------------------

export function mapSymbol(raw: RawObject): ProviderSymbol | null {
  const symbol = toText(raw.symbol, 64)
  if (!symbol) return null

  return {
    symbol,
    displaySymbol: toText(raw.displaySymbol, 64),
    description: toText(raw.description, 255),
    rawType: toText(raw.type, 64),
    mic: toText(raw.mic, 16),
    currency: toText(raw.currency, 8),
    figi: toText(raw.figi, 32),
    figiComposite: toText(raw.figiComposite, 32),
    shareClassFigi: toText(raw.shareClassFIGI, 32),
    isin: toText(raw.isin, 32),
    symbol2: toText(raw.symbol2, 64),
  }
}

export function mapSearchResult(raw: RawObject): ProviderSearchResult | null {
  const symbol = toText(raw.symbol, 64)
  if (!symbol) return null

  return {
    symbol,
    displaySymbol: toText(raw.displaySymbol, 64),
    description: toText(raw.description, 255),
    type: toText(raw.type, 64),
  }
}

// ---------------------------------------------------------------------------
// Profil
// ---------------------------------------------------------------------------

/**
 * Profil d'entreprise.
 *
 * Un objet vide n'est pas un échec : c'est la réponse de Finnhub pour les
 * ETF et quelques instruments exotiques. `isEmpty` le dit, et le service en
 * tire la conclusion utile — ce titre n'a pas de fondamentaux à chercher.
 */
export function mapProfile(symbol: string, raw: RawObject): ProviderProfile {
  const isEmpty = Object.keys(raw).length === 0 || toText(raw.name) === null

  return {
    symbol,
    name: toText(raw.name, 255),
    country: toText(raw.country, 8),
    currency: toText(raw.currency, 8),
    estimateCurrency: toText(raw.estimateCurrency, 8),
    exchangeName: toText(raw.exchange, 128),
    ipoDate: toDateOnly(raw.ipo),
    marketCapMillions: toNumber(raw.marketCapitalization),
    sharesOutstandingMillions: toNumber(raw.shareOutstanding),
    floatingSharesMillions: toNumber(raw.floatingShare),
    industry: toText(raw.finnhubIndustry, 128),
    logoUrl: toText(raw.logo),
    phone: toText(raw.phone, 64),
    websiteUrl: toText(raw.weburl),
    isEmpty,
  }
}

// ---------------------------------------------------------------------------
// Cours
// ---------------------------------------------------------------------------

/**
 * Cours instantané.
 *
 * `t = 0` est la façon dont Finnhub signale un symbole inconnu : tous les
 * champs valent alors zéro. Les prendre au pied de la lettre ferait entrer un
 * cours nul en base — et une variation de -100 % dans le screener.
 */
export function mapQuote(symbol: string, raw: RawObject): ProviderQuote {
  const quoteAt = fromUnixSeconds(toNumber(raw.t))
  const current = toNumber(raw.c)
  const previousClose = toNumber(raw.pc)

  if (quoteAt === null || current === null || current === 0) {
    return {
      symbol,
      current: null,
      changeAbsolute: null,
      changeRatio: null,
      dayHigh: null,
      dayLow: null,
      dayOpen: null,
      previousClose: null,
      quoteAt: null,
    }
  }

  return {
    symbol,
    current,
    changeAbsolute: toNumber(raw.d),
    // `dp` est un pourcentage ; on préfère le recalculer depuis les niveaux
    // quand la clôture précédente est connue, pour rester cohérent avec les
    // variations calculées ailleurs dans le service.
    changeRatio: changeRatio(current, previousClose) ?? percentToRatio(raw.dp),
    dayHigh: toNumber(raw.h),
    dayLow: toNumber(raw.l),
    dayOpen: toNumber(raw.o),
    previousClose,
    quoteAt,
  }
}

// ---------------------------------------------------------------------------
// Fondamentaux
// ---------------------------------------------------------------------------

/**
 * Métriques exprimées en pourcentage par Finnhub, converties en ratios.
 *
 * Liste établie par observation des valeurs réelles : une marge nette à
 * `27.6` est un pourcentage, un ratio d'endettement à `0.7147` ne l'est pas.
 */
const PERCENT_KEYS = new Set([
  "grossMarginTTM",
  "grossMarginAnnual",
  "grossMargin5Y",
  "operatingMarginTTM",
  "operatingMarginAnnual",
  "operatingMargin5Y",
  "netProfitMarginTTM",
  "netProfitMarginAnnual",
  "netProfitMargin5Y",
  "pretaxMarginTTM",
  "pretaxMarginAnnual",
  "pretaxMargin5Y",
  "roeTTM",
  "roeRfy",
  "roe5Y",
  "roaTTM",
  "roaRfy",
  "roa5Y",
  "roiTTM",
  "roiAnnual",
  "roi5Y",
  "revenueGrowthTTMYoy",
  "revenueGrowthQuarterlyYoy",
  "revenueGrowth3Y",
  "revenueGrowth5Y",
  "revenueShareGrowth5Y",
  "epsGrowthTTMYoy",
  "epsGrowthQuarterlyYoy",
  "epsGrowth3Y",
  "epsGrowth5Y",
  "ebitdaCagr5Y",
  "ebitdaInterimCagr5Y",
  "focfCagr5Y",
  "capexCagr5Y",
  "tbvCagr5Y",
  "bookValueShareGrowth5Y",
  "netMarginGrowth5Y",
  "payoutRatioTTM",
  "payoutRatioAnnual",
  "currentDividendYieldTTM",
  "dividendYieldIndicatedAnnual",
  "dividendGrowthRate5Y",
  "5DayPriceReturnDaily",
  "13WeekPriceReturnDaily",
  "26WeekPriceReturnDaily",
  "52WeekPriceReturnDaily",
  "monthToDatePriceReturnDaily",
  "yearToDatePriceReturnDaily",
  "3MonthADReturnStd",
])

/** Lit une métrique, en convertissant les pourcentages en ratios. */
function metric(raw: RawObject, key: string): number | null {
  return PERCENT_KEYS.has(key) ? percentToRatio(raw[key]) : toNumber(raw[key])
}

export function mapMetrics(symbol: string, payload: RawObject): ProviderMetrics {
  const raw = (payload.metric ?? {}) as RawObject
  const series = (payload.series ?? null) as Record<string, unknown> | null

  const normalized: NormalizedMetrics = {
    // Valorisation — déjà des ratios chez le fournisseur.
    peTtm: metric(raw, "peTTM"),
    peAnnual: metric(raw, "peAnnual"),
    forwardPe: metric(raw, "forwardPE"),
    pegTtm: metric(raw, "pegTTM"),
    forwardPeg: metric(raw, "forwardPEG"),
    pbQuarterly: metric(raw, "pbQuarterly"),
    psTtm: metric(raw, "psTTM"),
    pfcfShareTtm: metric(raw, "pfcfShareTTM"),
    evEbitdaTtm: metric(raw, "evEbitdaTTM"),
    evRevenueTtm: metric(raw, "evRevenueTTM"),
    priceToTangibleBook: metric(raw, "ptbvQuarterly"),
    enterpriseValueMillions: metric(raw, "enterpriseValue"),

    // Rentabilité — pourcentages convertis.
    grossMarginTtm: metric(raw, "grossMarginTTM"),
    operatingMarginTtm: metric(raw, "operatingMarginTTM"),
    netMarginTtm: metric(raw, "netProfitMarginTTM"),
    netMargin5Y: metric(raw, "netProfitMargin5Y"),
    roeTtm: metric(raw, "roeTTM"),
    roe5Y: metric(raw, "roe5Y"),
    roaTtm: metric(raw, "roaTTM"),
    roiTtm: metric(raw, "roiTTM"),

    // Croissance — pourcentages convertis.
    revenueGrowthTtmYoy: metric(raw, "revenueGrowthTTMYoy"),
    revenueGrowthQuarterlyYoy: metric(raw, "revenueGrowthQuarterlyYoy"),
    revenueGrowth3Y: metric(raw, "revenueGrowth3Y"),
    revenueGrowth5Y: metric(raw, "revenueGrowth5Y"),
    epsGrowthTtmYoy: metric(raw, "epsGrowthTTMYoy"),
    epsGrowthQuarterlyYoy: metric(raw, "epsGrowthQuarterlyYoy"),
    epsGrowth3Y: metric(raw, "epsGrowth3Y"),
    epsGrowth5Y: metric(raw, "epsGrowth5Y"),
    ebitdaCagr5Y: metric(raw, "ebitdaCagr5Y"),
    freeCashFlowCagr5Y: metric(raw, "focfCagr5Y"),

    // Endettement et liquidité — ratios natifs.
    totalDebtToEquityQuarterly: metric(raw, "totalDebt/totalEquityQuarterly"),
    longTermDebtToEquityQuarterly: metric(raw, "longTermDebt/equityQuarterly"),
    currentRatioQuarterly: metric(raw, "currentRatioQuarterly"),
    quickRatioQuarterly: metric(raw, "quickRatioQuarterly"),
    netInterestCoverageTtm: metric(raw, "netInterestCoverageTTM"),
    assetTurnoverTtm: metric(raw, "assetTurnoverTTM"),
    inventoryTurnoverTtm: metric(raw, "inventoryTurnoverTTM"),

    // Dividendes — rendements en pourcentage, montant par action en devise.
    dividendYieldTtm: metric(raw, "currentDividendYieldTTM"),
    dividendYieldIndicated: metric(raw, "dividendYieldIndicatedAnnual"),
    dividendPerShareTtm: metric(raw, "dividendPerShareTTM"),
    dividendGrowthRate5Y: metric(raw, "dividendGrowthRate5Y"),
    payoutRatioTtm: metric(raw, "payoutRatioTTM"),

    // Par action — en devise de cotation.
    epsTtm: metric(raw, "epsTTM"),
    epsAnnual: metric(raw, "epsAnnual"),
    bookValuePerShare: metric(raw, "bookValuePerShareQuarterly"),
    tangibleBookValuePerShare: metric(raw, "tangibleBookValuePerShareQuarterly"),
    cashFlowPerShareTtm: metric(raw, "cashFlowPerShareTTM"),
    revenuePerShareTtm: metric(raw, "revenuePerShareTTM"),
    cashPerShareQuarterly: metric(raw, "cashPerSharePerShareQuarterly"),

    // Prix et volatilité.
    beta: metric(raw, "beta"),
    fiftyTwoWeekHigh: metric(raw, "52WeekHigh"),
    fiftyTwoWeekLow: metric(raw, "52WeekLow"),
    fiftyTwoWeekHighDate: toDateOnly(raw["52WeekHighDate"]),
    fiftyTwoWeekLowDate: toDateOnly(raw["52WeekLowDate"]),
    priceReturn5D: metric(raw, "5DayPriceReturnDaily"),
    priceReturn13W: metric(raw, "13WeekPriceReturnDaily"),
    priceReturn26W: metric(raw, "26WeekPriceReturnDaily"),
    priceReturn52W: metric(raw, "52WeekPriceReturnDaily"),
    priceReturnMtd: metric(raw, "monthToDatePriceReturnDaily"),
    priceReturnYtd: metric(raw, "yearToDatePriceReturnDaily"),
    volumeAvg10DayMillions: metric(raw, "10DayAverageTradingVolume"),
    volumeAvg3MonthMillions: metric(raw, "3MonthAverageTradingVolume"),
    returnStdDev3Month: metric(raw, "3MonthADReturnStd"),
  }

  // La complétude se mesure sur la réponse brute, pas sur nos colonnes : un
  // titre peut renvoyer 90 métriques dont seules 40 nous intéressent.
  let metricCount = 0
  for (const value of Object.values(raw)) {
    if (value !== null && value !== undefined && value !== "") metricCount += 1
  }

  return { symbol, normalized, raw, series, metricCount }
}

// ---------------------------------------------------------------------------
// Analystes et initiés
// ---------------------------------------------------------------------------

export function mapRecommendation(raw: RawObject): ProviderRecommendation | null {
  const period = toDateOnly(raw.period)
  if (!period) return null

  return {
    period,
    strongBuy: toInt(raw.strongBuy) ?? 0,
    buy: toInt(raw.buy) ?? 0,
    hold: toInt(raw.hold) ?? 0,
    sell: toInt(raw.sell) ?? 0,
    strongSell: toInt(raw.strongSell) ?? 0,
  }
}

export function mapEarningsSurprise(raw: RawObject): ProviderEarningsSurprise | null {
  const period = toDateOnly(raw.period)
  if (!period) return null

  return {
    period,
    year: toInt(raw.year),
    quarter: toInt(raw.quarter),
    epsActual: toNumber(raw.actual),
    epsEstimate: toNumber(raw.estimate),
    surprise: toNumber(raw.surprise),
    surpriseRatio: percentToRatio(raw.surprisePercent),
  }
}

export function mapInsiderTransaction(raw: RawObject): ProviderInsiderTransaction {
  return {
    personName: toText(raw.name, 191),
    shareCount: toNumber(raw.share),
    shareChange: toNumber(raw.change),
    transactionPrice: toNumber(raw.transactionPrice),
    transactionCode: toText(raw.transactionCode, 8),
    transactionDate: toDateOnly(raw.transactionDate),
    filedDate: toDateOnly(raw.filingDate),
  }
}

export function mapInsiderSentiment(raw: RawObject): ProviderInsiderSentiment | null {
  const year = toInt(raw.year)
  const month = toInt(raw.month)
  if (year === null || month === null) return null

  return {
    year,
    month,
    shareChange: toNumber(raw.change),
    mspr: toNumber(raw.mspr),
  }
}

export function mapFiling(raw: RawObject): ProviderFiling | null {
  const accessNumber = toText(raw.accessNumber, 64)
  if (!accessNumber) return null

  return {
    accessNumber,
    cik: toText(raw.cik, 32),
    form: toText(raw.form, 32),
    filedDate: toDateOnly(raw.filedDate),
    acceptedAt: toDateTime(raw.acceptedDate),
    reportUrl: toText(raw.reportUrl),
    filingUrl: toText(raw.filingUrl),
  }
}

// ---------------------------------------------------------------------------
// Actualités
// ---------------------------------------------------------------------------

export function mapNewsArticle(raw: RawObject): ProviderNewsArticle | null {
  const providerId = toBigInt(raw.id)
  const publishedAt = fromUnixSeconds(toNumber(raw.datetime))
  const headline = toText(raw.headline)

  if (providerId === null || publishedAt === null || !headline) return null

  return {
    providerId,
    category: toText(raw.category, 64),
    publishedAt,
    headline,
    summary: toText(raw.summary),
    publisher: toText(raw.source, 128),
    url: toText(raw.url),
    imageUrl: toText(raw.image),
    related: toText(raw.related, 255),
  }
}

// ---------------------------------------------------------------------------
// Calendriers
// ---------------------------------------------------------------------------

export function mapEarningsEvent(raw: RawObject): ProviderEarningsEvent | null {
  const symbol = toText(raw.symbol, 64)
  const eventDate = toDateOnly(raw.date)
  if (!symbol || !eventDate) return null

  return {
    symbol,
    eventDate,
    hour: toText(raw.hour, 8),
    quarter: toInt(raw.quarter),
    year: toInt(raw.year),
    epsEstimate: toNumber(raw.epsEstimate),
    epsActual: toNumber(raw.epsActual),
    revenueEstimate: toBigInt(raw.revenueEstimate),
    revenueActual: toBigInt(raw.revenueActual),
  }
}

export function mapIpoEvent(raw: RawObject): ProviderIpoEvent | null {
  const symbol = toText(raw.symbol, 64)
  const eventDate = toDateOnly(raw.date)
  if (!symbol || !eventDate) return null

  return {
    symbol,
    eventDate,
    name: toText(raw.name, 255),
    exchange: toText(raw.exchange, 128),
    status: toText(raw.status, 32),
    priceRange: toText(raw.price, 64),
    numberOfShares: toBigInt(raw.numberOfShares),
    totalSharesValue: toBigInt(raw.totalSharesValue),
  }
}

export function mapMarketStatus(exchange: string, raw: RawObject): ProviderMarketStatus {
  return {
    exchange: toText(raw.exchange, 16) ?? exchange,
    isOpen: raw.isOpen === true,
    session: toText(raw.session, 32),
    holidayName: toText(raw.holiday, 128),
    timezone: toText(raw.timezone, 64),
    observedAt: fromUnixSeconds(toNumber(raw.t)),
  }
}

export function mapHoliday(raw: RawObject): ProviderHoliday | null {
  const holidayDate = toDateOnly(raw.atDate)
  if (!holidayDate) return null

  return {
    holidayDate,
    eventName: toText(raw.eventName, 128),
    tradingHour: toText(raw.tradingHour, 64),
  }
}
