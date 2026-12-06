import { describe, expect, it } from "vitest"
import {
  changeRatio,
  countFilledFields,
  decimalToNumber,
  millionsToUnits,
  percentToRatio,
  toBigInt,
  toDateOnly,
  toDateTime,
  toInt,
  toNumber,
  toText,
} from "@/lib/market-data/units"

/**
 * Conversions d'unités.
 *
 * Ces fonctions sont la frontière entre les conventions du fournisseur et
 * celles du projet. Une erreur ici ne provoque aucune exception : elle produit
 * des chiffres plausibles mais faux d'un facteur cent, qui traverseraient
 * silencieusement le screener et les décisions de l'agent. D'où la densité des
 * cas limites couverts.
 */
describe("toNumber", () => {
  it("accepte les nombres et les chaînes numériques", () => {
    expect(toNumber(42)).toBe(42)
    expect(toNumber("3.14")).toBeCloseTo(3.14)
    expect(toNumber(0)).toBe(0)
    expect(toNumber(-1.5)).toBe(-1.5)
  })

  it("rejette les valeurs non finies et les absences", () => {
    expect(toNumber(null)).toBeNull()
    expect(toNumber(undefined)).toBeNull()
    expect(toNumber("")).toBeNull()
    expect(toNumber("abc")).toBeNull()
    expect(toNumber(Number.NaN)).toBeNull()
    expect(toNumber(Number.POSITIVE_INFINITY)).toBeNull()
  })
})

describe("toInt", () => {
  it("tronque vers zéro", () => {
    expect(toInt(4.9)).toBe(4)
    expect(toInt(-4.9)).toBe(-4)
    expect(toInt("7")).toBe(7)
    expect(toInt(null)).toBeNull()
  })
})

describe("percentToRatio", () => {
  it("convertit un pourcentage du fournisseur en ratio décimal", () => {
    // Valeurs réellement observées sur /stock/metric pour AAPL.
    expect(percentToRatio(48.79)).toBeCloseTo(0.4879, 6)
    expect(percentToRatio(27.6)).toBeCloseTo(0.276, 6)
    expect(percentToRatio(127.61)).toBeCloseTo(1.2761, 6)
  })

  it("préserve le signe et le zéro", () => {
    expect(percentToRatio(-2.2966)).toBeCloseTo(-0.022966, 8)
    expect(percentToRatio(0)).toBe(0)
  })

  it("propage l'absence de valeur", () => {
    expect(percentToRatio(null)).toBeNull()
    expect(percentToRatio("")).toBeNull()
  })
})

describe("toText", () => {
  it("traite la chaîne vide comme une absence", () => {
    // Le fournisseur renvoie abondamment "" : ISIN manquant, symbole
    // alternatif absent, horaires de séance écourtée inexistants.
    expect(toText("")).toBeNull()
    expect(toText("   ")).toBeNull()
  })

  it("coupe à la longueur demandée après avoir retiré les espaces", () => {
    expect(toText("  AAPL  ")).toBe("AAPL")
    expect(toText("abcdefghij", 4)).toBe("abcd")
  })

  it("rejette ce qui n'est pas une chaîne", () => {
    expect(toText(42)).toBeNull()
    expect(toText(null)).toBeNull()
  })
})

describe("toDateOnly", () => {
  it("lit une date calendaire à minuit UTC", () => {
    const parsed = toDateOnly("2026-11-13")
    expect(parsed?.toISOString()).toBe("2026-11-13T00:00:00.000Z")
  })

  it("accepte un horodatage complet et n'en garde que la date", () => {
    const parsed = toDateOnly("2026-12-03 18:32:11")
    expect(parsed?.toISOString()).toBe("2026-12-03T00:00:00.000Z")
  })

  it("rejette les formats inconnus", () => {
    expect(toDateOnly("13/11/2026")).toBeNull()
    expect(toDateOnly("")).toBeNull()
    expect(toDateOnly(null)).toBeNull()
  })
})

describe("toDateTime", () => {
  it("accepte l'espace comme séparateur et suppose UTC", () => {
    expect(toDateTime("2026-12-03 18:32:11")?.toISOString()).toBe("2026-12-03T18:32:11.000Z")
  })

  it("respecte un fuseau explicite", () => {
    expect(toDateTime("2026-12-03T18:32:11Z")?.toISOString()).toBe("2026-12-03T18:32:11.000Z")
  })
})

describe("toBigInt", () => {
  it("convertit les grands entiers", () => {
    expect(toBigInt(102_500_000_000)).toBe(BigInt(102_500_000_000))
    expect(toBigInt("4500")).toBe(BigInt(4500))
    expect(toBigInt(null)).toBeNull()
  })
})

describe("millionsToUnits", () => {
  it("ramène une capitalisation en millions à des unités de devise", () => {
    // 5 026 245,75 millions = 5 026 milliards de dollars (AAPL, décembre 2026).
    expect(millionsToUnits(5_026_245.75)).toBeCloseTo(5_026_245_750_000, 0)
    expect(millionsToUnits(null)).toBeNull()
  })
})

describe("decimalToNumber", () => {
  it("lit les décimaux rendus sous forme de chaîne par le pilote", () => {
    expect(decimalToNumber("345.870000")).toBeCloseTo(345.87, 6)
    expect(decimalToNumber(12)).toBe(12)
    expect(decimalToNumber(null)).toBeNull()
  })

  it("accepte un objet porteur de toString", () => {
    expect(decimalToNumber({ toString: () => "7.5" })).toBeCloseTo(7.5)
  })
})

describe("changeRatio", () => {
  it("calcule une variation relative", () => {
    expect(changeRatio(110, 100)).toBeCloseTo(0.1, 10)
    expect(changeRatio(90, 100)).toBeCloseTo(-0.1, 10)
  })

  it("refuse de diviser par une base nulle ou inconnue", () => {
    // Une variation sur une base inconnue n'est pas une variation de zéro.
    expect(changeRatio(110, 0)).toBeNull()
    expect(changeRatio(110, null)).toBeNull()
    expect(changeRatio(null, 100)).toBeNull()
  })
})

describe("countFilledFields", () => {
  it("compte les champs réellement renseignés", () => {
    expect(countFilledFields({ a: 1, b: null, c: "", d: undefined, e: "x", f: 0 })).toBe(3)
  })
})
