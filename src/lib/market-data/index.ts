/**
 * Façade du service `market-data`.
 *
 * Point d'entrée unique. Les consommateurs — composants serveur d'Aurion,
 * routes HTTP, outils de l'agent de trading, scripts d'exploitation —
 * importent `marketData` et rien d'autre. Ils ignorent donc qu'il existe un
 * fournisseur, un gouverneur de quota, une table de couverture ou un worker :
 * c'est ce qui permet de remplacer n'importe laquelle de ces pièces sans
 * toucher à ce qui s'en sert.
 *
 * Toutes les lectures renvoient un `Sourced<T>` : la donnée, sa source, sa
 * date de récupération, son âge et sa fraîcheur. Toutes acceptent une
 * politique de récupération (`cache-first`, `cache-only`, `force-refresh`) et
 * une priorité (`agent`, `interactive`, `sync`).
 *
 * ```ts
 * import { marketData } from "@/lib/market-data"
 *
 * const quote = await marketData.prices.quote("AAPL", { policy: "force-refresh", priority: "agent" })
 * if (quote.meta.stale) console.warn(quote.meta.notes.join(" "))
 * ```
 */

import * as calendarService from "@/lib/market-data/services/calendar"
import * as catalogService from "@/lib/market-data/services/catalog"
import * as companyService from "@/lib/market-data/services/company"
import * as monitoringService from "@/lib/market-data/services/monitoring"
import * as newsService from "@/lib/market-data/services/news"
import * as pricesService from "@/lib/market-data/services/prices"
import * as refreshService from "@/lib/market-data/services/refresh"
import * as screenerService from "@/lib/market-data/services/screener"
import * as quotaGovernor from "@/lib/market-data/quota/governor"
import { getProvider, listProviders } from "@/lib/market-data/providers"

export const marketData = {
  /** Catalogue : symboles, places, recherche. */
  catalog: {
    search: catalogService.searchSymbols,
    identity: catalogService.getSymbolIdentity,
    stats: catalogService.getCatalogStats,
    sync: catalogService.syncCatalog,
  },

  /** Cours et historique constitué par le service. */
  prices: {
    quote: pricesService.getQuote,
    quotes: pricesService.getQuotes,
    history: pricesService.getPriceHistory,
  },

  /** Données d'entreprise : profil, fondamentaux, analystes, initiés. */
  company: {
    overview: companyService.getCompanyOverview,
    profile: companyService.getProfile,
    fundamentals: companyService.getFundamentals,
    analysts: companyService.getAnalystView,
    earnings: companyService.getEarnings,
    insiders: companyService.getInsiderView,
    filings: companyService.getFilings,
    peers: companyService.getPeers,
  },

  /** Actualités générales et par entreprise. */
  news: {
    company: newsService.getCompanyNews,
    general: newsService.getGeneralNews,
  },

  /** Calendrier financier et état des séances. */
  calendar: {
    earnings: calendarService.getEarningsCalendar,
    ipo: calendarService.getIpoCalendar,
    marketStatus: calendarService.getMarketStatus,
    holidays: calendarService.getMarketHolidays,
    isTradingDay: calendarService.isTradingDay,
    capabilities: calendarService.getCalendarCapabilities,
  },

  /** Screener multicritère, exécuté exclusivement sur la base locale. */
  screener: {
    run: screenerService.runScreener,
    fields: screenerService.describeFields,
  },

  /** Rafraîchissement à la demande, prioritaire sur la synchronisation. */
  refresh: {
    symbol: refreshService.refreshSymbol,
    symbols: refreshService.refreshSymbols,
  },

  /** Monitoring : quotas, progression, couverture, erreurs. */
  monitoring: {
    health: monitoringService.getServiceHealth,
    capabilities: monitoringService.getCapabilities,
    progress: monitoringService.getEnrichmentProgress,
    globalDatasets: monitoringService.getGlobalDatasetStates,
    endpoints: monitoringService.getEndpointHealth,
    universe: monitoringService.getUniverseCoverage,
    jobs: monitoringService.getSyncJobs,
    quota: quotaGovernor.snapshot,
    setSyncEnabled: quotaGovernor.setSyncEnabled,
  },

  /** Fournisseur actif et fournisseurs enregistrés. */
  providers: {
    active: getProvider,
    registered: listProviders,
  },
} as const

// — Types publics ----------------------------------------------------------

export type {
  Availability,
  DataOrigin,
  FetchPolicy,
  FieldState,
  Freshness,
  PageInfo,
  ReadOptions,
  RequestPriority,
  SourceMeta,
  Sourced,
  SourcedPage,
  SymbolIdentity,
} from "@/lib/market-data/types"

export { resolveFieldState } from "@/lib/market-data/types"
export { MarketDataError, isMarketDataError, type MarketDataErrorCode } from "@/lib/market-data/errors"

export type { Quote, PriceHistory, DailyClosePoint } from "@/lib/market-data/services/prices"
export type {
  AnalystView,
  CompanyOverview,
  CompanyProfileView,
  EarningsView,
  FilingView,
  FundamentalsView,
  InsiderView,
} from "@/lib/market-data/services/company"
export type { NewsArticleView } from "@/lib/market-data/services/news"
export type {
  EarningsCalendarEntry,
  HolidayView,
  IpoCalendarEntry,
  MarketStatusView,
} from "@/lib/market-data/services/calendar"
export type {
  ScreenerCondition,
  ScreenerField,
  ScreenerFilter,
  ScreenerGroup,
  ScreenerOperator,
  ScreenerQuery,
  ScreenerRankWeight,
  ScreenerResult,
  ScreenerRow,
  ScreenerSort,
} from "@/lib/market-data/services/screener"
export type {
  DatasetProgress,
  EndpointHealth,
  GlobalDatasetState,
  ServiceHealth,
  UniverseCoverage,
} from "@/lib/market-data/services/monitoring"
export type { QuotaSnapshot } from "@/lib/market-data/quota/governor"
export type {
  DatasetRefreshResult,
  RefreshMode,
  RefreshOptions,
  RefreshReport,
} from "@/lib/market-data/services/refresh"
export type {
  Capability,
  CapabilityKey,
  CapabilityMap,
  CapabilityStatus,
  MarketDataProvider,
} from "@/lib/market-data/providers/types"
export type { CatalogStats, SymbolSearchHit } from "@/lib/market-data/services/catalog"
