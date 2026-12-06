import { describe, expect, it } from "vitest"
import {
  mapEarningsSurprise,
  mapHoliday,
  mapMetrics,
  mapNewsArticle,
  mapProfile,
  mapQuote,
  mapRecommendation,
  mapSymbol,
} from "@/lib/market-data/providers/finnhub/mappers"
import { consensusScoreOf, fingerprintOf } from "@/lib/market-data/datasets"

/**
 * Traduction des réponses du fournisseur.
 *
 * Les valeurs utilisées sont celles réellement renvoyées par Finnhub le
 * 6 décembre 2026, relevées lors de la vérification des endpoints. Tester sur
 * des valeurs inventées n'aurait pas détecté ce que ces tests vérifient : que
 * les marges sont des pourcentages et les ratios d'endettement non.
 */
describe("mapQuote", () => {
  it("normalise une cotation complète", () => {
    const quote = mapQuote("AAPL", {
      c: 345.87,
      d: -0.98,
      dp: -0.2825,
      h: 350.9199,
      l: 344.27,
      o: 349.76,
      pc: 346.85,
      t: 1_796_418_000,
    })

    expect(quote.current).toBeCloseTo(345.87)
    expect(quote.previousClose).toBeCloseTo(346.85)
    expect(quote.dayHigh).toBeCloseTo(350.9199)
    // La variation est recalculée depuis les niveaux, en ratio décimal.
    expect(quote.changeRatio).toBeCloseTo(-0.002825, 5)
    expect(quote.quoteAt?.toISOString()).toBe("2026-12-04T21:00:00.000Z")
  })

  it("rejette en bloc la réponse d'un symbole inconnu", () => {
    // Finnhub répond par des zéros et `t: 0` : tout prendre au pied de la
    // lettre inscrirait un cours nul et une variation de -100 %.
    const quote = mapQuote("INCONNU", { c: 0, d: 0, dp: 0, h: 0, l: 0, o: 0, pc: 0, t: 0 })

    expect(quote.current).toBeNull()
    expect(quote.changeRatio).toBeNull()
    expect(quote.quoteAt).toBeNull()
    expect(quote.previousClose).toBeNull()
  })

  it("retombe sur le pourcentage du fournisseur sans clôture précédente", () => {
    const quote = mapQuote("AAPL", { c: 100, dp: 2.5, t: 1_796_418_000 })
    expect(quote.changeRatio).toBeCloseTo(0.025, 6)
  })
})

describe("mapProfile", () => {
  it("lit un profil de société", () => {
    const profile = mapProfile("AAPL", {
      ticker: "AAPL",
      name: "Apple Inc.",
      country: "US",
      currency: "USD",
      exchange: "NASDAQ NMS - GLOBAL MARKET",
      ipo: "1980-12-12",
      marketCapitalization: 5_026_245.75248958,
      shareOutstanding: 14_594.18,
      floatingShare: 14_352.36,
      finnhubIndustry: "Technology",
      weburl: "https://www.apple.com/",
    })

    expect(profile.name).toBe("Apple Inc.")
    expect(profile.industry).toBe("Technology")
    // La capitalisation reste dans l'unité du fournisseur : des millions.
    expect(profile.marketCapMillions).toBeCloseTo(5_026_245.75, 1)
    expect(profile.ipoDate?.toISOString()).toBe("1980-12-12T00:00:00.000Z")
    expect(profile.isEmpty).toBe(false)
  })

  it("marque l'objet vide des ETF comme une absence, pas un échec", () => {
    const profile = mapProfile("SPY", {})
    expect(profile.isEmpty).toBe(true)
    expect(profile.name).toBeNull()
  })
})

describe("mapMetrics", () => {
  // Extrait fidèle de /stock/metric?symbol=AAPL&metric=all
  const payload = {
    metric: {
      peTTM: 38.0272,
      pbQuarterly: 44.0587,
      grossMarginTTM: 48.79,
      netProfitMarginTTM: 27.6,
      roeTTM: 127.61,
      revenueGrowthTTMYoy: 15.06,
      "totalDebt/totalEquityQuarterly": 0.7147,
      currentRatioQuarterly: 1.0232,
      currentDividendYieldTTM: 0.3128,
      payoutRatioTTM: 11.89,
      dividendPerShareTTM: 1.0729,
      beta: 1.0963848,
      "52WeekHigh": 360.83,
      "52WeekHighDate": "2026-11-13",
      "52WeekPriceReturnDaily": 23.217,
      "10DayAverageTradingVolume": 45.69601,
      "3MonthADReturnStd": 21.853157,
      epsTTM: 8.9745,
      enterpriseValue: 5_070_052,
    },
    series: { annual: { pe: [] }, quarterly: {} },
  }

  const { normalized, metricCount, raw } = mapMetrics("AAPL", payload)

  it("convertit les pourcentages en ratios décimaux", () => {
    expect(normalized.grossMarginTtm).toBeCloseTo(0.4879, 6)
    expect(normalized.netMarginTtm).toBeCloseTo(0.276, 6)
    expect(normalized.roeTtm).toBeCloseTo(1.2761, 6)
    expect(normalized.revenueGrowthTtmYoy).toBeCloseTo(0.1506, 6)
    expect(normalized.dividendYieldTtm).toBeCloseTo(0.003128, 8)
    expect(normalized.payoutRatioTtm).toBeCloseTo(0.1189, 6)
    expect(normalized.priceReturn52W).toBeCloseTo(0.23217, 6)
    expect(normalized.returnStdDev3Month).toBeCloseTo(0.21853157, 8)
  })

  it("laisse intacts les ratios et multiples qui n'en sont pas", () => {
    // Un PER de 38 n'est pas 0,38 ; une dette de 0,71 fois les fonds propres
    // n'est pas 0,0071.
    expect(normalized.peTtm).toBeCloseTo(38.0272, 4)
    expect(normalized.pbQuarterly).toBeCloseTo(44.0587, 4)
    expect(normalized.totalDebtToEquityQuarterly).toBeCloseTo(0.7147, 4)
    expect(normalized.currentRatioQuarterly).toBeCloseTo(1.0232, 4)
    expect(normalized.beta).toBeCloseTo(1.0963848, 6)
  })

  it("laisse les montants par action et les volumes dans leur unité", () => {
    expect(normalized.epsTtm).toBeCloseTo(8.9745, 4)
    expect(normalized.dividendPerShareTtm).toBeCloseTo(1.0729, 4)
    expect(normalized.fiftyTwoWeekHigh).toBeCloseTo(360.83, 2)
    expect(normalized.volumeAvg10DayMillions).toBeCloseTo(45.69601, 5)
    expect(normalized.enterpriseValueMillions).toBeCloseTo(5_070_052, 0)
  })

  it("lit les dates d'extrêmes annuels", () => {
    expect(normalized.fiftyTwoWeekHighDate?.toISOString()).toBe("2026-11-13T00:00:00.000Z")
  })

  it("mesure la complétude sur la réponse brute et la conserve", () => {
    expect(metricCount).toBe(Object.keys(payload.metric).length)
    expect(raw).toStrictEqual(payload.metric)
  })

  it("supporte une réponse sans métriques", () => {
    const empty = mapMetrics("XYZ", {})
    expect(empty.metricCount).toBe(0)
    expect(empty.normalized.peTtm).toBeNull()
  })
})

describe("mapSymbol", () => {
  it("lit une entrée du catalogue et traite les chaînes vides comme absentes", () => {
    const symbol = mapSymbol({
      currency: "USD",
      description: "APPLE INC",
      displaySymbol: "AAPL",
      figi: "BBG000B9XRY4",
      figiComposite: "BBG000B9XRY4",
      isin: "",
      mic: "XNAS",
      shareClassFIGI: "BBG001S5N8V8",
      symbol: "AAPL",
      symbol2: "",
      type: "Common Stock",
    })

    expect(symbol?.symbol).toBe("AAPL")
    expect(symbol?.rawType).toBe("Common Stock")
    expect(symbol?.mic).toBe("XNAS")
    expect(symbol?.isin).toBeNull()
    expect(symbol?.symbol2).toBeNull()
  })

  it("écarte une entrée sans ticker", () => {
    expect(mapSymbol({ description: "sans symbole" })).toBeNull()
  })
})

describe("mapRecommendation et consensusScoreOf", () => {
  const trend = mapRecommendation({
    symbol: "AAPL",
    period: "2026-12-01",
    strongBuy: 12,
    buy: 21,
    hold: 13,
    sell: 3,
    strongSell: 2,
  })

  it("lit la répartition des avis", () => {
    expect(trend?.strongBuy).toBe(12)
    expect(trend?.period.toISOString()).toBe("2026-12-01T00:00:00.000Z")
  })

  it("calcule un consensus pondéré de 1 à 5", () => {
    // (12×1 + 21×2 + 13×3 + 3×4 + 2×5) / 51 = 115 / 51
    expect(consensusScoreOf(trend!)).toBeCloseTo(115 / 51, 6)
  })

  it("rend zéro sans aucun analyste", () => {
    expect(
      consensusScoreOf({
        period: new Date(),
        strongBuy: 0,
        buy: 0,
        hold: 0,
        sell: 0,
        strongSell: 0,
      })
    ).toBe(0)
  })
})

describe("mapEarningsSurprise", () => {
  it("convertit la surprise relative en ratio", () => {
    const surprise = mapEarningsSurprise({
      symbol: "AAPL",
      period: "2026-09-30",
      actual: 2.1,
      estimate: 2.0263,
      surprise: 0.0737,
      surprisePercent: 3.6371,
      quarter: 3,
      year: 2026,
    })

    expect(surprise?.epsActual).toBeCloseTo(2.1)
    expect(surprise?.surpriseRatio).toBeCloseTo(0.036371, 6)
  })
})

describe("mapNewsArticle", () => {
  it("écarte un article sans identifiant, date ou titre", () => {
    expect(mapNewsArticle({ headline: "sans id" })).toBeNull()
    expect(mapNewsArticle({ id: 1, datetime: 0, headline: "date nulle" })).toBeNull()
    expect(mapNewsArticle({ id: 1, datetime: 1_796_501_999 })).toBeNull()
  })

  it("lit un article complet", () => {
    const article = mapNewsArticle({
      category: "company",
      datetime: 1_796_513_584,
      headline: "VTI Owns About 3,500 Stocks",
      id: 7_654_321,
      source: "Motley Fool",
      summary: "…",
      url: "https://example.invalid/a",
      related: "AAPL",
    })

    expect(article?.providerId).toBe(BigInt(7_654_321))
    expect(article?.publisher).toBe("Motley Fool")
    expect(article?.publishedAt.toISOString()).toBe("2026-12-05T23:33:04.000Z")
  })
})

describe("mapHoliday", () => {
  it("lit une date fériée et ses horaires éventuels", () => {
    const holiday = mapHoliday({ eventName: "Christmas", atDate: "2027-12-24", tradingHour: "" })
    expect(holiday?.eventName).toBe("Christmas")
    expect(holiday?.holidayDate.toISOString()).toBe("2027-12-24T00:00:00.000Z")
    // Une chaîne vide signifie « pas de cotation », pas « horaires inconnus ».
    expect(holiday?.tradingHour).toBeNull()
  })
})

describe("fingerprintOf", () => {
  it("produit une empreinte stable pour une même transaction", () => {
    const transaction = {
      personName: "Newstead Jennifer",
      shareCount: 20_404,
      shareChange: -2398,
      transactionPrice: 345.5,
      transactionCode: "S",
      transactionDate: new Date("2026-12-01T00:00:00.000Z"),
      filedDate: new Date("2026-12-03T00:00:00.000Z"),
    }

    expect(fingerprintOf("AAPL", transaction)).toBe(fingerprintOf("AAPL", transaction))
    expect(fingerprintOf("AAPL", transaction)).toHaveLength(64)
  })

  it("distingue deux transactions différentes", () => {
    const base = {
      personName: "Dupont Jean",
      shareCount: 100,
      shareChange: -50,
      transactionPrice: 10,
      transactionCode: "S",
      transactionDate: new Date("2026-12-01T00:00:00.000Z"),
      filedDate: null,
    }

    expect(fingerprintOf("AAPL", base)).not.toBe(
      fingerprintOf("AAPL", { ...base, shareChange: -60 })
    )
    expect(fingerprintOf("AAPL", base)).not.toBe(fingerprintOf("MSFT", base))
  })
})
