/**
 * Registre des champs du screener.
 *
 * Chaque champ filtrable, triable ou pondérable est déclaré ici avec sa
 * colonne SQL, son type, son unité et le jeu de données dont il provient.
 * Ce registre a trois usages, et c'est pour cela qu'il est unique :
 *
 *   * **Sécurité** — le moteur n'accepte que les champs déclarés. Les noms de
 *     colonnes ne viennent jamais de l'appelant, seules les valeurs passent
 *     par des paramètres liés. Aucune concaténation de requête à partir
 *     d'une entrée utilisateur n'est possible.
 *   * **Découvrabilité** — l'agent de trading peut lire ce registre
 *     (`describeFields()`) pour savoir ce qu'il peut demander, avec les
 *     unités exactes. Il n'a pas à devinner les noms.
 *   * **Honnêteté des unités** — `unit` dit si `0.27` veut dire 27 % ou
 *     0,27 fois. Sans cela, un filtre « marge nette > 20 » renverrait tout
 *     l'univers ou rien du tout.
 */

import { CoverageStatus, Dataset } from "@/generated/prisma/enums"

/** États de couverture, pour les champs de disponibilité. */
const COVERAGE_STATUS_VALUES = Object.values(CoverageStatus) as readonly string[]

export type FieldType = "number" | "ratio" | "money" | "integer" | "string" | "enum" | "date" | "boolean"

export type FieldDefinition = {
  /** Expression SQL, construite par le service — jamais par l'appelant. */
  column: string
  type: FieldType
  /** Unité, pour lever toute ambiguïté d'interprétation. */
  unit?: string
  label: string
  /** Jeu de données d'origine, pour les filtres de fraîcheur. */
  dataset?: Dataset
  /** Valeurs acceptées, pour les champs énumérés. */
  values?: readonly string[]
}

const RATIO = "ratio décimal (0.0432 = 4,32 %)"
const MULTIPLE = "multiple (fois)"
const MILLIONS = "millions, devise de cotation"
const CURRENCY = "devise de cotation"

/**
 * Tous les champs exploitables.
 *
 * Les quarante-cinq colonnes typées de `fundamentals` y sont, complétées par
 * l'identité du titre, son profil, son dernier cours, le consensus
 * d'analystes, les surprises de résultats, le sentiment d'initiés et les
 * indicateurs de fraîcheur et de complétude.
 */
export const SCREENER_FIELDS = {
  // — Identité -------------------------------------------------------------
  symbol: { column: "s.symbol", type: "string", label: "Ticker" },
  description: { column: "s.description", type: "string", label: "Raison sociale" },
  assetKind: {
    column: "s.asset_kind",
    type: "enum",
    label: "Nature de l'instrument",
    values: [
      "STOCK",
      "ETP",
      "DEPOSITARY_RECEIPT",
      "REIT",
      "CLOSED_END_FUND",
      "PARTNERSHIP",
      "UNIT",
      "WARRANT",
      "RIGHT",
      "UNKNOWN",
    ],
  },
  exchange: { column: "s.mic", type: "string", label: "Place de cotation (MIC)" },
  currency: { column: "s.currency", type: "string", label: "Devise" },
  isListed: { column: "s.is_listed", type: "boolean", label: "Coté (hors gré à gré)" },
  enrichmentTier: {
    column: "s.enrichment_tier",
    type: "enum",
    label: "Niveau d'enrichissement",
    values: ["FULL", "PRICE_ONLY", "EXCLUDED"],
  },

  // — Profil ---------------------------------------------------------------
  industry: { column: "p.industry", type: "string", label: "Secteur (nomenclature Finnhub)", dataset: Dataset.PROFILE },
  country: { column: "p.country", type: "string", label: "Pays", dataset: Dataset.PROFILE },
  marketCapMillions: {
    column: "p.market_cap_millions",
    type: "money",
    unit: MILLIONS,
    label: "Capitalisation boursière",
    dataset: Dataset.PROFILE,
  },
  sharesOutstandingMillions: {
    column: "p.shares_outstanding_millions",
    type: "number",
    unit: MILLIONS,
    label: "Titres en circulation",
    dataset: Dataset.PROFILE,
  },
  ipoDate: { column: "p.ipo_date", type: "date", label: "Date d'introduction", dataset: Dataset.PROFILE },

  // — Cours ----------------------------------------------------------------
  price: { column: "q.current", type: "money", unit: CURRENCY, label: "Dernier cours", dataset: Dataset.QUOTE },
  changeRatio: {
    column: "q.change_ratio",
    type: "ratio",
    unit: RATIO,
    label: "Variation du jour",
    dataset: Dataset.QUOTE,
  },
  previousClose: {
    column: "q.previous_close",
    type: "money",
    unit: CURRENCY,
    label: "Clôture précédente",
    dataset: Dataset.QUOTE,
  },

  // — Valorisation ---------------------------------------------------------
  peTtm: { column: "f.pe_ttm", type: "number", unit: MULTIPLE, label: "PER (12 mois glissants)", dataset: Dataset.FUNDAMENTALS },
  peAnnual: { column: "f.pe_annual", type: "number", unit: MULTIPLE, label: "PER annuel", dataset: Dataset.FUNDAMENTALS },
  forwardPe: { column: "f.forward_pe", type: "number", unit: MULTIPLE, label: "PER prospectif", dataset: Dataset.FUNDAMENTALS },
  pegTtm: { column: "f.peg_ttm", type: "number", unit: MULTIPLE, label: "PEG", dataset: Dataset.FUNDAMENTALS },
  pbQuarterly: { column: "f.pb_quarterly", type: "number", unit: MULTIPLE, label: "Price / book", dataset: Dataset.FUNDAMENTALS },
  psTtm: { column: "f.ps_ttm", type: "number", unit: MULTIPLE, label: "Price / sales", dataset: Dataset.FUNDAMENTALS },
  pfcfShareTtm: { column: "f.pfcf_share_ttm", type: "number", unit: MULTIPLE, label: "Price / free cash flow", dataset: Dataset.FUNDAMENTALS },
  evEbitdaTtm: { column: "f.ev_ebitda_ttm", type: "number", unit: MULTIPLE, label: "VE / EBITDA", dataset: Dataset.FUNDAMENTALS },
  evRevenueTtm: { column: "f.ev_revenue_ttm", type: "number", unit: MULTIPLE, label: "VE / chiffre d'affaires", dataset: Dataset.FUNDAMENTALS },
  priceToTangibleBook: { column: "f.price_to_tangible_book", type: "number", unit: MULTIPLE, label: "Price / actif net tangible", dataset: Dataset.FUNDAMENTALS },
  enterpriseValueMillions: {
    column: "f.enterprise_value_millions",
    type: "money",
    unit: MILLIONS,
    label: "Valeur d'entreprise",
    dataset: Dataset.FUNDAMENTALS,
  },

  // — Rentabilité ----------------------------------------------------------
  grossMarginTtm: { column: "f.gross_margin_ttm", type: "ratio", unit: RATIO, label: "Marge brute", dataset: Dataset.FUNDAMENTALS },
  operatingMarginTtm: { column: "f.operating_margin_ttm", type: "ratio", unit: RATIO, label: "Marge opérationnelle", dataset: Dataset.FUNDAMENTALS },
  netMarginTtm: { column: "f.net_margin_ttm", type: "ratio", unit: RATIO, label: "Marge nette", dataset: Dataset.FUNDAMENTALS },
  netMargin5Y: { column: "f.net_margin_5y", type: "ratio", unit: RATIO, label: "Marge nette moyenne 5 ans", dataset: Dataset.FUNDAMENTALS },
  roeTtm: { column: "f.roe_ttm", type: "ratio", unit: RATIO, label: "Rentabilité des fonds propres", dataset: Dataset.FUNDAMENTALS },
  roe5Y: { column: "f.roe_5y", type: "ratio", unit: RATIO, label: "ROE moyen 5 ans", dataset: Dataset.FUNDAMENTALS },
  roaTtm: { column: "f.roa_ttm", type: "ratio", unit: RATIO, label: "Rentabilité des actifs", dataset: Dataset.FUNDAMENTALS },
  roiTtm: { column: "f.roi_ttm", type: "ratio", unit: RATIO, label: "Rentabilité des capitaux investis", dataset: Dataset.FUNDAMENTALS },

  // — Croissance -----------------------------------------------------------
  revenueGrowthTtmYoy: { column: "f.revenue_growth_ttm_yoy", type: "ratio", unit: RATIO, label: "Croissance du CA (12 mois)", dataset: Dataset.FUNDAMENTALS },
  revenueGrowthQuarterlyYoy: { column: "f.revenue_growth_quarterly_yoy", type: "ratio", unit: RATIO, label: "Croissance du CA (trimestre)", dataset: Dataset.FUNDAMENTALS },
  revenueGrowth3Y: { column: "f.revenue_growth_3y", type: "ratio", unit: RATIO, label: "Croissance du CA 3 ans", dataset: Dataset.FUNDAMENTALS },
  revenueGrowth5Y: { column: "f.revenue_growth_5y", type: "ratio", unit: RATIO, label: "Croissance du CA 5 ans", dataset: Dataset.FUNDAMENTALS },
  epsGrowthTtmYoy: { column: "f.eps_growth_ttm_yoy", type: "ratio", unit: RATIO, label: "Croissance du BPA (12 mois)", dataset: Dataset.FUNDAMENTALS },
  epsGrowthQuarterlyYoy: { column: "f.eps_growth_quarterly_yoy", type: "ratio", unit: RATIO, label: "Croissance du BPA (trimestre)", dataset: Dataset.FUNDAMENTALS },
  epsGrowth3Y: { column: "f.eps_growth_3y", type: "ratio", unit: RATIO, label: "Croissance du BPA 3 ans", dataset: Dataset.FUNDAMENTALS },
  epsGrowth5Y: { column: "f.eps_growth_5y", type: "ratio", unit: RATIO, label: "Croissance du BPA 5 ans", dataset: Dataset.FUNDAMENTALS },
  ebitdaCagr5Y: { column: "f.ebitda_cagr_5y", type: "ratio", unit: RATIO, label: "TCAM EBITDA 5 ans", dataset: Dataset.FUNDAMENTALS },
  freeCashFlowCagr5Y: { column: "f.free_cash_flow_cagr_5y", type: "ratio", unit: RATIO, label: "TCAM free cash flow 5 ans", dataset: Dataset.FUNDAMENTALS },

  // — Endettement et liquidité --------------------------------------------
  totalDebtToEquityQuarterly: { column: "f.total_debt_to_equity_quarterly", type: "number", unit: MULTIPLE, label: "Dette totale / fonds propres", dataset: Dataset.FUNDAMENTALS },
  longTermDebtToEquityQuarterly: { column: "f.long_term_debt_to_equity_quarterly", type: "number", unit: MULTIPLE, label: "Dette long terme / fonds propres", dataset: Dataset.FUNDAMENTALS },
  currentRatioQuarterly: { column: "f.current_ratio_quarterly", type: "number", unit: MULTIPLE, label: "Ratio de liquidité générale", dataset: Dataset.FUNDAMENTALS },
  quickRatioQuarterly: { column: "f.quick_ratio_quarterly", type: "number", unit: MULTIPLE, label: "Ratio de liquidité réduite", dataset: Dataset.FUNDAMENTALS },
  netInterestCoverageTtm: { column: "f.net_interest_coverage_ttm", type: "number", unit: MULTIPLE, label: "Couverture des intérêts", dataset: Dataset.FUNDAMENTALS },
  assetTurnoverTtm: { column: "f.asset_turnover_ttm", type: "number", unit: MULTIPLE, label: "Rotation des actifs", dataset: Dataset.FUNDAMENTALS },
  inventoryTurnoverTtm: { column: "f.inventory_turnover_ttm", type: "number", unit: MULTIPLE, label: "Rotation des stocks", dataset: Dataset.FUNDAMENTALS },

  // — Dividendes -----------------------------------------------------------
  dividendYieldTtm: { column: "f.dividend_yield_ttm", type: "ratio", unit: RATIO, label: "Rendement du dividende", dataset: Dataset.FUNDAMENTALS },
  dividendYieldIndicated: { column: "f.dividend_yield_indicated", type: "ratio", unit: RATIO, label: "Rendement indiqué", dataset: Dataset.FUNDAMENTALS },
  dividendPerShareTtm: { column: "f.dividend_per_share_ttm", type: "money", unit: CURRENCY, label: "Dividende par action", dataset: Dataset.FUNDAMENTALS },
  dividendGrowthRate5Y: { column: "f.dividend_growth_rate_5y", type: "ratio", unit: RATIO, label: "Croissance du dividende 5 ans", dataset: Dataset.FUNDAMENTALS },
  payoutRatioTtm: { column: "f.payout_ratio_ttm", type: "ratio", unit: RATIO, label: "Taux de distribution", dataset: Dataset.FUNDAMENTALS },

  // — Par action -----------------------------------------------------------
  epsTtm: { column: "f.eps_ttm", type: "money", unit: CURRENCY, label: "Bénéfice par action", dataset: Dataset.FUNDAMENTALS },
  bookValuePerShare: { column: "f.book_value_per_share", type: "money", unit: CURRENCY, label: "Actif net par action", dataset: Dataset.FUNDAMENTALS },
  cashFlowPerShareTtm: { column: "f.cash_flow_per_share_ttm", type: "money", unit: CURRENCY, label: "Cash flow par action", dataset: Dataset.FUNDAMENTALS },
  revenuePerShareTtm: { column: "f.revenue_per_share_ttm", type: "money", unit: CURRENCY, label: "CA par action", dataset: Dataset.FUNDAMENTALS },
  cashPerShareQuarterly: { column: "f.cash_per_share_quarterly", type: "money", unit: CURRENCY, label: "Trésorerie par action", dataset: Dataset.FUNDAMENTALS },

  // — Prix et volatilité ---------------------------------------------------
  beta: { column: "f.beta", type: "number", label: "Beta", dataset: Dataset.FUNDAMENTALS },
  fiftyTwoWeekHigh: { column: "f.fifty_two_week_high", type: "money", unit: CURRENCY, label: "Plus haut 52 semaines", dataset: Dataset.FUNDAMENTALS },
  fiftyTwoWeekLow: { column: "f.fifty_two_week_low", type: "money", unit: CURRENCY, label: "Plus bas 52 semaines", dataset: Dataset.FUNDAMENTALS },
  priceReturn5D: { column: "f.price_return_5d", type: "ratio", unit: RATIO, label: "Performance 5 jours", dataset: Dataset.FUNDAMENTALS },
  priceReturn13W: { column: "f.price_return_13w", type: "ratio", unit: RATIO, label: "Performance 13 semaines", dataset: Dataset.FUNDAMENTALS },
  priceReturn26W: { column: "f.price_return_26w", type: "ratio", unit: RATIO, label: "Performance 26 semaines", dataset: Dataset.FUNDAMENTALS },
  priceReturn52W: { column: "f.price_return_52w", type: "ratio", unit: RATIO, label: "Performance 52 semaines", dataset: Dataset.FUNDAMENTALS },
  priceReturnMtd: { column: "f.price_return_mtd", type: "ratio", unit: RATIO, label: "Performance depuis le 1er du mois", dataset: Dataset.FUNDAMENTALS },
  priceReturnYtd: { column: "f.price_return_ytd", type: "ratio", unit: RATIO, label: "Performance depuis le 1er janvier", dataset: Dataset.FUNDAMENTALS },
  volumeAvg10DayMillions: { column: "f.volume_avg_10day_millions", type: "number", unit: "millions de titres", label: "Volume moyen 10 jours", dataset: Dataset.FUNDAMENTALS },
  volumeAvg3MonthMillions: { column: "f.volume_avg_3month_millions", type: "number", unit: "millions de titres", label: "Volume moyen 3 mois", dataset: Dataset.FUNDAMENTALS },
  returnStdDev3Month: { column: "f.return_std_dev_3month", type: "ratio", unit: RATIO, label: "Volatilité 3 mois", dataset: Dataset.FUNDAMENTALS },

  // — Analystes et initiés -------------------------------------------------
  analystConsensusScore: {
    column: "r.consensus_score",
    type: "number",
    unit: "1 = achat fort unanime, 5 = vente forte unanime",
    label: "Consensus d'analystes",
    dataset: Dataset.RECOMMENDATIONS,
  },
  analystCount: { column: "r.analyst_count", type: "integer", label: "Nombre d'analystes", dataset: Dataset.RECOMMENDATIONS },
  lastEarningsSurpriseRatio: { column: "e.last_surprise_ratio", type: "ratio", unit: RATIO, label: "Dernière surprise de résultats", dataset: Dataset.EARNINGS_SURPRISES },
  avgEarningsSurpriseRatio: { column: "e.avg_surprise_ratio", type: "ratio", unit: RATIO, label: "Surprise moyenne", dataset: Dataset.EARNINGS_SURPRISES },
  earningsBeatCount: { column: "e.beat_count", type: "integer", label: "Publications au-dessus du consensus", dataset: Dataset.EARNINGS_SURPRISES },
  insiderMspr3Month: {
    column: "i.mspr_3month",
    type: "number",
    unit: "-100 à 100",
    label: "Sentiment d'initiés (3 mois)",
    dataset: Dataset.INSIDER_SENTIMENT,
  },
  insiderNetShareChange3Month: { column: "i.net_share_change_3month", type: "number", unit: "titres", label: "Solde net d'initiés (3 mois)", dataset: Dataset.INSIDER_TRANSACTIONS },

  // — Fraîcheur et complétude ---------------------------------------------
  metricCount: {
    column: "f.metric_count",
    type: "integer",
    unit: "nombre de métriques non nulles",
    label: "Complétude des fondamentaux",
    dataset: Dataset.FUNDAMENTALS,
  },
  fundamentalsAgeSeconds: {
    column: "TIMESTAMPDIFF(SECOND, f.fetched_at, UTC_TIMESTAMP(3))",
    type: "integer",
    unit: "secondes",
    label: "Âge des fondamentaux",
    dataset: Dataset.FUNDAMENTALS,
  },
  quoteAgeSeconds: {
    column: "TIMESTAMPDIFF(SECOND, q.quote_at, UTC_TIMESTAMP(3))",
    type: "integer",
    unit: "secondes",
    label: "Âge du cours",
    dataset: Dataset.QUOTE,
  },
  profileAgeSeconds: {
    column: "TIMESTAMPDIFF(SECOND, p.fetched_at, UTC_TIMESTAMP(3))",
    type: "integer",
    unit: "secondes",
    label: "Âge du profil",
    dataset: Dataset.PROFILE,
  },

  // — Disponibilité --------------------------------------------------------
  // Ces quatre champs sont ce qui permet de distinguer, dans une requête,
  // « la valeur est nulle » de « la donnée n'a jamais été récupérée » et de
  // « la donnée est réservée aux offres payantes ». Filtrer sur
  // `fundamentalsStatus = 'OK'` revient à ne garder que les titres dont les
  // fondamentaux ont réellement été obtenus.
  fundamentalsStatus: {
    column: "dcf.status",
    type: "enum",
    label: "Disponibilité des fondamentaux",
    dataset: Dataset.FUNDAMENTALS,
    values: COVERAGE_STATUS_VALUES,
  },
  quoteStatus: {
    column: "dcq.status",
    type: "enum",
    label: "Disponibilité du cours",
    dataset: Dataset.QUOTE,
    values: COVERAGE_STATUS_VALUES,
  },
  profileStatus: {
    column: "dcp.status",
    type: "enum",
    label: "Disponibilité du profil",
    dataset: Dataset.PROFILE,
    values: COVERAGE_STATUS_VALUES,
  },
  recommendationsStatus: {
    column: "dcr.status",
    type: "enum",
    label: "Disponibilité des recommandations",
    dataset: Dataset.RECOMMENDATIONS,
    values: COVERAGE_STATUS_VALUES,
  },
} as const satisfies Record<string, FieldDefinition>

export type ScreenerField = keyof typeof SCREENER_FIELDS

export function isScreenerField(value: string): value is ScreenerField {
  return value in SCREENER_FIELDS
}

export function fieldDefinition(field: ScreenerField): FieldDefinition {
  return SCREENER_FIELDS[field]
}

/**
 * Description des champs destinée aux consommateurs — interface et agent.
 *
 * Sans les expressions SQL : ce que l'appelant manipule, ce sont des noms de
 * champs, jamais des colonnes.
 */
export function describeFields(): {
  field: ScreenerField
  type: FieldType
  label: string
  unit: string | null
  dataset: Dataset | null
  values: readonly string[] | null
}[] {
  return (Object.keys(SCREENER_FIELDS) as ScreenerField[]).map((field) => {
    const definition = SCREENER_FIELDS[field] as FieldDefinition
    return {
      field,
      type: definition.type,
      label: definition.label,
      unit: definition.unit ?? null,
      dataset: definition.dataset ?? null,
      values: definition.values ?? null,
    }
  })
}
