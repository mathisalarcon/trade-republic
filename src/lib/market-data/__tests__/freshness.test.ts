import { describe, expect, it } from "vitest"
import { CoverageStatus } from "@/generated/prisma/enums"
import {
  availabilityFromCoverage,
  buildMeta,
  isExpired,
  missingMeta,
} from "@/lib/market-data/freshness"
import { resolveFieldState } from "@/lib/market-data/types"
import {
  assetKindFromRawType,
  datasetsForTier,
  enrichmentTierFor,
  shouldPromoteTier,
} from "@/lib/market-data/config"
import { AssetKind, EnrichmentTier } from "@/generated/prisma/enums"

/**
 * Qualification de la fraîcheur et de la disponibilité.
 *
 * C'est le cœur de la promesse « ne jamais présenter une donnée datée comme
 * récente ». Les cas limites testés ici sont ceux où une implémentation
 * négligente dirait « fraîche » faute de mieux.
 */
const NOW = new Date("2026-12-06T12:00:00.000Z")

describe("buildMeta", () => {
  it("qualifie de fraîche une donnée dans son TTL", () => {
    const meta = buildMeta({
      endpoint: "/quote",
      origin: "database",
      availability: "available",
      fetchedAt: new Date("2026-12-06T11:55:00.000Z"),
      ttlSeconds: 900,
      now: NOW,
    })

    expect(meta.freshness).toBe("fresh")
    expect(meta.stale).toBe(false)
    expect(meta.ageSeconds).toBe(300)
    expect(meta.expiresAt?.toISOString()).toBe("2026-12-06T12:10:00.000Z")
  })

  it("qualifie de périmée une donnée au-delà de son TTL", () => {
    const meta = buildMeta({
      endpoint: "/quote",
      origin: "database",
      availability: "available",
      fetchedAt: new Date("2026-12-06T10:00:00.000Z"),
      ttlSeconds: 900,
      now: NOW,
    })

    expect(meta.freshness).toBe("stale")
    expect(meta.stale).toBe(true)
    expect(meta.ageSeconds).toBe(7200)
  })

  it("ne qualifie jamais de périmée une donnée inaccessible", () => {
    // Une donnée réservée aux offres payantes n'attend pas un
    // rafraîchissement : elle est absente, et le restera. L'annoncer
    // « périmée » laisserait croire qu'un nouvel essai changerait quelque chose.
    const meta = buildMeta({
      endpoint: "/stock/candle",
      origin: "none",
      availability: "premium",
      fetchedAt: new Date("2026-01-01T00:00:00.000Z"),
      ttlSeconds: 900,
      now: NOW,
    })

    expect(meta.freshness).toBe("missing")
    expect(meta.stale).toBe(false)
  })

  it("distingue la date de la donnée de la date de récupération", () => {
    const priceAt = new Date("2026-12-04T21:00:00.000Z")
    const meta = buildMeta({
      endpoint: "/quote",
      origin: "database",
      availability: "available",
      fetchedAt: new Date("2026-12-06T11:59:00.000Z"),
      dataAt: priceAt,
      ttlSeconds: 900,
      now: NOW,
    })

    // Récupérée il y a une minute, mais le cours lui-même date de deux jours.
    expect(meta.ageSeconds).toBe(60)
    expect(meta.dataAt).toStrictEqual(priceAt)
  })

  it("marque comme absente une donnée jamais récupérée", () => {
    const meta = missingMeta("/stock/metric", 604_800)
    expect(meta.freshness).toBe("missing")
    expect(meta.fetchedAt).toBeNull()
    expect(meta.ageSeconds).toBeNull()
    expect(meta.availability).toBe("pending")
  })

  it("porte toujours la source et l'endpoint", () => {
    const meta = buildMeta({
      endpoint: "/stock/metric",
      origin: "provider",
      availability: "available",
      fetchedAt: NOW,
      ttlSeconds: 60,
      now: NOW,
    })

    expect(meta.source).toBe("finnhub")
    expect(meta.endpoint).toBe("/stock/metric")
    expect(meta.origin).toBe("provider")
  })
})

describe("availabilityFromCoverage", () => {
  it("traduit chaque état de couverture", () => {
    expect(availabilityFromCoverage(CoverageStatus.OK)).toBe("available")
    expect(availabilityFromCoverage(CoverageStatus.EMPTY)).toBe("empty")
    expect(availabilityFromCoverage(CoverageStatus.PREMIUM)).toBe("premium")
    expect(availabilityFromCoverage(CoverageStatus.NOT_FOUND)).toBe("not_found")
    expect(availabilityFromCoverage(CoverageStatus.ERROR)).toBe("error")
    expect(availabilityFromCoverage(CoverageStatus.RATE_LIMITED)).toBe("error")
    expect(availabilityFromCoverage(CoverageStatus.PENDING)).toBe("pending")
    expect(availabilityFromCoverage(null)).toBe("pending")
  })
})

describe("resolveFieldState", () => {
  it("distingue une valeur absente d'une donnée indisponible", () => {
    // La nuance demandée par le cadrage : une société sans dette n'a pas de
    // ratio d'endettement (valeur nulle), un objectif de cours est inaccessible
    // (restriction d'offre), un titre jamais enrichi n'a rien (indisponible).
    expect(resolveFieldState(0.5, "available")).toBe("value")
    expect(resolveFieldState(null, "available")).toBe("null")
    expect(resolveFieldState(null, "premium")).toBe("premium")
    expect(resolveFieldState(null, "pending")).toBe("unavailable")
    expect(resolveFieldState(null, "empty")).toBe("unavailable")
  })

  it("considère zéro comme une valeur", () => {
    expect(resolveFieldState(0, "available")).toBe("value")
  })
})

describe("isExpired", () => {
  it("considère expirée une donnée sans échéance", () => {
    expect(isExpired(null, NOW)).toBe(true)
    expect(isExpired(undefined, NOW)).toBe(true)
  })

  it("compare l'échéance à l'instant de référence", () => {
    expect(isExpired(new Date("2026-12-06T11:59:59.000Z"), NOW)).toBe(true)
    expect(isExpired(new Date("2026-12-06T12:00:01.000Z"), NOW)).toBe(false)
  })
})

/**
 * Classement de l'univers.
 *
 * Ces règles décident où part le quota : un type mal classé, et des milliers
 * d'appels sont dépensés pour des réponses vides, ou des sociétés restent
 * sans fondamentaux.
 */
describe("assetKindFromRawType", () => {
  it("reconnaît les libellés réellement publiés par le fournisseur", () => {
    expect(assetKindFromRawType("Common Stock")).toBe(AssetKind.STOCK)
    expect(assetKindFromRawType("ETP")).toBe(AssetKind.ETP)
    expect(assetKindFromRawType("ADR")).toBe(AssetKind.DEPOSITARY_RECEIPT)
    expect(assetKindFromRawType("NY Reg Shrs")).toBe(AssetKind.DEPOSITARY_RECEIPT)
    expect(assetKindFromRawType("REIT")).toBe(AssetKind.REIT)
    expect(assetKindFromRawType("Closed-End Fund")).toBe(AssetKind.CLOSED_END_FUND)
    expect(assetKindFromRawType("MLP")).toBe(AssetKind.PARTNERSHIP)
    expect(assetKindFromRawType("Equity WRT")).toBe(AssetKind.WARRANT)
    expect(assetKindFromRawType("Right")).toBe(AssetKind.RIGHT)
    expect(assetKindFromRawType("Unit")).toBe(AssetKind.UNIT)
  })

  it("retombe sur l'inconnu pour les types absents ou non référencés", () => {
    expect(assetKindFromRawType("PUBLIC")).toBe(AssetKind.UNKNOWN)
    expect(assetKindFromRawType("")).toBe(AssetKind.UNKNOWN)
    expect(assetKindFromRawType(null)).toBe(AssetKind.UNKNOWN)
  })
})

describe("enrichmentTierFor", () => {
  it("enrichit complètement les sociétés cotées", () => {
    expect(enrichmentTierFor(AssetKind.STOCK, true)).toBe(EnrichmentTier.FULL)
    expect(enrichmentTierFor(AssetKind.REIT, true)).toBe(EnrichmentTier.FULL)
  })

  it("limite les ETF aux données de prix", () => {
    // `profile2` leur renvoie un objet vide et `metric` 19 champs de prix :
    // dépenser neuf appels par ETF serait du gaspillage.
    expect(enrichmentTierFor(AssetKind.ETP, true)).toBe(EnrichmentTier.PRICE_ONLY)
  })

  it("écarte les dérivés sans entreprise derrière", () => {
    expect(enrichmentTierFor(AssetKind.WARRANT, true)).toBe(EnrichmentTier.EXCLUDED)
    expect(enrichmentTierFor(AssetKind.RIGHT, true)).toBe(EnrichmentTier.EXCLUDED)
    expect(enrichmentTierFor(AssetKind.UNIT, true)).toBe(EnrichmentTier.EXCLUDED)
  })

  it("écarte le gré à gré quelle que soit la nature de l'instrument", () => {
    expect(enrichmentTierFor(AssetKind.STOCK, false)).toBe(EnrichmentTier.EXCLUDED)
  })
})

describe("datasetsForTier", () => {
  it("couvre tous les jeux pour l'enrichissement complet", () => {
    const datasets = datasetsForTier(EnrichmentTier.FULL)
    expect(datasets).toContain("PROFILE")
    expect(datasets).toContain("FUNDAMENTALS")
    expect(datasets).toContain("RECOMMENDATIONS")
    expect(datasets).toContain("INSIDER_TRANSACTIONS")
  })

  it("se limite au prix et aux métriques pour les ETF", () => {
    expect([...datasetsForTier(EnrichmentTier.PRICE_ONLY)].sort()).toEqual(["FUNDAMENTALS", "QUOTE"])
  })

  it("ne demande rien pour les instruments écartés", () => {
    expect(datasetsForTier(EnrichmentTier.EXCLUDED)).toHaveLength(0)
  })
})

describe("shouldPromoteTier", () => {
  it("promeut un titre dont les métriques se révèlent fournies", () => {
    // Les 941 symboles sans type exploitable partent en « prix seul » ; ceux
    // qui publient des comptes doivent rejoindre l'enrichissement complet.
    expect(shouldPromoteTier(EnrichmentTier.PRICE_ONLY, 88)).toBe(true)
  })

  it("laisse les ETF où ils sont", () => {
    // Un ETF plafonne à 19 métriques, toutes de prix.
    expect(shouldPromoteTier(EnrichmentTier.PRICE_ONLY, 19)).toBe(false)
  })

  it("ne touche pas aux titres déjà complets ou écartés", () => {
    expect(shouldPromoteTier(EnrichmentTier.FULL, 97)).toBe(false)
    expect(shouldPromoteTier(EnrichmentTier.EXCLUDED, 97)).toBe(false)
  })
})
