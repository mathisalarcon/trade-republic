/**
 * Carte des capacités Finnhub sur l'offre gratuite.
 *
 * Cette carte n'est pas déduite de la documentation : elle a été **mesurée**
 * en appelant 60 endpoints avec la clé du projet le 6 décembre 2026. La
 * documentation publique et le fichier Swagger ne distinguent pas les
 * endpoints payants ; seule la réponse réelle le fait.
 *
 * Elle a valeur de code : le client HTTP la consulte avant chaque appel et
 * refuse immédiatement une capacité `premium`, sans dépenser de quota pour
 * un 403 connu d'avance. Le monitoring l'expose, et la documentation la
 * reprend.
 *
 * Pour la mettre à jour après un changement d'offre :
 * `npm run market-data -- capabilities --probe`.
 */

import { Dataset } from "@/generated/prisma/enums"
import type { Capability, CapabilityKey, CapabilityMap } from "@/lib/market-data/providers/types"

/** Date de la dernière vérification de cette carte. */
export const CAPABILITIES_VERIFIED_ON = "2026-12-06"

export const FINNHUB_CAPABILITIES: CapabilityMap = {
  // — Vérifiées accessibles -------------------------------------------------
  symbolCatalog: {
    status: "available",
    endpoint: "/stock/symbol",
    dataset: undefined,
    note:
      "Un seul appel renvoie les 31 154 symboles américains (7,4 Mo) via une " +
      "redirection vers un fichier statique. Seule la place `US` est accessible : " +
      "`exchange=PA` et `exchange=DE` répondent 401.",
  },
  symbolSearch: {
    status: "available",
    endpoint: "/search",
    note: "Recherche par texte libre, 10 résultats par défaut.",
  },
  companyProfile: {
    status: "available",
    endpoint: "/stock/profile2",
    dataset: Dataset.PROFILE,
    note:
      "Capitalisation et nombre de titres en millions. Renvoie un objet vide " +
      "pour les ETF : c'est une absence de donnée, pas une erreur.",
  },
  peers: {
    status: "available",
    endpoint: "/stock/peers",
    dataset: Dataset.PEERS,
  },
  quote: {
    status: "available",
    endpoint: "/quote",
    dataset: Dataset.QUOTE,
    note:
      "Cours, variation du jour, plus haut, plus bas, ouverture, clôture " +
      "précédente et horodatage. Aucun volume. `t = 0` signale un symbole inconnu.",
  },
  basicFinancials: {
    status: "available",
    endpoint: "/stock/metric",
    dataset: Dataset.FUNDAMENTALS,
    note:
      "133 métriques et des séries annuelles et trimestrielles. Complétude " +
      "très variable : 19 champs de prix pour une micro-capitalisation ou un " +
      "ETF, jusqu'à 97 pour une mid-cap. Valeurs en pourcentage, normalisées " +
      "en ratios décimaux à l'entrée.",
  },
  financialsAsReported: {
    status: "available",
    endpoint: "/stock/financials-reported",
    note:
      "Comptes au format de dépôt XBRL, non normalisés. Volumineux : récupérés " +
      "à la demande uniquement, jamais en enrichissement de masse.",
  },
  recommendationTrends: {
    status: "available",
    endpoint: "/stock/recommendation",
    dataset: Dataset.RECOMMENDATIONS,
    note: "Répartition des avis d'analystes par période. Aucun nom de maison.",
  },
  earningsSurprises: {
    status: "available",
    endpoint: "/stock/earnings",
    dataset: Dataset.EARNINGS_SURPRISES,
    note: "Résultats publiés contre consensus, sur les périodes passées.",
  },
  insiderTransactions: {
    status: "available",
    endpoint: "/stock/insider-transactions",
    dataset: Dataset.INSIDER_TRANSACTIONS,
  },
  insiderSentiment: {
    status: "available",
    endpoint: "/stock/insider-sentiment",
    dataset: Dataset.INSIDER_SENTIMENT,
    note: "MSPR mensuel, de -100 à 100.",
  },
  secFilings: {
    status: "available",
    endpoint: "/stock/filings",
    dataset: Dataset.FILINGS,
  },
  generalNews: {
    status: "available",
    endpoint: "/news",
    note: "Flux général par catégorie.",
  },
  companyNews: {
    status: "available",
    endpoint: "/company-news",
    dataset: Dataset.COMPANY_NEWS,
    note: "Un an d'historique sur l'offre gratuite.",
  },
  earningsCalendar: {
    status: "available",
    endpoint: "/calendar/earnings",
    note:
      "Un appel couvre toutes les sociétés d'une plage de dates : le calendrier " +
      "est exhaustif pour un coût négligeable.",
  },
  ipoCalendar: {
    status: "available",
    endpoint: "/calendar/ipo",
  },
  marketStatus: {
    status: "available",
    endpoint: "/stock/market-status",
    note: "Place `US` uniquement ; `exchange=PA` répond 401.",
  },
  marketHolidays: {
    status: "available",
    endpoint: "/stock/market-holiday",
    note:
      "Indispensable pour ne pas enregistrer de clôture un jour sans séance, " +
      "et pour connaître les séances écourtées.",
  },

  // — Vérifiées inaccessibles (403 mesuré) ----------------------------------
  priceHistory: {
    status: "premium",
    endpoint: "/stock/candle",
    note:
      "403. Conséquence structurante : aucun historique de cours n'est " +
      "récupérable. L'historique du service est donc constitué par " +
      "accumulation de clôtures quotidiennes, à partir de la mise en service. " +
      "Les variations multi-périodes viennent de `/stock/metric`.",
  },
  standardizedFinancials: {
    status: "premium",
    endpoint: "/stock/financials",
    note: "403. Les états financiers normalisés restent inaccessibles ; `/stock/metric` et `/stock/financials-reported` les remplacent partiellement.",
  },
  priceTargets: {
    status: "premium",
    endpoint: "/stock/price-target",
    note: "403. Aucun objectif de cours d'analyste.",
  },
  upgradeDowngrade: {
    status: "premium",
    endpoint: "/stock/upgrade-downgrade",
    note: "403. Aucun relèvement ni abaissement de recommandation.",
  },
  analystEstimates: {
    status: "premium",
    endpoint: "/stock/eps-estimate",
    note:
      "403 sur toute la famille `*-estimate` (EPS, chiffre d'affaires, EBITDA, " +
      "EBIT, capex, dividende par action). Les estimations prospectives " +
      "d'analystes ne sont pas disponibles : seuls les résultats passés et les " +
      "tendances de recommandation le sont.",
  },
  newsSentiment: {
    status: "premium",
    endpoint: "/news-sentiment",
    note: "403. Idem pour `/press-releases` et `/stock/social-sentiment`.",
  },
  economicCalendar: {
    status: "premium",
    endpoint: "/calendar/economic",
    note: "403. Le calendrier financier se limite donc aux résultats et aux introductions en bourse.",
  },
  dividends: {
    status: "premium",
    endpoint: "/stock/dividend",
    note:
      "403, y compris `/stock/dividend2`. Les dividendes ne sont pas " +
      "disponibles comme événements datés ; rendement, dividende par action, " +
      "taux de distribution et croissance sur 5 ans restent lisibles dans " +
      "`/stock/metric`.",
  },
  splits: {
    status: "premium",
    endpoint: "/stock/split",
    note: "403. Aucune division d'action.",
  },
  technicalIndicators: {
    status: "premium",
    endpoint: "/indicator",
    note:
      "403, comme `/scan/technical-indicator`, `/scan/pattern` et " +
      "`/scan/support-resistance`. Sans historique de cours, aucun indicateur " +
      "technique ne peut non plus être recalculé localement.",
  },
  indexConstituents: {
    status: "premium",
    endpoint: "/index/constituents",
    note: "403. La composition des indices (S&P 500, Nasdaq 100) est inaccessible.",
  },
  sectorMetrics: {
    status: "premium",
    endpoint: "/sector/metrics",
    note: "403. Aucune moyenne sectorielle de référence ; les comparaisons sectorielles sont calculées sur notre propre base.",
  },
  forexRates: {
    status: "premium",
    endpoint: "/forex/rates",
    note:
      "403. Aucune conversion de devise possible. Sans incidence en pratique : " +
      "l'univers accessible est entièrement libellé en dollars américains.",
  },
} as const

/** Capacité associée à une clé. */
export function capabilityOf(key: CapabilityKey): Capability {
  return FINNHUB_CAPABILITIES[key]
}

/** Clés groupées par statut — utilisé par le monitoring et la documentation. */
export function capabilitiesByStatus(): Record<Capability["status"], CapabilityKey[]> {
  const grouped: Record<Capability["status"], CapabilityKey[]> = {
    available: [],
    premium: [],
    unsupported: [],
  }
  for (const [key, capability] of Object.entries(FINNHUB_CAPABILITIES) as [CapabilityKey, Capability][]) {
    grouped[capability.status].push(key)
  }
  return grouped
}
