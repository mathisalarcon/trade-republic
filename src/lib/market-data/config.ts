/**
 * Configuration du service `market-data`.
 *
 * Tout ce qui relève d'un arbitrage — durée de validité d'une donnée, part
 * du quota réservée à l'agent, périmètre d'enrichissement — est rassemblé
 * ici, avec une valeur par défaut raisonnée et une variable d'environnement
 * pour la surcharger sans toucher au code.
 *
 * Les durées sont exprimées en secondes et choisies d'après la fréquence
 * réelle de mise à jour de la donnée chez le fournisseur : inutile de
 * redemander des ratios trimestriels toutes les heures, et inutile de
 * conserver un cours une journée.
 */

import { AssetKind, Dataset, EnrichmentTier, GlobalDataset } from "@/generated/prisma/enums"

// ---------------------------------------------------------------------------
// Lecture de l'environnement
// ---------------------------------------------------------------------------

function envInt(name: string, fallback: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw.trim() === "") return fallback
  const parsed = Number.parseInt(raw, 10)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback
}

function envString(name: string, fallback: string): string {
  const raw = process.env[name]
  return raw === undefined || raw.trim() === "" ? fallback : raw.trim()
}

function envBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name]
  if (raw === undefined || raw.trim() === "") return fallback
  return ["1", "true", "yes", "on"].includes(raw.trim().toLowerCase())
}

const MINUTE = 60
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

// ---------------------------------------------------------------------------
// Durées de validité
// ---------------------------------------------------------------------------

/**
 * TTL par jeu de données rattaché à un symbole, en secondes.
 *
 * Surchargeable individuellement : `MARKET_DATA_TTL_FUNDAMENTALS=259200`.
 */
const SYMBOL_TTL_DEFAULTS: Record<Dataset, number> = {
  // Le cours bouge en permanence, mais le service ne fait pas de suivi
  // continu : 15 minutes suffisent à éviter de rappeler l'endpoint pour deux
  // consultations successives du même titre.
  [Dataset.QUOTE]: 15 * MINUTE,
  // Capitalisation et nombre de titres bougent lentement ; le reste du profil
  // est quasi immuable.
  [Dataset.PROFILE]: 30 * DAY,
  // Les ratios suivent le rythme des publications trimestrielles. Une semaine
  // garde la base cohérente sans la figer.
  [Dataset.FUNDAMENTALS]: 7 * DAY,
  [Dataset.RECOMMENDATIONS]: 7 * DAY,
  [Dataset.EARNINGS_SURPRISES]: 1 * DAY,
  [Dataset.INSIDER_TRANSACTIONS]: 1 * DAY,
  [Dataset.INSIDER_SENTIMENT]: 7 * DAY,
  [Dataset.FILINGS]: 1 * DAY,
  [Dataset.PEERS]: 30 * DAY,
  // Récupérées à la demande : le TTL sert de fenêtre de cache, pas de cycle
  // de synchronisation.
  [Dataset.COMPANY_NEWS]: 15 * MINUTE,
}

const GLOBAL_TTL_DEFAULTS: Record<GlobalDataset, number> = {
  [GlobalDataset.CATALOG]: 7 * DAY,
  [GlobalDataset.GENERAL_NEWS]: 2 * HOUR,
  [GlobalDataset.EARNINGS_CALENDAR]: 12 * HOUR,
  [GlobalDataset.IPO_CALENDAR]: 1 * DAY,
  [GlobalDataset.MARKET_HOLIDAYS]: 30 * DAY,
  [GlobalDataset.MARKET_STATUS]: 5 * MINUTE,
}

function resolveTtl<K extends string>(defaults: Record<K, number>): Record<K, number> {
  const resolved = {} as Record<K, number>
  for (const key of Object.keys(defaults) as K[]) {
    resolved[key] = envInt(`MARKET_DATA_TTL_${key}`, defaults[key])
  }
  return resolved
}

// ---------------------------------------------------------------------------
// Périmètre d'enrichissement
// ---------------------------------------------------------------------------

/**
 * Correspondance entre le champ `type` du catalogue Finnhub et la nature de
 * l'instrument. Les libellés sont ceux réellement observés dans la réponse
 * de `/stock/symbol?exchange=US` (31 154 lignes).
 */
export const RAW_TYPE_TO_ASSET_KIND: Readonly<Record<string, AssetKind>> = {
  "Common Stock": AssetKind.STOCK,
  ETP: AssetKind.ETP,
  ADR: AssetKind.DEPOSITARY_RECEIPT,
  GDR: AssetKind.DEPOSITARY_RECEIPT,
  NVDR: AssetKind.DEPOSITARY_RECEIPT,
  "Foreign Sh.": AssetKind.DEPOSITARY_RECEIPT,
  "NY Reg Shrs": AssetKind.DEPOSITARY_RECEIPT,
  REIT: AssetKind.REIT,
  "Closed-End Fund": AssetKind.CLOSED_END_FUND,
  MLP: AssetKind.PARTNERSHIP,
  "Ltd Part": AssetKind.PARTNERSHIP,
  "Royalty Trst": AssetKind.PARTNERSHIP,
  Unit: AssetKind.UNIT,
  "Equity WRT": AssetKind.WARRANT,
  Right: AssetKind.RIGHT,
}

/**
 * Traitement appliqué à chaque nature d'instrument.
 *
 *   * `FULL` — analyse fondamentale complète.
 *   * `PRICE_ONLY` — cours et métriques de prix. C'est le cas des ETF :
 *     `profile2` leur renvoie un objet vide et `metric` ne retourne que
 *     19 champs de prix. Dépenser neuf appels par ETF serait du gaspillage.
 *   * `EXCLUDED` — warrants, droits, units : aucune entreprise derrière.
 *
 * Les instruments de type inconnu partent en `PRICE_ONLY` et sont promus
 * automatiquement en `FULL` si leurs métriques se révèlent fournies
 * (cf. `shouldPromoteTier`). Mieux vaut un titre promu après un appel qu'un
 * titre durablement sous-enrichi.
 */
const ASSET_KIND_TO_TIER: Readonly<Record<AssetKind, EnrichmentTier>> = {
  [AssetKind.STOCK]: EnrichmentTier.FULL,
  [AssetKind.DEPOSITARY_RECEIPT]: EnrichmentTier.FULL,
  [AssetKind.REIT]: EnrichmentTier.FULL,
  [AssetKind.PARTNERSHIP]: EnrichmentTier.FULL,
  [AssetKind.CLOSED_END_FUND]: EnrichmentTier.FULL,
  [AssetKind.ETP]: EnrichmentTier.PRICE_ONLY,
  [AssetKind.UNKNOWN]: EnrichmentTier.PRICE_ONLY,
  [AssetKind.WARRANT]: EnrichmentTier.EXCLUDED,
  [AssetKind.RIGHT]: EnrichmentTier.EXCLUDED,
  [AssetKind.UNIT]: EnrichmentTier.EXCLUDED,
}

/**
 * Nombre de métriques au-delà duquel un titre `PRICE_ONLY` est promu en
 * `FULL`. Mesuré : un ETF plafonne à 19 métriques (uniquement du prix), une
 * société même microscopique en expose davantage dès qu'elle publie des
 * comptes.
 */
export const TIER_PROMOTION_METRIC_THRESHOLD = 24

/** Jeux de données récupérés pour chaque niveau d'enrichissement. */
const TIER_DATASETS: Readonly<Record<EnrichmentTier, readonly Dataset[]>> = {
  [EnrichmentTier.FULL]: [
    Dataset.PROFILE,
    Dataset.FUNDAMENTALS,
    Dataset.QUOTE,
    Dataset.RECOMMENDATIONS,
    Dataset.EARNINGS_SURPRISES,
    Dataset.INSIDER_TRANSACTIONS,
    Dataset.INSIDER_SENTIMENT,
    Dataset.FILINGS,
    Dataset.PEERS,
  ],
  [EnrichmentTier.PRICE_ONLY]: [Dataset.FUNDAMENTALS, Dataset.QUOTE],
  [EnrichmentTier.EXCLUDED]: [],
}

/**
 * Places de cotation américaines, seul périmètre réellement couvert par
 * l'offre gratuite : les autres marchés répondent 401 ou 403, y compris sur
 * la liste de symboles (vérifié sur Euronext Paris et XETRA).
 *
 * Finnhub ne publie pas ces métadonnées en gratuit : elles sont donc
 * déclarées ici, et la table `exchanges` en est l'image.
 */
export const US_EXCHANGES = [
  { mic: "XNAS", name: "Nasdaq", country: "US", currency: "USD", timezone: "America/New_York", isListed: true },
  { mic: "XNYS", name: "New York Stock Exchange", country: "US", currency: "USD", timezone: "America/New_York", isListed: true },
  { mic: "ARCX", name: "NYSE Arca", country: "US", currency: "USD", timezone: "America/New_York", isListed: true },
  { mic: "BATS", name: "Cboe BZX", country: "US", currency: "USD", timezone: "America/New_York", isListed: true },
  { mic: "XASE", name: "NYSE American", country: "US", currency: "USD", timezone: "America/New_York", isListed: true },
  { mic: "IEXG", name: "IEX", country: "US", currency: "USD", timezone: "America/New_York", isListed: true },
  { mic: "TXSE", name: "Texas Stock Exchange", country: "US", currency: "USD", timezone: "America/New_York", isListed: true },
  { mic: "OOTC", name: "OTC (gré à gré)", country: "US", currency: "USD", timezone: "America/New_York", isListed: false },
] as const

/** MIC des places considérées comme cotées (hors gré à gré). */
export const LISTED_MICS: ReadonlySet<string> = new Set(
  US_EXCHANGES.filter((exchange) => exchange.isListed).map((exchange) => exchange.mic)
)

/** Code de place utilisé par le fournisseur pour les horaires et jours fériés. */
export const PRIMARY_EXCHANGE_CODE = "US"

/** Fuseau de référence des séances américaines. */
export const MARKET_TIMEZONE = "America/New_York"

// ---------------------------------------------------------------------------
// Configuration assemblée
// ---------------------------------------------------------------------------

export type MarketDataConfig = ReturnType<typeof buildConfig>

function buildConfig() {
  return {
    provider: {
      name: "finnhub",
      baseUrl: envString("FINNHUB_BASE_URL", "https://finnhub.io/api/v1"),
      apiKey: process.env.FINNHUB_API_KEY ?? "",
      /** Délai d'attente d'un appel unitaire. */
      timeoutMs: envInt("MARKET_DATA_REQUEST_TIMEOUT_MS", 20_000),
      /** Tentatives supplémentaires sur erreur réessayable. */
      maxRetries: envInt("MARKET_DATA_MAX_RETRIES", 2),
      retryBaseDelayMs: envInt("MARKET_DATA_RETRY_BASE_DELAY_MS", 750),
    },

    quota: {
      /** Limite annoncée par le fournisseur (`x-ratelimit-limit: 60`). */
      limitPerMinute: envInt("MARKET_DATA_QUOTA_LIMIT", 60),
      /**
       * Plafond que le service s'impose, sous la limite réelle : une marge
       * absorbe les appels concurrents et les horloges désynchronisées.
       */
      safetyCap: envInt("MARKET_DATA_QUOTA_SAFETY_CAP", 55),
      /**
       * Réserve laissée libre pour l'agent et l'interface. La synchronisation
       * de fond ne peut jamais entamer ces créneaux : c'est ce qui garantit
       * qu'une demande prioritaire trouve toujours du quota disponible.
       */
      priorityHeadroom: envInt("MARKET_DATA_QUOTA_PRIORITY_HEADROOM", 12),
      /**
       * Durée pendant laquelle une demande prioritaire suspend la
       * synchronisation. Relevée à chaque nouvelle demande : l'enrichissement
       * ne reprend qu'une fois l'agent silencieux.
       */
      syncPauseMs: envInt("MARKET_DATA_SYNC_PAUSE_MS", 2_000),
      /** Attente maximale d'un créneau de quota avant abandon. */
      waitTimeoutMs: envInt("MARKET_DATA_QUOTA_WAIT_TIMEOUT_MS", 15_000),
      /** Pas d'attente entre deux tentatives de réservation. */
      pollIntervalMs: envInt("MARKET_DATA_QUOTA_POLL_INTERVAL_MS", 200),
    },

    ttl: {
      symbol: resolveTtl(SYMBOL_TTL_DEFAULTS),
      global: resolveTtl(GLOBAL_TTL_DEFAULTS),
    },

    universe: {
      /** Enrichir aussi les titres de gré à gré. Désactivé : 17 615 symboles
       * pour une qualité de données très inégale. */
      includeOtc: envBool("MARKET_DATA_INCLUDE_OTC", false),
      tierByAssetKind: ASSET_KIND_TO_TIER,
      datasetsByTier: TIER_DATASETS,
    },

    sync: {
      /** Nombre de symboles traités par lot entre deux points de reprise. */
      batchSize: envInt("MARKET_DATA_SYNC_BATCH_SIZE", 25),
      /** Pause de la boucle quand il n'y a plus rien à rafraîchir. */
      idleDelayMs: envInt("MARKET_DATA_SYNC_IDLE_DELAY_MS", 30_000),
      /** Tentatives avant de mettre un couple symbole/jeu de côté. */
      maxAttempts: envInt("MARKET_DATA_SYNC_MAX_ATTEMPTS", 4),
      /** Report appliqué après un échec technique, en secondes. */
      errorBackoffSeconds: envInt("MARKET_DATA_SYNC_ERROR_BACKOFF_SECONDS", 6 * HOUR),
      /** Report appliqué à un jeu réservé aux offres payantes, en secondes. */
      premiumBackoffSeconds: envInt("MARKET_DATA_SYNC_PREMIUM_BACKOFF_SECONDS", 30 * DAY),
      /** Fenêtre glissante du calendrier de résultats, en jours. */
      earningsCalendarDaysAhead: envInt("MARKET_DATA_EARNINGS_DAYS_AHEAD", 30),
      earningsCalendarDaysBack: envInt("MARKET_DATA_EARNINGS_DAYS_BACK", 7),
      ipoCalendarDaysAhead: envInt("MARKET_DATA_IPO_DAYS_AHEAD", 30),
      ipoCalendarDaysBack: envInt("MARKET_DATA_IPO_DAYS_BACK", 30),
    },

    news: {
      /** Profondeur par défaut d'une demande d'actualités d'entreprise. */
      defaultLookbackDays: envInt("MARKET_DATA_NEWS_LOOKBACK_DAYS", 14),
      /**
       * Profondeur maximale autorisée. L'offre gratuite donne un an
       * d'historique d'actualités d'entreprise.
       */
      maxLookbackDays: envInt("MARKET_DATA_NEWS_MAX_LOOKBACK_DAYS", 365),
      generalCategory: envString("MARKET_DATA_NEWS_CATEGORY", "general"),
    },

    retention: {
      /**
       * Purge du journal d'appels. Le monitoring raisonne sur les dernières
       * heures ; conserver plus n'apporte rien et fait grossir la table.
       */
      apiCallDays: envInt("MARKET_DATA_RETENTION_API_CALL_DAYS", 14),
      quotaWindowDays: envInt("MARKET_DATA_RETENTION_QUOTA_WINDOW_DAYS", 7),
      /**
       * Conservation des articles. Les conditions d'utilisation de Finnhub
       * interdisent la redistribution et imposent la suppression des données
       * à la fin de l'accès : cette fenêtre borne l'accumulation.
       */
      newsDays: envInt("MARKET_DATA_RETENTION_NEWS_DAYS", 180),
    },

    screener: {
      defaultLimit: envInt("MARKET_DATA_SCREENER_DEFAULT_LIMIT", 50),
      maxLimit: envInt("MARKET_DATA_SCREENER_MAX_LIMIT", 500),
    },
  }
}

let cached: MarketDataConfig | null = null

/**
 * Configuration du service. Mise en cache après la première lecture : les
 * variables d'environnement ne changent pas en cours d'exécution.
 */
export function getConfig(): MarketDataConfig {
  cached ??= buildConfig()
  return cached
}

/** Réinitialise le cache de configuration. Réservé aux tests. */
export function resetConfigCache(): void {
  cached = null
}

/** TTL d'un jeu de données rattaché à un symbole, en secondes. */
export function ttlForDataset(dataset: Dataset): number {
  return getConfig().ttl.symbol[dataset]
}

/** TTL d'un jeu de données global, en secondes. */
export function ttlForGlobalDataset(dataset: GlobalDataset): number {
  return getConfig().ttl.global[dataset]
}

/** Nature d'instrument déduite du libellé brut du fournisseur. */
export function assetKindFromRawType(rawType: string | null | undefined): AssetKind {
  if (!rawType) return AssetKind.UNKNOWN
  return RAW_TYPE_TO_ASSET_KIND[rawType] ?? AssetKind.UNKNOWN
}

/**
 * Niveau d'enrichissement d'un symbole.
 *
 * Le gré à gré est écarté quelle que soit la nature de l'instrument : les
 * fondamentaux y sont trop lacunaires pour justifier la dépense de quota.
 */
export function enrichmentTierFor(assetKind: AssetKind, isListed: boolean): EnrichmentTier {
  if (!isListed && !getConfig().universe.includeOtc) return EnrichmentTier.EXCLUDED
  return getConfig().universe.tierByAssetKind[assetKind]
}

/** Jeux de données à récupérer pour un niveau d'enrichissement. */
export function datasetsForTier(tier: EnrichmentTier): readonly Dataset[] {
  return getConfig().universe.datasetsByTier[tier]
}

/**
 * Un titre classé `PRICE_ONLY` dont les métriques sont fournies est en
 * réalité une société : il mérite l'enrichissement complet.
 */
export function shouldPromoteTier(tier: EnrichmentTier, metricCount: number): boolean {
  return tier === EnrichmentTier.PRICE_ONLY && metricCount >= TIER_PROMOTION_METRIC_THRESHOLD
}
