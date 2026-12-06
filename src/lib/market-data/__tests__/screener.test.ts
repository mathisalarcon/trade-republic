import { describe, expect, it } from "vitest"
import { compileScreenerQuery, describeFields } from "@/lib/market-data/services/screener"
import type { ScreenerQuery } from "@/lib/market-data/services/screener"
import { isMarketDataError } from "@/lib/market-data/errors"

/**
 * Traduction des requêtes de screening.
 *
 * Deux propriétés sont vérifiées ici. D'abord la correction : chaque opérateur
 * produit la condition attendue, et les valeurs sortent en paramètres liés.
 * Ensuite la sûreté : le vocabulaire des champs est fermé, donc aucune chaîne
 * venue de l'appelant ne peut devenir un fragment de requête.
 */
describe("compileScreenerQuery — garde-fous d'univers", () => {
  it("restreint par défaut aux titres cotés et actifs", () => {
    const { where } = compileScreenerQuery()
    expect(where).toContain("s.active = TRUE")
    expect(where).toContain("s.is_listed = TRUE")
    expect(where).toContain("s.enrichment_tier <> 'EXCLUDED'")
  })

  it("ouvre le gré à gré et les instruments écartés à la demande", () => {
    const { where } = compileScreenerQuery({ includeOtc: true, includeExcluded: true })
    expect(where).not.toContain("s.is_listed = TRUE")
    expect(where).not.toContain("s.enrichment_tier <> 'EXCLUDED'")
  })
})

describe("compileScreenerQuery — opérateurs", () => {
  it("traduit les comparaisons simples en paramètres liés", () => {
    const { where, params } = compileScreenerQuery({
      conditions: [{ field: "peTtm", operator: "lt", value: 15 }],
    })

    expect(where).toContain("(f.pe_ttm < ?)")
    expect(params).toContain(15)
  })

  it("traduit `between` en deux bornes", () => {
    const { where, params } = compileScreenerQuery({
      conditions: [{ field: "marketCapMillions", operator: "between", value: [2000, 50_000] }],
    })

    expect(where).toContain("p.market_cap_millions BETWEEN ? AND ?")
    expect(params).toEqual(expect.arrayContaining([2000, 50_000]))
  })

  it("traduit `in` avec autant de marqueurs que de valeurs", () => {
    const { where, params } = compileScreenerQuery({
      conditions: [{ field: "industry", operator: "in", value: ["Technology", "Healthcare"] }],
    })

    expect(where).toContain("p.industry IN (?, ?)")
    expect(params).toEqual(expect.arrayContaining(["Technology", "Healthcare"]))
  })

  it("traduit les tests de nullité sans paramètre", () => {
    const nulls = compileScreenerQuery({
      conditions: [{ field: "dividendYieldTtm", operator: "isNull" }],
    })
    expect(nulls.where).toContain("f.dividend_yield_ttm IS NULL")

    const notNulls = compileScreenerQuery({
      conditions: [{ field: "dividendYieldTtm", operator: "isNotNull" }],
    })
    expect(notNulls.where).toContain("f.dividend_yield_ttm IS NOT NULL")
  })

  it("traduit la recherche textuelle sans injecter de jokers dans la requête", () => {
    const { where, params } = compileScreenerQuery({
      conditions: [{ field: "description", operator: "contains", value: "APPLE" }],
    })

    expect(where).toContain("s.description LIKE CONCAT('%', ?, '%')")
    // Le joker est dans la requête, la valeur reste un paramètre : un `%`
    // saisi par l'appelant ne peut pas élargir la recherche involontairement.
    expect(params).toContain("APPLE")
  })

  it("réintègre les valeurs nulles sur demande explicite", () => {
    const strict = compileScreenerQuery({
      conditions: [{ field: "peTtm", operator: "lt", value: 15 }],
    })
    expect(strict.where).not.toContain("IS NULL")

    const lenient = compileScreenerQuery({
      conditions: [{ field: "peTtm", operator: "lt", value: 15, includeNulls: true }],
    })
    expect(lenient.where).toContain("f.pe_ttm IS NULL")
  })
})

describe("compileScreenerQuery — combinaisons", () => {
  it("combine les conditions racines en ET par défaut", () => {
    const { where } = compileScreenerQuery({
      conditions: [
        { field: "peTtm", operator: "lt", value: 15 },
        { field: "roeTtm", operator: "gt", value: 0.15 },
      ],
    })

    expect(where).toMatch(/f\.pe_ttm < \?\) AND \(f\.roe_ttm > \?/)
  })

  it("accepte le OU au niveau racine", () => {
    const { where } = compileScreenerQuery({
      match: "any",
      conditions: [
        { field: "peTtm", operator: "lt", value: 10 },
        { field: "pbQuarterly", operator: "lt", value: 1 },
      ],
    })

    expect(where).toMatch(/f\.pe_ttm < \?\) OR \(f\.pb_quarterly < \?/)
  })

  it("imbrique les groupes à profondeur arbitraire", () => {
    const query: ScreenerQuery = {
      conditions: [
        { field: "marketCapMillions", operator: "gte", value: 1000 },
        {
          match: "any",
          conditions: [
            { field: "industry", operator: "eq", value: "Technology" },
            {
              match: "all",
              conditions: [
                { field: "industry", operator: "eq", value: "Healthcare" },
                { field: "netMarginTtm", operator: "gt", value: 0.1 },
              ],
            },
          ],
        },
      ],
    }

    const { where, params } = compileScreenerQuery(query)

    expect(where).toContain("OR")
    expect(where).toContain("AND")
    expect(params).toEqual(expect.arrayContaining([1000, "Technology", "Healthcare", 0.1]))
  })
})

describe("compileScreenerQuery — fraîcheur et complétude", () => {
  it("filtre sur l'âge de la donnée, par jeu", () => {
    const { where, params } = compileScreenerQuery({
      maxAge: { fundamentals: 604_800, quote: 3600 },
    })

    expect(where).toContain("TIMESTAMPDIFF(SECOND, f.fetched_at, UTC_TIMESTAMP(3)) <= ?")
    expect(where).toContain("TIMESTAMPDIFF(SECOND, q.fetched_at, UTC_TIMESTAMP(3)) <= ?")
    expect(params).toEqual(expect.arrayContaining([604_800, 3600]))
  })

  it("filtre sur la complétude des fondamentaux", () => {
    const { where, params } = compileScreenerQuery({ minMetricCount: 40 })
    expect(where).toContain("f.metric_count >= ?")
    expect(params).toContain(40)
  })

  it("permet de filtrer sur la disponibilité pour distinguer les absences", () => {
    // `fundamentalsStatus = 'PREMIUM'` isole les titres dont la donnée est
    // inaccessible, par opposition à ceux dont la valeur est simplement nulle.
    const { where, params } = compileScreenerQuery({
      conditions: [{ field: "fundamentalsStatus", operator: "eq", value: "OK" }],
    })

    expect(where).toContain("dcf.status = ?")
    expect(params).toContain("OK")
  })
})

describe("compileScreenerQuery — tri", () => {
  it("place les valeurs nulles en dernier par défaut", () => {
    const { orderBy } = compileScreenerQuery({
      sort: [{ field: "marketCapMillions", direction: "desc" }],
    })

    // MariaDB n'a pas NULLS LAST : le tri sur la nullité l'émule.
    expect(orderBy).toContain("(p.market_cap_millions IS NULL) ASC")
    expect(orderBy).toContain("p.market_cap_millions DESC")
  })

  it("place les valeurs nulles en premier sur demande", () => {
    const { orderBy } = compileScreenerQuery({
      sort: [{ field: "peTtm", direction: "asc", nulls: "first" }],
    })
    expect(orderBy).toContain("(f.pe_ttm IS NULL) DESC")
  })

  it("termine toujours par un critère stable", () => {
    const { orderBy } = compileScreenerQuery({ sort: [{ field: "peTtm" }] })
    // Sans départage déterministe, deux pages successives peuvent réordonner
    // des lignes à valeurs égales et en omettre.
    expect(orderBy.endsWith("s.symbol ASC")).toBe(true)
  })

  it("trie par capitalisation décroissante en l'absence de consigne", () => {
    const { orderBy } = compileScreenerQuery()
    expect(orderBy).toContain("p.market_cap_millions DESC")
  })
})

describe("compileScreenerQuery — sûreté", () => {
  it("refuse un champ inconnu", () => {
    expect(() =>
      compileScreenerQuery({
        // Champ volontairement inexistant : c'est la porte d'entrée qu'une
        // injection emprunterait.
        conditions: [{ field: "s.symbol; DROP TABLE symbols" as never, operator: "eq", value: 1 }],
      })
    ).toThrowError(/Champ de screener inconnu/)
  })

  it("refuse `between` sans deux bornes", () => {
    expect(() =>
      compileScreenerQuery({ conditions: [{ field: "peTtm", operator: "between", value: 15 }] })
    ).toThrowError(/deux bornes/)
  })

  it("refuse `in` avec une liste vide", () => {
    expect(() =>
      compileScreenerQuery({ conditions: [{ field: "industry", operator: "in", value: [] }] })
    ).toThrowError(/liste non vide/)
  })

  it("refuse une valeur composite là où un scalaire est attendu", () => {
    expect(() =>
      compileScreenerQuery({ conditions: [{ field: "peTtm", operator: "lt", value: [1, 2] }] })
    ).toThrowError(/valeur simple/)
  })

  it("classe ces refus comme des erreurs de requête", () => {
    try {
      compileScreenerQuery({ conditions: [{ field: "inconnu" as never, operator: "eq", value: 1 }] })
      expect.unreachable("une erreur était attendue")
    } catch (error) {
      expect(isMarketDataError(error)).toBe(true)
      if (isMarketDataError(error)) expect(error.code).toBe("bad_request")
    }
  })
})

describe("describeFields", () => {
  const fields = describeFields()

  it("expose un catalogue de champs substantiel", () => {
    expect(fields.length).toBeGreaterThanOrEqual(45)
  })

  it("n'expose aucune expression SQL", () => {
    // Les consommateurs manipulent des noms de champs, jamais des colonnes.
    for (const field of fields) {
      expect(JSON.stringify(field)).not.toContain("f.")
      expect(JSON.stringify(field)).not.toContain("TIMESTAMPDIFF")
    }
  })

  it("documente l'unité des ratios", () => {
    const netMargin = fields.find((field) => field.field === "netMarginTtm")
    expect(netMargin?.unit).toContain("ratio décimal")
  })

  it("documente l'unité des capitalisations", () => {
    const marketCap = fields.find((field) => field.field === "marketCapMillions")
    expect(marketCap?.unit).toContain("millions")
  })

  it("énumère les valeurs des champs de disponibilité", () => {
    const status = fields.find((field) => field.field === "fundamentalsStatus")
    expect(status?.values).toEqual(expect.arrayContaining(["OK", "PREMIUM", "EMPTY", "PENDING"]))
  })
})
