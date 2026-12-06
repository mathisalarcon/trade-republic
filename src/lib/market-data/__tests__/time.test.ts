import { describe, expect, it } from "vitest"
import {
  addDays,
  dateInZone,
  fromUnixSeconds,
  isWeekend,
  isoDateToUtcDate,
  marketWallClock,
  secondsBetween,
  startOfMinute,
  toUnixSeconds,
  tradingDateOf,
} from "@/lib/market-data/time"

/**
 * Datation des séances.
 *
 * C'est le point le plus facile à se tromper de tout le service, et le plus
 * coûteux : une clôture rattachée à la mauvaise séance entre définitivement
 * en base, dans un historique qu'aucun appel ne permettra de reconstituer.
 */
describe("tradingDateOf", () => {
  it("rattache un cours à la séance de New York, pas au jour de l'observateur", () => {
    // Samedi 6 décembre 2026, 1 h du matin à Paris : la cotation porte
    // l'horodatage de la clôture de vendredi à New York. Sa séance est donc
    // le vendredi 4 décembre — ni le samedi, ni le jour courant.
    const closeOfFriday = new Date("2026-12-05T00:00:00.000Z")
    expect(tradingDateOf(closeOfFriday)).toBe("2026-12-04")
  })

  it("reste sur le même jour en pleine séance américaine", () => {
    // 15 h 30 à New York le 4 décembre.
    const midSession = new Date("2026-12-04T20:30:00.000Z")
    expect(tradingDateOf(midSession)).toBe("2026-12-04")
  })

  it("gère le passage à l'heure d'hiver", () => {
    // 1er novembre 2026, 2 h UTC : l'heure d'été est terminée aux États-Unis,
    // donc 22 h le 31 octobre à New York.
    expect(tradingDateOf(new Date("2026-11-01T02:00:00.000Z"))).toBe("2026-10-31")
  })

  it("gère le passage à l'heure d'été", () => {
    // 10 juillet 2026, 2 h UTC : heure d'été, donc 22 h le 9 juillet.
    expect(tradingDateOf(new Date("2026-07-10T02:00:00.000Z"))).toBe("2026-07-09")
  })
})

describe("dateInZone", () => {
  it("rend une date au format attendu par le fournisseur", () => {
    expect(dateInZone(new Date("2026-12-06T12:00:00.000Z"), "UTC")).toBe("2026-12-06")
  })

  it("respecte le fuseau demandé", () => {
    const instant = new Date("2026-12-06T02:00:00.000Z")
    expect(dateInZone(instant, "UTC")).toBe("2026-12-06")
    expect(dateInZone(instant, "America/New_York")).toBe("2026-12-05")
  })
})

describe("fromUnixSeconds", () => {
  it("traite zéro comme une absence de donnée", () => {
    // Finnhub renvoie `t: 0` pour un symbole qu'il ne connaît pas. Le lire
    // comme le 1er janvier 1970 ferait entrer un cours daté de 1970 en base.
    expect(fromUnixSeconds(0)).toBeNull()
    expect(fromUnixSeconds(-1)).toBeNull()
    expect(fromUnixSeconds(null)).toBeNull()
    expect(fromUnixSeconds(undefined)).toBeNull()
  })

  it("convertit un horodatage valide", () => {
    // Horodatage réellement renvoyé par /quote pour AAPL : 21 h UTC le
    // 4 décembre, soit 16 h à New York — la clôture de la séance.
    expect(fromUnixSeconds(1_796_418_000)?.toISOString()).toBe("2026-12-04T21:00:00.000Z")
  })
})

describe("toUnixSeconds", () => {
  it("fait l'aller-retour avec fromUnixSeconds", () => {
    const seconds = 1_796_418_000
    expect(toUnixSeconds(fromUnixSeconds(seconds) as Date)).toBe(seconds)
  })
})

describe("isWeekend", () => {
  it("reconnaît samedi et dimanche", () => {
    expect(isWeekend("2026-12-05")).toBe(true) // samedi
    expect(isWeekend("2026-12-06")).toBe(true) // dimanche
  })

  it("accepte les jours ouvrés", () => {
    expect(isWeekend("2026-12-04")).toBe(false) // vendredi
    expect(isWeekend("2026-12-07")).toBe(false) // lundi
  })
})

describe("isoDateToUtcDate", () => {
  it("normalise à minuit UTC pour les colonnes de type date", () => {
    expect(isoDateToUtcDate("2026-12-04").toISOString()).toBe("2026-12-04T00:00:00.000Z")
  })
})

describe("marketWallClock", () => {
  it("rend l'heure murale de la place", () => {
    // 21 h 30 UTC le 4 décembre = 16 h 30 à New York (heure d'hiver).
    const clock = marketWallClock(new Date("2026-12-04T21:30:00.000Z"))
    expect(clock.date).toBe("2026-12-04")
    expect(clock.hour).toBe(16)
    expect(clock.minute).toBe(30)
  })

  it("rend minuit comme heure zéro", () => {
    const clock = marketWallClock(new Date("2026-12-05T05:00:00.000Z"))
    expect(clock.hour).toBe(0)
    expect(clock.date).toBe("2026-12-05")
  })
})

describe("secondsBetween", () => {
  it("compte les secondes écoulées", () => {
    const from = new Date("2026-12-06T10:00:00.000Z")
    const to = new Date("2026-12-06T10:02:30.000Z")
    expect(secondsBetween(from, to)).toBe(150)
  })
})

describe("startOfMinute", () => {
  it("tronque à la minute, clé des fenêtres de quota", () => {
    expect(startOfMinute(new Date("2026-12-06T10:02:37.482Z")).toISOString()).toBe(
      "2026-12-06T10:02:00.000Z"
    )
  })
})

describe("addDays", () => {
  it("décale d'un nombre de jours", () => {
    expect(addDays(new Date("2026-12-06T10:00:00.000Z"), -7).toISOString()).toBe(
      "2026-11-29T10:00:00.000Z"
    )
  })
})
