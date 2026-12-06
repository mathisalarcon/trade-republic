/**
 * Outils du service, prêts pour l'agent de trading.
 *
 * Chaque entrée est une définition d'outil au format attendu par l'API Claude
 * (`name`, `description`, `input_schema` en JSON Schema), accompagnée de son
 * exécution. L'agent n'a donc rien à écrire pour accéder aux données : il
 * déclare ces outils et appelle `executeTool`.
 *
 * Les descriptions sont rédigées pour **l'agent**, pas pour un développeur.
 * Elles disent ce que l'outil renvoie, mais aussi ce qu'il ne peut pas
 * renvoyer et à quelles conditions la donnée est fraîche. C'est délibéré :
 * un agent qui ignore qu'un cours peut dater de la veille au soir en tirera
 * des conclusions fausses, et un agent qui ignore que les objectifs de cours
 * d'analystes sont inaccessibles conclura qu'aucun analyste n'en publie.
 *
 * Toutes les lectures renvoient le bloc `meta` (source, date de
 * récupération, âge, fraîcheur) : l'agent peut donc toujours décider s'il
 * doit forcer un rafraîchissement avant d'agir.
 */

import { Dataset } from "@/generated/prisma/enums"
import { marketData } from "@/lib/market-data"
import { MarketDataError } from "@/lib/market-data/errors"
import type { ScreenerQuery } from "@/lib/market-data/services/screener"
import type { FetchPolicy, RequestPriority } from "@/lib/market-data/types"

/** Définition d'outil, au format de l'API Claude. */
export type ToolDefinition = {
  name: string
  description: string
  input_schema: {
    type: "object"
    properties: Record<string, unknown>
    required?: string[]
  }
}

type ToolHandler = (input: Record<string, unknown>) => Promise<unknown>

type Tool = ToolDefinition & { handler: ToolHandler }

// — Fragments de schéma réutilisables --------------------------------------

const SYMBOL_PROPERTY = {
  symbol: {
    type: "string",
    description: "Ticker américain, par exemple AAPL ou MSFT.",
  },
} as const

const FRESHNESS_PROPERTY = {
  forceRefresh: {
    type: "boolean",
    description:
      "Force un appel au fournisseur même si la donnée en base est encore valable. " +
      "À réserver aux décisions qui exigent la valeur du moment : le quota est de " +
      "60 appels par minute, partagé avec la synchronisation de fond.",
    default: false,
  },
} as const

function readOptions(input: Record<string, unknown>): { policy: FetchPolicy; priority: RequestPriority } {
  return {
    policy: input.forceRefresh === true ? "force-refresh" : "cache-first",
    priority: "agent",
  }
}

function requireSymbol(input: Record<string, unknown>): string {
  const symbol = input.symbol
  if (typeof symbol !== "string" || symbol.trim() === "") {
    throw new MarketDataError("bad_request", "Le paramètre `symbol` est obligatoire")
  }
  return symbol.trim().toUpperCase()
}

// — Outils -----------------------------------------------------------------

const TOOLS: Tool[] = [
  {
    name: "market_data_search_symbols",
    description:
      "Recherche un titre par ticker ou par raison sociale dans le catalogue local " +
      "(31 000 symboles américains, gré à gré compris). N'appelle jamais le fournisseur " +
      "et ne consomme donc aucun quota. À utiliser pour résoudre un nom d'entreprise en " +
      "ticker avant tout autre outil.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Ticker ou fragment de raison sociale." },
        limit: { type: "integer", description: "Nombre maximal de résultats (1-100).", default: 20 },
        listedOnly: {
          type: "boolean",
          description: "Exclure le gré à gré, dont les données sont très lacunaires.",
          default: true,
        },
      },
      required: ["query"],
    },
    handler: async (input) =>
      marketData.catalog.search(String(input.query ?? ""), {
        limit: typeof input.limit === "number" ? input.limit : undefined,
        listedOnly: input.listedOnly !== false,
      }),
  },

  {
    name: "market_data_get_quote",
    description:
      "Dernier cours connu d'un titre, avec la variation du jour, les extrêmes de séance " +
      "et la clôture précédente. Ce service ne suit pas les cours en continu : la valeur " +
      "renvoyée peut dater de plusieurs heures, et `marketOpenAtObservation` indique si " +
      "elle a été observée marché ouvert. `tradingDate` donne la séance à laquelle le " +
      "cours appartient. Aucun volume n'est disponible sur l'offre en cours.",
    input_schema: {
      type: "object",
      properties: { ...SYMBOL_PROPERTY, ...FRESHNESS_PROPERTY },
      required: ["symbol"],
    },
    handler: async (input) => marketData.prices.quote(requireSymbol(input), readOptions(input)),
  },

  {
    name: "market_data_get_company_overview",
    description:
      "Dossier complet d'une entreprise en un appel : profil (secteur, capitalisation, " +
      "devise, place), fondamentaux (valorisation, rentabilité, croissance, endettement, " +
      "dividendes), consensus d'analystes, surprises de résultats, activité des initiés et " +
      "pairs sectoriels. Chaque section porte sa propre fraîcheur. Le champ `unavailable` " +
      "énumère les données inaccessibles sur l'offre en cours, avec la raison — ne jamais " +
      "interpréter leur absence comme un signal de marché.",
    input_schema: {
      type: "object",
      properties: { ...SYMBOL_PROPERTY, ...FRESHNESS_PROPERTY },
      required: ["symbol"],
    },
    handler: async (input) => marketData.company.overview(requireSymbol(input), readOptions(input)),
  },

  {
    name: "market_data_get_fundamentals",
    description:
      "Ratios financiers détaillés d'un titre : plus de 130 métriques publiées par le " +
      "fournisseur, plus les séries annuelles et trimestrielles. Les ratios sont en décimal " +
      "(0.2760 = 27,60 %). `metricCount` mesure la complétude réelle : 19 métriques " +
      "signifient que seules des données de prix existent (ETF, micro-capitalisation), " +
      "jusqu'à 97 pour une société de taille moyenne. Les estimations prospectives " +
      "d'analystes ne sont pas disponibles.",
    input_schema: {
      type: "object",
      properties: { ...SYMBOL_PROPERTY, ...FRESHNESS_PROPERTY },
      required: ["symbol"],
    },
    handler: async (input) => marketData.company.fundamentals(requireSymbol(input), readOptions(input)),
  },

  {
    name: "market_data_screen_stocks",
    description:
      "Moteur de screening multicritère sur la base locale : aucun appel au fournisseur, " +
      "aucun quota consommé, l'ensemble de l'univers coté peut être balayé. Les conditions " +
      "se combinent en ET/OU imbriqués, le tri est multi-colonnes, et `rank` produit un " +
      "classement pondéré par centiles calculés sur la sélection. Deux points à connaître : " +
      "un filtre sur une métrique exclut les titres qui ne la publient pas (sauf " +
      "`includeNulls`), et le classement note les valeurs manquantes à zéro. Appeler " +
      "`market_data_list_screener_fields` pour connaître les champs et leurs unités.",
    input_schema: {
      type: "object",
      properties: {
        conditions: {
          type: "array",
          description:
            "Filtres, ou groupes de filtres. Un filtre : " +
            '{"field":"peTtm","operator":"lt","value":15}. ' +
            'Un groupe : {"match":"any","conditions":[...]}. ' +
            "Opérateurs : eq, ne, lt, lte, gt, gte, between, in, notIn, isNull, isNotNull, " +
            "contains, startsWith.",
          items: { type: "object" },
        },
        match: {
          type: "string",
          enum: ["all", "any"],
          description: "Combinaison des conditions racines. `all` par défaut.",
        },
        select: { type: "array", items: { type: "string" }, description: "Champs à renvoyer." },
        sort: {
          type: "array",
          description: 'Tri, par exemple [{"field":"marketCapMillions","direction":"desc"}].',
          items: { type: "object" },
        },
        rank: {
          type: "array",
          description:
            "Classement pondéré, par exemple " +
            '[{"field":"roeTtm","weight":2},{"field":"peTtm","weight":1,"direction":"asc"}]. ' +
            "`direction: asc` signifie « plus c'est bas, mieux c'est ».",
          items: { type: "object" },
        },
        maxAge: {
          type: "object",
          description:
            "Fraîcheur maximale exigée, en secondes, par jeu de données " +
            '(fundamentals, quote, profile, recommendations). Exemple : {"fundamentals":604800}.',
        },
        minMetricCount: {
          type: "integer",
          description:
            "Complétude minimale des fondamentaux. Mettre 40 écarte les titres dont seules " +
            "les métriques de prix sont publiées.",
        },
        limit: { type: "integer", description: "Taille de page (1-500).", default: 50 },
        cursor: { type: "string", description: "Curseur de page renvoyé par un appel précédent." },
        includeOtc: { type: "boolean", description: "Inclure le gré à gré.", default: false },
      },
    },
    handler: async (input) => marketData.screener.run(input as ScreenerQuery),
  },

  {
    name: "market_data_list_screener_fields",
    description:
      "Liste les champs utilisables par le screener, avec leur type, leur unité, leur " +
      "libellé et le jeu de données d'origine. À appeler avant de construire une requête " +
      "de screening, pour ne pas se tromper d'unité : les ratios sont en décimal, les " +
      "capitalisations en millions.",
    input_schema: { type: "object", properties: {} },
    handler: async () => ({ fields: marketData.screener.fields() }),
  },

  {
    name: "market_data_get_news",
    description:
      "Actualités d'une entreprise sur une plage de dates, ou flux général de marché si " +
      "aucun titre n'est précisé. L'offre en cours donne un an d'historique par entreprise. " +
      "L'analyse de sentiment et les communiqués de presse ne sont pas disponibles.",
    input_schema: {
      type: "object",
      properties: {
        symbol: {
          type: "string",
          description: "Ticker. Omettre pour obtenir le flux général de marché.",
        },
        from: { type: "string", description: "Date de début au format YYYY-MM-DD." },
        to: { type: "string", description: "Date de fin au format YYYY-MM-DD." },
        limit: { type: "integer", description: "Nombre maximal d'articles.", default: 25 },
      },
    },
    handler: async (input) => {
      if (typeof input.symbol === "string" && input.symbol.trim() !== "") {
        return marketData.news.company(
          requireSymbol(input),
          {
            from: typeof input.from === "string" ? input.from : undefined,
            to: typeof input.to === "string" ? input.to : undefined,
            limit: typeof input.limit === "number" ? input.limit : undefined,
          },
          { priority: "agent" }
        )
      }
      return marketData.news.general({
        priority: "agent",
        limit: typeof input.limit === "number" ? input.limit : undefined,
      })
    },
  },

  {
    name: "market_data_get_price_history",
    description:
      "Historique de clôtures d'un titre, tel que ce service l'a accumulé séance par " +
      "séance. Important : l'historique de cours du fournisseur est réservé aux offres " +
      "payantes, donc aucune séance antérieure à la mise en service du service n'existe, " +
      "et les séances manquantes ne sont jamais reconstituées. Pour des variations " +
      "multi-périodes immédiatement disponibles (5 jours, 13, 26 et 52 semaines, mois et " +
      "année en cours), utiliser les champs `priceReturn*` des fondamentaux.",
    input_schema: {
      type: "object",
      properties: {
        ...SYMBOL_PROPERTY,
        from: { type: "string", description: "Date de début au format YYYY-MM-DD." },
        to: { type: "string", description: "Date de fin au format YYYY-MM-DD." },
        limit: { type: "integer", description: "Nombre maximal de séances.", default: 365 },
      },
      required: ["symbol"],
    },
    handler: async (input) =>
      marketData.prices.history(requireSymbol(input), {
        from: typeof input.from === "string" ? input.from : undefined,
        to: typeof input.to === "string" ? input.to : undefined,
        limit: typeof input.limit === "number" ? input.limit : undefined,
      }),
  },

  {
    name: "market_data_get_analyst_view",
    description:
      "Consensus d'analystes d'un titre et son évolution sur les périodes publiées, " +
      "accompagné des surprises de résultats passées. `consensusScore` va de 1 (achat " +
      "fort unanime) à 5 (vente forte unanime). Les objectifs de cours, les relèvements " +
      "et abaissements de recommandation et les estimations prospectives sont réservés aux " +
      "offres payantes : leur absence n'est pas une information de marché.",
    input_schema: {
      type: "object",
      properties: { ...SYMBOL_PROPERTY, ...FRESHNESS_PROPERTY },
      required: ["symbol"],
    },
    handler: async (input) => {
      const symbol = requireSymbol(input)
      const options = readOptions(input)
      const [analysts, earnings] = await Promise.all([
        marketData.company.analysts(symbol, options),
        marketData.company.earnings(symbol, options),
      ])
      return { analysts, earnings }
    },
  },

  {
    name: "market_data_get_insider_activity",
    description:
      "Transactions d'initiés déclarées et sentiment mensuel associé (MSPR, de -100 à " +
      "100). Le fournisseur publie avec plusieurs semaines de retard : l'agrégat porte sur " +
      "les trois derniers mois effectivement publiés, pas sur les trois derniers mois " +
      "civils.",
    input_schema: {
      type: "object",
      properties: { ...SYMBOL_PROPERTY, ...FRESHNESS_PROPERTY },
      required: ["symbol"],
    },
    handler: async (input) => marketData.company.insiders(requireSymbol(input), readOptions(input)),
  },

  {
    name: "market_data_get_earnings_calendar",
    description:
      "Publications de résultats attendues ou passées sur une plage de dates, pour tout " +
      "l'univers ou pour un titre. `hour` précise le moment : `bmo` avant ouverture, `amc` " +
      "après clôture, `dmh` en séance. Le calendrier macroéconomique n'est pas disponible " +
      "sur l'offre en cours.",
    input_schema: {
      type: "object",
      properties: {
        from: { type: "string", description: "Date de début au format YYYY-MM-DD." },
        to: { type: "string", description: "Date de fin au format YYYY-MM-DD." },
        symbol: { type: "string", description: "Restreindre à un ticker." },
      },
    },
    handler: async (input) =>
      marketData.calendar.earnings(
        {
          from: typeof input.from === "string" ? input.from : undefined,
          to: typeof input.to === "string" ? input.to : undefined,
          symbol: typeof input.symbol === "string" ? input.symbol : undefined,
        },
        { priority: "agent" }
      ),
  },

  {
    name: "market_data_get_market_status",
    description:
      "État de la séance américaine : marché ouvert ou fermé, phase en cours, jour férié " +
      "éventuel. À consulter avant d'interpréter un cours comme récent.",
    input_schema: { type: "object", properties: {} },
    handler: async () => marketData.calendar.marketStatus({ priority: "agent" }),
  },

  {
    name: "market_data_refresh_symbol",
    description:
      "Force la mise à jour des données d'un titre. Deux modes : `await` exécute les " +
      "appels immédiatement et rend la main quand c'est fait (compter quelques secondes " +
      "par jeu de données) ; `background` place le titre en tête de la file du worker et " +
      "rend la main aussitôt. Les demandes de l'agent sont toujours prioritaires sur la " +
      "synchronisation de fond. Le rapport indique ce qui a été rafraîchi et ce qui a " +
      "échoué, avec la raison.",
    input_schema: {
      type: "object",
      properties: {
        ...SYMBOL_PROPERTY,
        mode: {
          type: "string",
          enum: ["await", "background"],
          description: "`await` par défaut.",
          default: "await",
        },
        datasets: {
          type: "array",
          items: { type: "string", enum: Object.values(Dataset) },
          description:
            "Jeux à rafraîchir. Par défaut, tous ceux qui s'appliquent au titre. " +
            "Cibler un seul jeu économise du quota.",
        },
      },
      required: ["symbol"],
    },
    handler: async (input) =>
      marketData.refresh.symbol(requireSymbol(input), {
        mode: input.mode === "background" ? "background" : "await",
        priority: "agent",
        datasets: Array.isArray(input.datasets) ? (input.datasets as Dataset[]) : undefined,
      }),
  },

  {
    name: "market_data_service_health",
    description:
      "État du service : quota restant sur la minute en cours, progression de " +
      "l'enrichissement par jeu de données, couverture de l'univers, fraîcheur des jeux " +
      "globaux, erreurs par endpoint et avertissements. À consulter pour savoir si une " +
      "donnée manquante vient d'un enrichissement incomplet ou d'une limitation d'offre.",
    input_schema: { type: "object", properties: {} },
    handler: async () => marketData.monitoring.health(),
  },

  {
    name: "market_data_capabilities",
    description:
      "Carte des capacités du fournisseur sur l'offre en cours : ce qui est accessible, " +
      "ce qui est réservé aux offres payantes, avec l'endpoint et la raison. Vérifiée par " +
      "appels réels, pas déduite de la documentation. À consulter avant de conclure qu'une " +
      "donnée est introuvable.",
    input_schema: { type: "object", properties: {} },
    handler: async () => marketData.monitoring.capabilities(),
  },
]

const TOOLS_BY_NAME = new Map(TOOLS.map((tool) => [tool.name, tool]))

/** Définitions à déclarer à l'agent, sans les implémentations. */
export function getToolDefinitions(): ToolDefinition[] {
  return TOOLS.map(({ name, description, input_schema }) => ({ name, description, input_schema }))
}

/** Noms des outils disponibles. */
export function listToolNames(): string[] {
  return TOOLS.map((tool) => tool.name)
}

/**
 * Exécute un outil par son nom.
 *
 * Les erreurs de domaine sont relancées telles quelles : l'agent a besoin du
 * code (`premium`, `quota_exhausted`, `not_found`) pour décider s'il doit
 * renoncer, attendre, ou se contenter de la donnée en base.
 */
export async function executeTool(name: string, input: Record<string, unknown> = {}): Promise<unknown> {
  const tool = TOOLS_BY_NAME.get(name)

  if (!tool) {
    throw new MarketDataError("bad_request", `Outil inconnu : « ${name} »`, {
      details: { available: listToolNames() },
    })
  }

  return tool.handler(input)
}
