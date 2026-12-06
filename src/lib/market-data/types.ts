/**
 * Contrat de données du service `market-data`.
 *
 * Règle non négociable du service : **aucune donnée ne sort sans sa
 * provenance et son âge**. C'est le rôle de `Sourced<T>`, qui accompagne
 * chaque valeur retournée par la façade. Un consommateur — l'interface
 * d'Aurion comme l'agent de trading — peut donc toujours répondre à trois
 * questions avant d'agir : d'où vient cette donnée, de quand date-t-elle, et
 * est-elle encore valable ?
 *
 * Le second principe est la distinction, exigée par le cadrage, entre trois
 * situations que la plupart des clients d'API confondent :
 *
 *   * `available` + valeur `null` — la donnée existe, la valeur est absente
 *     pour ce titre (une société sans dette n'a pas de ratio d'endettement) ;
 *   * `empty` — le fournisseur ne connaît pas ce titre sur ce jeu de données
 *     (les ETF n'ont pas de profil d'entreprise) ;
 *   * `premium` — l'endpoint existe mais l'offre gratuite n'y donne pas
 *     accès. Ce n'est ni une panne, ni une absence de donnée.
 *
 * Les confondre conduirait l'agent à interpréter une limitation d'abonnement
 * comme un signal de marché.
 */

/** Disponibilité d'un jeu de données pour un titre donné. */
export type Availability =
  /** Donnée obtenue. Les champs nuls sont alors des absences réelles. */
  | "available"
  /** Le fournisseur n'a rien pour ce titre sur ce jeu de données. */
  | "empty"
  /** Endpoint réservé aux offres payantes — jamais récupérable en gratuit. */
  | "premium"
  /** Symbole inconnu du fournisseur. */
  | "not_found"
  /** Dernière tentative en échec technique. */
  | "error"
  /** Jamais tenté. */
  | "pending"

/** Provenance immédiate de la valeur retournée. */
export type DataOrigin =
  /** Lue dans la base locale. */
  | "database"
  /** Récupérée à l'instant chez le fournisseur. */
  | "provider"
  /** Aucune donnée disponible : la valeur retournée est nulle ou vide. */
  | "none"

/**
 * Fraîcheur relative au TTL du jeu de données.
 *
 * `stale` signale une donnée périmée mais servie quand même — typiquement
 * parce que le quota est saturé. C'est un choix assumé : mieux vaut une
 * donnée datée et annoncée comme telle qu'une erreur opaque.
 */
export type Freshness = "fresh" | "stale" | "missing"

/** Métadonnées de provenance attachées à toute donnée servie. */
export type SourceMeta = {
  /** Fournisseur d'origine (`finnhub`). */
  source: string
  /** Endpoint d'origine, pour la traçabilité et le monitoring. */
  endpoint: string | null
  origin: DataOrigin
  availability: Availability
  /** Date de l'appel au fournisseur. Jamais la date de la donnée. */
  fetchedAt: Date | null
  /**
   * Date à laquelle la donnée se rapporte, quand elle diffère de
   * `fetchedAt` : horodatage d'un cours, date d'une séance, période d'une
   * publication. Nulle quand la notion n'a pas de sens pour ce jeu.
   */
  dataAt: Date | null
  /** Âge de la donnée, en secondes, depuis `fetchedAt`. */
  ageSeconds: number | null
  ttlSeconds: number
  expiresAt: Date | null
  freshness: Freshness
  /** Raccourci de `freshness === "stale"`. */
  stale: boolean
  /**
   * Précisions destinées à être affichées ou journalisées — par exemple
   * « cours de clôture, marché fermé depuis 14 h ».
   */
  notes: string[]
}

/** Donnée accompagnée de sa provenance. */
export type Sourced<T> = {
  data: T
  meta: SourceMeta
}

/** Liste paginée accompagnée de sa provenance. */
export type SourcedPage<T> = Sourced<T[]> & {
  page: PageInfo
}

export type PageInfo = {
  /** Nombre total de lignes correspondant au filtre, avant pagination. */
  total: number
  limit: number
  offset: number
  /** Curseur à repasser pour la page suivante, `null` en fin de liste. */
  nextCursor: string | null
}

/**
 * État d'un champ, pour les consommateurs qui ont besoin de la nuance au
 * niveau du champ et pas seulement du jeu de données.
 */
export type FieldState = "value" | "null" | "unavailable" | "premium"

/**
 * Qualifie une valeur nulle à la lumière de la disponibilité de son jeu.
 *
 * Une valeur nulle ne veut pas dire la même chose selon que le jeu de
 * données a été récupéré, est vide chez le fournisseur ou relève d'une offre
 * payante.
 */
export function resolveFieldState(value: unknown, availability: Availability): FieldState {
  if (value !== null && value !== undefined) return "value"
  switch (availability) {
    case "available":
      return "null"
    case "premium":
      return "premium"
    default:
      return "unavailable"
  }
}

/** Priorité d'une demande, qui décide de l'accès au quota. */
export type RequestPriority = "agent" | "interactive" | "sync"

/**
 * Politique de récupération d'une demande de lecture.
 *
 *   * `cache-first` — sert la base si la donnée n'est pas périmée, sinon
 *     appelle le fournisseur. Comportement par défaut.
 *   * `cache-only` — ne consomme jamais de quota ; sert ce qui existe.
 *   * `force-refresh` — court-circuite le TTL et rafraîchit immédiatement.
 *     C'est le mode qu'utilise l'agent quand il veut une donnée à jour.
 */
export type FetchPolicy = "cache-first" | "cache-only" | "force-refresh"

/** Options communes à toutes les lectures de la façade. */
export type ReadOptions = {
  policy?: FetchPolicy
  priority?: RequestPriority
  /**
   * Délai d'attente maximal d'un rafraîchissement synchrone. Au-delà, la
   * donnée en base est servie, marquée périmée. `0` rend l'attente infinie
   * jusqu'au timeout réseau du fournisseur.
   */
  timeoutMs?: number
}

/** Identité d'un titre, telle que la façade la renvoie partout. */
export type SymbolIdentity = {
  symbol: string
  displaySymbol: string | null
  description: string | null
  assetKind: string
  mic: string | null
  currency: string | null
  isListed: boolean
}
