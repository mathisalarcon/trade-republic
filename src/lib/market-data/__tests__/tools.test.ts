import { describe, expect, it } from "vitest"
import { executeTool, getToolDefinitions, listToolNames } from "@/lib/market-data/agent/tools"
import { capabilitiesByStatus, FINNHUB_CAPABILITIES } from "@/lib/market-data/providers/finnhub/capabilities"
import { isMarketDataError } from "@/lib/market-data/errors"

/**
 * Outils exposés à l'agent.
 *
 * Ce que ces tests protègent n'est pas le fonctionnement — il demande une base
 * de données — mais le **contrat** : des noms stables, des schémas valides, et
 * surtout des descriptions qui énoncent les limites de la donnée. Un agent qui
 * ignore qu'un cours peut dater de la veille au soir en tire des conclusions
 * fausses sans qu'aucune erreur ne soit levée.
 */
describe("définitions d'outils", () => {
  const tools = getToolDefinitions()

  it("expose les outils attendus", () => {
    const names = listToolNames()
    expect(names).toContain("market_data_search_symbols")
    expect(names).toContain("market_data_get_quote")
    expect(names).toContain("market_data_get_company_overview")
    expect(names).toContain("market_data_screen_stocks")
    expect(names).toContain("market_data_refresh_symbol")
    expect(names).toContain("market_data_service_health")
    expect(names).toContain("market_data_capabilities")
  })

  it("ne comporte aucun doublon de nom", () => {
    const names = tools.map((tool) => tool.name)
    expect(new Set(names).size).toBe(names.length)
  })

  it("respecte le format des noms d'outils", () => {
    for (const tool of tools) {
      expect(tool.name).toMatch(/^[a-z0-9_]{1,64}$/)
    }
  })

  it("fournit un schéma d'entrée exploitable", () => {
    for (const tool of tools) {
      expect(tool.input_schema.type).toBe("object")
      expect(tool.input_schema.properties).toBeTypeOf("object")

      // Tout champ requis doit être déclaré dans les propriétés, sinon
      // l'agent ne peut pas savoir quoi envoyer.
      for (const required of tool.input_schema.required ?? []) {
        expect(Object.keys(tool.input_schema.properties)).toContain(required)
      }
    }
  })

  it("décrit chaque outil de façon substantielle", () => {
    for (const tool of tools) {
      expect(tool.description.length).toBeGreaterThan(80)
    }
  })

  it("avertit que les cours ne sont pas en temps réel", () => {
    const quote = tools.find((tool) => tool.name === "market_data_get_quote")
    expect(quote?.description).toMatch(/ne suit pas les cours en continu/)
    expect(quote?.description).toMatch(/plusieurs heures/)
  })

  it("avertit que l'historique de cours est auto-constitué", () => {
    const history = tools.find((tool) => tool.name === "market_data_get_price_history")
    expect(history?.description).toMatch(/offres payantes/)
    expect(history?.description).toMatch(/jamais reconstitué/)
  })

  it("avertit que l'absence de données d'analystes n'est pas un signal", () => {
    const analysts = tools.find((tool) => tool.name === "market_data_get_analyst_view")
    expect(analysts?.description).toMatch(/n'est pas une information de marché/)
  })

  it("signale que le screener ne consomme aucun quota", () => {
    const screener = tools.find((tool) => tool.name === "market_data_screen_stocks")
    expect(screener?.description).toMatch(/aucun quota/)
  })
})

describe("executeTool", () => {
  it("refuse un outil inconnu en listant les outils disponibles", async () => {
    await expect(executeTool("outil_inexistant")).rejects.toThrowError(/Outil inconnu/)

    try {
      await executeTool("outil_inexistant")
      expect.unreachable("une erreur était attendue")
    } catch (error) {
      expect(isMarketDataError(error)).toBe(true)
      if (isMarketDataError(error)) {
        expect(error.code).toBe("bad_request")
        expect(error.details.available).toEqual(expect.arrayContaining(["market_data_get_quote"]))
      }
    }
  })

  it("refuse une lecture sans symbole", async () => {
    await expect(executeTool("market_data_get_quote", {})).rejects.toThrowError(/symbol/)
  })

  it("répond sans base de données pour la carte des capacités", async () => {
    const result = (await executeTool("market_data_capabilities")) as {
      provider: string
      capabilities: typeof FINNHUB_CAPABILITIES
    }

    expect(result.provider).toBe("finnhub")
    expect(result.capabilities.quote.status).toBe("available")
    expect(result.capabilities.priceHistory.status).toBe("premium")
  })

  it("liste les champs du screener sans base de données", async () => {
    const result = (await executeTool("market_data_list_screener_fields")) as {
      fields: { field: string }[]
    }

    expect(result.fields.length).toBeGreaterThan(40)
  })
})

/**
 * Carte des capacités.
 *
 * Elle a valeur de contrat : le client HTTP refuse sans appel une capacité
 * déclarée payante. Une erreur de déclaration coûterait du quota pour un 403
 * certain, ou empêcherait d'accéder à une donnée pourtant disponible.
 */
describe("carte des capacités", () => {
  const grouped = capabilitiesByStatus()

  it("déclare accessibles les capacités vérifiées comme telles", () => {
    expect(grouped.available).toEqual(
      expect.arrayContaining([
        "symbolCatalog",
        "quote",
        "companyProfile",
        "basicFinancials",
        "recommendationTrends",
        "earningsSurprises",
        "insiderTransactions",
        "insiderSentiment",
        "secFilings",
        "companyNews",
        "generalNews",
        "earningsCalendar",
        "ipoCalendar",
        "marketStatus",
        "marketHolidays",
      ])
    )
  })

  it("déclare payantes les capacités refusées par le fournisseur", () => {
    expect(grouped.premium).toEqual(
      expect.arrayContaining([
        "priceHistory",
        "standardizedFinancials",
        "priceTargets",
        "upgradeDowngrade",
        "analystEstimates",
        "economicCalendar",
        "dividends",
        "splits",
        "technicalIndicators",
        "indexConstituents",
        "sectorMetrics",
        "forexRates",
      ])
    )
  })

  it("documente la raison de chaque capacité payante", () => {
    for (const key of grouped.premium) {
      const capability = FINNHUB_CAPABILITIES[key]
      expect(capability.note, `la capacité ${key} doit expliquer sa limitation`).toBeTruthy()
      expect(capability.endpoint).toBeTruthy()
    }
  })

  it("rattache un endpoint à chaque capacité accessible", () => {
    for (const key of grouped.available) {
      expect(FINNHUB_CAPABILITIES[key].endpoint, `la capacité ${key} doit citer son endpoint`).toMatch(
        /^\//
      )
    }
  })
})
