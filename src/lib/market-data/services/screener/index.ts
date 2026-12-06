/**
 * Moteur de screening.
 *
 * Il ne travaille **que** sur la base locale : aucune requête de screening ne
 * consomme de quota, et un filtre peut donc balayer les 13 539 titres cotés
 * sans arbitrage. C'est tout l'intérêt d'avoir constitué la base en amont.
 *
 * La requête est construite en SQL à la main plutôt qu'avec le constructeur
 * de Prisma, pour trois raisons précises :
 *
 *   * les conditions sont combinables à profondeur arbitraire (ET/OU
 *     imbriqués), ce qu'une arborescence `where` typée n'exprime pas bien ;
 *   * le classement pondéré a besoin de `PERCENT_RANK()`, une fonction de
 *     fenêtrage que Prisma n'expose pas ;
 *   * le tri doit placer explicitement les valeurs nulles, MariaDB n'ayant
 *     pas `NULLS LAST`.
 *
 * La sécurité ne repose pas sur l'échappement mais sur la **fermeture du
 * vocabulaire** : seuls les champs déclarés dans `fields.ts` peuvent devenir
 * une colonne, et toutes les valeurs passent par des paramètres liés. Aucune
 * chaîne venue de l'appelant n'entre dans la requête.
 *
 * Deux comportements à connaître avant d'interpréter un résultat :
 *
 *   * **Un filtre sur une métrique exclut les titres qui ne l'ont pas.**
 *     `peTtm < 15` ne renvoie pas les sociétés sans PER connu — c'est la
 *     sémantique SQL, et c'est le plus souvent ce qu'on veut. `includeNulls`
 *     permet de les réintégrer explicitement.
 *   * **Le classement pondéré note les valeurs manquantes à zéro.** Un titre
 *     sans ROE ne peut pas être premier d'un classement qui valorise le ROE.
 */

import { prisma } from "@/lib/db/client"
import { getConfig } from "@/lib/market-data/config"
import { MarketDataError } from "@/lib/market-data/errors"
import { buildMeta } from "@/lib/market-data/freshness"
import {
  SCREENER_FIELDS,
  fieldDefinition,
  isScreenerField,
  type ScreenerField,
} from "@/lib/market-data/services/screener/fields"
import type { SourcedPage } from "@/lib/market-data/types"

export { describeFields, SCREENER_FIELDS, type ScreenerField } from "@/lib/market-data/services/screener/fields"

// ---------------------------------------------------------------------------
// Vocabulaire des requêtes
// ---------------------------------------------------------------------------

export type ScreenerOperator =
  | "eq"
  | "ne"
  | "lt"
  | "lte"
  | "gt"
  | "gte"
  | "between"
  | "in"
  | "notIn"
  | "isNull"
  | "isNotNull"
  | "contains"
  | "startsWith"

export type ScreenerFilter = {
  field: ScreenerField
  operator: ScreenerOperator
  /** Valeur, paire de bornes pour `between`, liste pour `in`/`notIn`. */
  value?: string | number | boolean | null | (string | number)[]
  /**
   * Réintègre les titres dont le champ est nul. Par défaut, un filtre de
   * comparaison les exclut — conformément à la sémantique SQL.
   */
  includeNulls?: boolean
}

/** Groupe de conditions, combinables en profondeur. */
export type ScreenerGroup = {
  match: "all" | "any"
  conditions: ScreenerCondition[]
}

export type ScreenerCondition = ScreenerFilter | ScreenerGroup

export type ScreenerSort = {
  field: ScreenerField
  direction?: "asc" | "desc"
  /** Placement des valeurs nulles. `last` par défaut. */
  nulls?: "first" | "last"
}

/** Critère pondéré du classement composite. */
export type ScreenerRankWeight = {
  field: ScreenerField
  /** Poids relatif. Les poids sont normalisés entre eux. */
  weight: number
  /** `desc` = « plus c'est élevé, mieux c'est » (défaut). */
  direction?: "asc" | "desc"
}

export type ScreenerQuery = {
  /** Conditions racines, combinées selon `match`. */
  conditions?: ScreenerCondition[]
  match?: "all" | "any"
  /** Champs à renvoyer, en plus de l'identité. */
  select?: ScreenerField[]
  sort?: ScreenerSort[]
  /**
   * Classement pondéré. Chaque critère est transformé en centile sur
   * l'ensemble filtré, puis les centiles sont combinés selon les poids. Quand
   * il est présent, il prend le pas sur `sort`.
   */
  rank?: ScreenerRankWeight[]
  limit?: number
  offset?: number
  /** Curseur renvoyé par une page précédente. Prend le pas sur `offset`. */
  cursor?: string
  /**
   * Fraîcheur maximale exigée, par jeu de données. Exprimée en secondes,
   * elle s'applique à la date de récupération de la donnée.
   */
  maxAge?: Partial<Record<"fundamentals" | "quote" | "profile" | "recommendations", number>>
  /** Complétude minimale des fondamentaux (nombre de métriques non nulles). */
  minMetricCount?: number
  /** Inclure les titres de gré à gré. `false` par défaut. */
  includeOtc?: boolean
  /** Inclure les instruments écartés de l'enrichissement. `false` par défaut. */
  includeExcluded?: boolean
}

export type ScreenerRow = {
  symbol: string
  description: string | null
  assetKind: string
  exchange: string | null
  currency: string | null
  /** Valeurs des champs demandés, aux unités déclarées dans le registre. */
  values: Record<string, number | string | boolean | Date | null>
  /** Score du classement pondéré, entre 0 et 1. `null` sans classement. */
  rankScore: number | null
}

// ---------------------------------------------------------------------------
// Jointures
// ---------------------------------------------------------------------------

/**
 * Socle de la requête.
 *
 * Toutes les jointures sont externes : un titre sans fondamentaux doit rester
 * visible, ne serait-ce que pour pouvoir le filtrer sur sa disponibilité.
 */
const FROM_CLAUSE = `
  FROM symbols s
  LEFT JOIN company_profiles p ON p.symbol_id = s.id
  LEFT JOIN fundamentals f ON f.symbol_id = s.id
  LEFT JOIN latest_quotes q ON q.symbol_id = s.id
  LEFT JOIN recommendation_summaries r ON r.symbol_id = s.id
  LEFT JOIN earnings_summaries e ON e.symbol_id = s.id
  LEFT JOIN insider_summaries i ON i.symbol_id = s.id
  LEFT JOIN data_coverage dcf ON dcf.symbol_id = s.id AND dcf.dataset = 'FUNDAMENTALS'
  LEFT JOIN data_coverage dcq ON dcq.symbol_id = s.id AND dcq.dataset = 'QUOTE'
  LEFT JOIN data_coverage dcp ON dcp.symbol_id = s.id AND dcp.dataset = 'PROFILE'
  LEFT JOIN data_coverage dcr ON dcr.symbol_id = s.id AND dcr.dataset = 'RECOMMENDATIONS'
`

const DEFAULT_SELECT: ScreenerField[] = [
  "marketCapMillions",
  "industry",
  "price",
  "changeRatio",
  "peTtm",
  "pbQuarterly",
  "evEbitdaTtm",
  "netMarginTtm",
  "roeTtm",
  "revenueGrowthTtmYoy",
  "epsGrowthTtmYoy",
  "totalDebtToEquityQuarterly",
  "dividendYieldTtm",
  "beta",
  "priceReturn52W",
  "priceReturnYtd",
  "analystConsensusScore",
  "metricCount",
  "fundamentalsAgeSeconds",
  "quoteAgeSeconds",
  "fundamentalsStatus",
]

const MAX_AGE_DATASETS = {
  fundamentals: "f.fetched_at",
  quote: "q.fetched_at",
  profile: "p.fetched_at",
  recommendations: "r.fetched_at",
} as const

// ---------------------------------------------------------------------------
// Construction
// ---------------------------------------------------------------------------

type Fragment = { sql: string; params: unknown[] }

function columnOf(field: ScreenerField): string {
  if (!isScreenerField(field)) {
    throw new MarketDataError("bad_request", `Champ de screener inconnu : « ${String(field)} »`)
  }
  return fieldDefinition(field).column
}

/** Traduit un filtre unitaire en fragment SQL paramétré. */
function buildFilter(filter: ScreenerFilter): Fragment {
  const column = columnOf(filter.field)
  const { operator, value } = filter

  const comparison = (sql: string, params: unknown[]): Fragment =>
    filter.includeNulls
      ? { sql: `(${sql} OR ${column} IS NULL)`, params }
      : { sql: `(${sql})`, params }

  switch (operator) {
    case "eq":
      return comparison(`${column} = ?`, [requireScalar(filter)])
    case "ne":
      return comparison(`${column} <> ?`, [requireScalar(filter)])
    case "lt":
      return comparison(`${column} < ?`, [requireScalar(filter)])
    case "lte":
      return comparison(`${column} <= ?`, [requireScalar(filter)])
    case "gt":
      return comparison(`${column} > ?`, [requireScalar(filter)])
    case "gte":
      return comparison(`${column} >= ?`, [requireScalar(filter)])
    case "between": {
      if (!Array.isArray(value) || value.length !== 2) {
        throw new MarketDataError(
          "bad_request",
          `L'opérateur « between » attend deux bornes pour le champ « ${filter.field} »`
        )
      }
      return comparison(`${column} BETWEEN ? AND ?`, [value[0], value[1]])
    }
    case "in":
    case "notIn": {
      if (!Array.isArray(value) || value.length === 0) {
        throw new MarketDataError(
          "bad_request",
          `L'opérateur « ${operator} » attend une liste non vide pour le champ « ${filter.field} »`
        )
      }
      const placeholders = value.map(() => "?").join(", ")
      const keyword = operator === "in" ? "IN" : "NOT IN"
      return comparison(`${column} ${keyword} (${placeholders})`, [...value])
    }
    case "isNull":
      return { sql: `(${column} IS NULL)`, params: [] }
    case "isNotNull":
      return { sql: `(${column} IS NOT NULL)`, params: [] }
    case "contains":
      return comparison(`${column} LIKE CONCAT('%', ?, '%')`, [String(requireScalar(filter))])
    case "startsWith":
      return comparison(`${column} LIKE CONCAT(?, '%')`, [String(requireScalar(filter))])
    default:
      throw new MarketDataError("bad_request", `Opérateur inconnu : « ${String(operator)} »`)
  }
}

function requireScalar(filter: ScreenerFilter): string | number | boolean {
  const { value } = filter
  if (value === null || value === undefined || Array.isArray(value)) {
    throw new MarketDataError(
      "bad_request",
      `L'opérateur « ${filter.operator} » attend une valeur simple pour le champ « ${filter.field} »`
    )
  }
  return value
}

function isGroup(condition: ScreenerCondition): condition is ScreenerGroup {
  return "conditions" in condition
}

/** Assemble récursivement un arbre de conditions. */
function buildConditions(conditions: readonly ScreenerCondition[], match: "all" | "any"): Fragment | null {
  const fragments = conditions.map((condition) =>
    isGroup(condition) ? buildConditions(condition.conditions, condition.match) : buildFilter(condition)
  )
  const kept = fragments.filter((fragment): fragment is Fragment => fragment !== null)
  if (kept.length === 0) return null

  const joiner = match === "any" ? " OR " : " AND "
  return {
    sql: `(${kept.map((fragment) => fragment.sql).join(joiner)})`,
    params: kept.flatMap((fragment) => fragment.params),
  }
}

/** Clause `WHERE` complète, garde-fous d'univers compris. */
function buildWhere(query: ScreenerQuery): Fragment {
  const parts: string[] = ["s.active = TRUE"]
  const params: unknown[] = []

  if (!query.includeOtc) parts.push("s.is_listed = TRUE")
  if (!query.includeExcluded) parts.push("s.enrichment_tier <> 'EXCLUDED'")

  if (query.minMetricCount !== undefined) {
    parts.push("f.metric_count >= ?")
    params.push(query.minMetricCount)
  }

  for (const [dataset, column] of Object.entries(MAX_AGE_DATASETS)) {
    const maxAge = query.maxAge?.[dataset as keyof typeof MAX_AGE_DATASETS]
    if (maxAge === undefined) continue
    // Fraîcheur exprimée par rapport à la date de récupération : un jeu
    // jamais récupéré (`NULL`) est exclu, ce qui est bien l'intention.
    parts.push(`TIMESTAMPDIFF(SECOND, ${column}, UTC_TIMESTAMP(3)) <= ?`)
    params.push(maxAge)
  }

  const tree = buildConditions(query.conditions ?? [], query.match ?? "all")
  if (tree) {
    parts.push(tree.sql)
    params.push(...tree.params)
  }

  return { sql: parts.join(" AND "), params }
}

/** Clause `ORDER BY`, avec placement explicite des valeurs nulles. */
function buildOrderBy(sorts: readonly ScreenerSort[]): string {
  if (sorts.length === 0) return "(p.market_cap_millions IS NULL) ASC, p.market_cap_millions DESC, s.symbol ASC"

  const clauses = sorts.flatMap((sort) => {
    const column = columnOf(sort.field)
    const direction = sort.direction === "asc" ? "ASC" : "DESC"
    // MariaDB n'a pas `NULLS LAST` : on trie d'abord sur la nullité.
    const nullsFirst = sort.nulls === "first"
    return [`(${column} IS NULL) ${nullsFirst ? "DESC" : "ASC"}`, `${column} ${direction}`]
  })

  // Dernier critère stable : sans lui, deux pages successives peuvent
  // réordonner des lignes à valeurs égales et en omettre.
  clauses.push("s.symbol ASC")
  return clauses.join(", ")
}

/**
 * Même tri, mais exprimé sur les alias de la sous-requête.
 *
 * Le classement pondéré encapsule la sélection : à l'extérieur, les colonnes
 * d'origine n'existent plus, seuls leurs alias sont visibles. Les champs
 * triés sont donc ajoutés à la projection avant d'arriver ici.
 */
function buildOrderByOnAliases(sorts: readonly ScreenerSort[]): string {
  const clauses = sorts.flatMap((sort) => {
    const alias = `\`${sort.field}\``
    const direction = sort.direction === "asc" ? "ASC" : "DESC"
    const nullsFirst = sort.nulls === "first"
    return [`(${alias} IS NULL) ${nullsFirst ? "DESC" : "ASC"}`, `${alias} ${direction}`]
  })
  clauses.push("`symbol` ASC")
  return clauses.join(", ")
}

// ---------------------------------------------------------------------------
// Exécution
// ---------------------------------------------------------------------------

/**
 * Compile une requête en SQL, sans l'exécuter.
 *
 * Exposé pour deux usages : les tests, qui vérifient la traduction des
 * opérateurs et la fermeture du vocabulaire sans base de données, et le
 * diagnostic, quand une sélection renvoie un résultat inattendu et qu'il faut
 * lire la condition réellement appliquée.
 */
export function compileScreenerQuery(query: ScreenerQuery = {}): {
  where: string
  params: unknown[]
  orderBy: string
} {
  const where = buildWhere(query)
  return { where: where.sql, params: where.params, orderBy: buildOrderBy(query.sort ?? []) }
}

export type ScreenerResult = SourcedPage<ScreenerRow> & {
  /** Requête effectivement appliquée, normalisée. */
  applied: {
    conditionCount: number
    select: ScreenerField[]
    sort: ScreenerSort[]
    rank: ScreenerRankWeight[] | null
    limit: number
    offset: number
  }
}

/**
 * Exécute une requête de screening.
 *
 * Deux requêtes SQL : un comptage sur le même filtre, puis la page demandée.
 * Le comptage est indispensable pour que l'appelant sache si sa sélection
 * porte sur douze titres ou sur quatre mille.
 */
export async function runScreener(query: ScreenerQuery = {}): Promise<ScreenerResult> {
  const config = getConfig()
  const limit = Math.min(Math.max(query.limit ?? config.screener.defaultLimit, 1), config.screener.maxLimit)
  const offset = decodeCursor(query.cursor) ?? Math.max(query.offset ?? 0, 0)

  const sorts = query.sort ?? []
  // Les champs triés et pondérés doivent figurer dans la projection : le
  // classement encapsule la requête, et un alias absent de la sous-requête
  // ne peut pas servir au tri extérieur.
  const select = dedupe([
    ...(query.select ?? DEFAULT_SELECT),
    ...sorts.map((sort) => sort.field),
    ...(query.rank ?? []).map((entry) => entry.field),
  ])
  const where = buildWhere(query)

  const total = await countMatches(where)

  const selectList = [
    "s.symbol AS `symbol`",
    "s.description AS `description`",
    "s.asset_kind AS `assetKind`",
    "s.mic AS `exchange`",
    "s.currency AS `currency`",
    ...select.map((field) => `${columnOf(field)} AS \`${field}\``),
  ]

  const rows =
    query.rank && query.rank.length > 0
      ? await executeRanked(query.rank, selectList, where, sorts, limit, offset)
      : await executePlain(selectList, where, sorts, limit, offset)

  const data: ScreenerRow[] = rows.map((row) => {
    const { symbol, description, assetKind, exchange, currency, rank_score, ...values } = row
    return {
      symbol: String(symbol),
      description: description === null ? null : String(description),
      assetKind: String(assetKind),
      exchange: exchange === null ? null : String(exchange),
      currency: currency === null ? null : String(currency),
      values: normalizeValues(values),
      rankScore: rank_score === undefined || rank_score === null ? null : Number(rank_score),
    }
  })

  const freshest = await prisma.fundamentals.aggregate({ _max: { fetchedAt: true } })

  return {
    data,
    page: {
      total,
      limit,
      offset,
      nextCursor: offset + data.length < total ? encodeCursor(offset + limit) : null,
    },
    applied: {
      conditionCount: countConditions(query.conditions ?? []),
      select,
      sort: sorts,
      rank: query.rank ?? null,
      limit,
      offset,
    },
    meta: buildMeta({
      endpoint: null,
      origin: "database",
      availability: "available",
      // La fraîcheur d'un screening est celle de la base interrogée : la
      // requête elle-même ne consomme aucun appel au fournisseur.
      fetchedAt: freshest._max.fetchedAt ?? null,
      ttlSeconds: config.ttl.symbol.FUNDAMENTALS,
      notes: [
        "Screening exécuté exclusivement sur la base locale : aucun appel au fournisseur, aucun quota consommé.",
        "La fraîcheur indiquée est celle du jeu de fondamentaux le plus récemment mis à jour ; " +
          "la fraîcheur ligne par ligne est dans les champs `*AgeSeconds`.",
      ],
    }),
  }
}

async function countMatches(where: Fragment): Promise<number> {
  const rows = await prisma.$queryRawUnsafe<{ total: bigint | number }[]>(
    `SELECT COUNT(*) AS total ${FROM_CLAUSE} WHERE ${where.sql}`,
    ...where.params
  )
  return Number(rows[0]?.total ?? 0)
}

type RawRow = Record<string, unknown> & { rank_score?: unknown }

async function executePlain(
  selectList: readonly string[],
  where: Fragment,
  sorts: readonly ScreenerSort[],
  limit: number,
  offset: number
): Promise<RawRow[]> {
  const sql = `
    SELECT ${selectList.join(", ")}
    ${FROM_CLAUSE}
    WHERE ${where.sql}
    ORDER BY ${buildOrderBy(sorts)}
    LIMIT ? OFFSET ?
  `
  return prisma.$queryRawUnsafe<RawRow[]>(sql, ...where.params, limit, offset)
}

/**
 * Exécute une requête classée.
 *
 * Chaque critère devient un centile calculé sur l'ensemble filtré —
 * `PERCENT_RANK()` renvoie 0 pour la pire valeur et 1 pour la meilleure. Les
 * centiles sont ensuite combinés selon les poids, normalisés.
 *
 * Le classement se fait donc **relativement à la sélection** : les mêmes
 * titres comparés à un univers différent obtiennent un score différent. C'est
 * voulu — « les 10 % les mieux valorisés du secteur bancaire » n'a de sens
 * que par rapport au secteur bancaire.
 *
 * MariaDB classe les valeurs nulles en premier sur un tri ascendant : un
 * titre dont la métrique est absente obtient donc un centile proche de zéro
 * pour un critère « plus c'est élevé, mieux c'est ». Une donnée manquante ne
 * peut pas hisser un titre en tête de classement.
 */
async function executeRanked(
  weights: readonly ScreenerRankWeight[],
  selectList: readonly string[],
  where: Fragment,
  sorts: readonly ScreenerSort[],
  limit: number,
  offset: number
): Promise<RawRow[]> {
  const totalWeight = weights.reduce((sum, entry) => sum + Math.abs(entry.weight), 0)
  if (totalWeight === 0) {
    throw new MarketDataError("bad_request", "La somme des poids du classement ne peut pas être nulle")
  }

  const percentiles = weights.map((entry, index) => {
    const column = columnOf(entry.field)
    // `desc` = plus c'est élevé, mieux c'est → tri ascendant, pour que la
    // valeur la plus haute obtienne le centile le plus élevé.
    const order = entry.direction === "asc" ? "DESC" : "ASC"
    return `PERCENT_RANK() OVER (ORDER BY ${column} ${order}) AS \`pr_${index}\``
  })

  const scoreExpression = weights
    .map((entry, index) => `(${Math.abs(entry.weight) / totalWeight} * COALESCE(\`pr_${index}\`, 0))`)
    .join(" + ")

  const inner = `
    SELECT ${[...selectList, ...percentiles].join(", ")}
    ${FROM_CLAUSE}
    WHERE ${where.sql}
  `

  const sql = `
    SELECT t.*, (${scoreExpression}) AS rank_score
    FROM (${inner}) AS t
    ORDER BY rank_score DESC, ${buildOrderByOnAliases(sorts)}
    LIMIT ? OFFSET ?
  `

  return prisma.$queryRawUnsafe<RawRow[]>(sql, ...where.params, limit, offset)
}

// ---------------------------------------------------------------------------
// Utilitaires
// ---------------------------------------------------------------------------

/**
 * Normalise les valeurs renvoyées par le pilote.
 *
 * MariaDB renvoie les `DECIMAL` sous forme de chaînes et les `BIGINT` sous
 * forme de `bigint` : sans cette conversion, un tri côté client ou une
 * sérialisation JSON produirait des résultats incohérents.
 */
function normalizeValues(values: Record<string, unknown>): ScreenerRow["values"] {
  const normalized: ScreenerRow["values"] = {}

  for (const [key, value] of Object.entries(values)) {
    if (key.startsWith("pr_")) continue
    if (value === null || value === undefined) {
      normalized[key] = null
    } else if (typeof value === "bigint") {
      normalized[key] = Number(value)
    } else if (value instanceof Date) {
      normalized[key] = value
    } else if (typeof value === "string" && isNumericField(key)) {
      const parsed = Number(value)
      normalized[key] = Number.isFinite(parsed) ? parsed : value
    } else if (typeof value === "number" || typeof value === "boolean" || typeof value === "string") {
      normalized[key] = value
    } else {
      normalized[key] = String(value)
    }
  }

  return normalized
}

function isNumericField(key: string): boolean {
  if (!isScreenerField(key)) return false
  const type = SCREENER_FIELDS[key].type
  return type === "number" || type === "ratio" || type === "money" || type === "integer"
}

function dedupe(fields: ScreenerField[]): ScreenerField[] {
  return [...new Set(fields)]
}

function countConditions(conditions: readonly ScreenerCondition[]): number {
  return conditions.reduce(
    (total, condition) => total + (isGroup(condition) ? countConditions(condition.conditions) : 1),
    0
  )
}

/**
 * Curseur de pagination.
 *
 * Il encode le décalage, et non la dernière valeur triée : avec un classement
 * pondéré, la clé de tri est calculée sur l'ensemble filtré et n'existe pas
 * en base, donc aucune valeur de ligne ne peut servir de point de reprise.
 * Le curseur reste opaque pour l'appelant, qui n'a qu'à le repasser tel quel.
 */
function encodeCursor(offset: number): string {
  return Buffer.from(JSON.stringify({ o: offset }), "utf8").toString("base64url")
}

function decodeCursor(cursor: string | undefined): number | null {
  if (!cursor) return null
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"))
    if (parsed && typeof parsed === "object" && "o" in parsed) {
      const offset = Number((parsed as { o: unknown }).o)
      return Number.isFinite(offset) && offset >= 0 ? offset : null
    }
    return null
  } catch {
    throw new MarketDataError("bad_request", "Curseur de pagination illisible")
  }
}
