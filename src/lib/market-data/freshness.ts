/**
 * Construction des métadonnées de provenance.
 *
 * Un seul endroit calcule l'âge, l'expiration et la fraîcheur d'une donnée :
 * sans quoi chaque service finirait par les estimer à sa façon, et deux
 * écrans d'Aurion pourraient afficher deux fraîcheurs différentes pour la
 * même ligne de base.
 */

import { CoverageStatus } from "@/generated/prisma/enums"
import { getConfig } from "@/lib/market-data/config"
import { addSeconds, secondsBetween } from "@/lib/market-data/time"
import type { Availability, DataOrigin, Freshness, SourceMeta } from "@/lib/market-data/types"

export type MetaInput = {
  endpoint: string | null
  origin: DataOrigin
  availability: Availability
  /** Date de l'appel au fournisseur. `null` si la donnée n'existe pas. */
  fetchedAt: Date | null
  /** Date propre à la donnée, quand elle diffère de `fetchedAt`. */
  dataAt?: Date | null
  ttlSeconds: number
  notes?: string[]
  /** Instant de référence. Paramétrable pour rendre les tests déterministes. */
  now?: Date
}

/** Assemble les métadonnées servies avec une donnée. */
export function buildMeta(input: MetaInput): SourceMeta {
  const now = input.now ?? new Date()
  const { fetchedAt, ttlSeconds } = input

  const ageSeconds = fetchedAt === null ? null : Math.max(0, secondsBetween(fetchedAt, now))
  const expiresAt = fetchedAt === null ? null : addSeconds(fetchedAt, ttlSeconds)
  const freshness = resolveFreshness(input.availability, ageSeconds, ttlSeconds)

  return {
    source: getConfig().provider.name,
    endpoint: input.endpoint,
    origin: input.origin,
    availability: input.availability,
    fetchedAt,
    dataAt: input.dataAt ?? null,
    ageSeconds,
    ttlSeconds,
    expiresAt,
    freshness,
    stale: freshness === "stale",
    notes: input.notes ?? [],
  }
}

/**
 * Fraîcheur d'une donnée.
 *
 * Une donnée réservée aux offres payantes n'est jamais « périmée » : elle est
 * absente, et le restera. La nuance compte pour l'agent, qui ne doit pas
 * attendre un rafraîchissement qui n'arrivera pas.
 */
function resolveFreshness(
  availability: Availability,
  ageSeconds: number | null,
  ttlSeconds: number
): Freshness {
  if (ageSeconds === null) return "missing"
  if (availability === "premium" || availability === "not_found") return "missing"
  return ageSeconds <= ttlSeconds ? "fresh" : "stale"
}

/** Métadonnées d'une donnée absente. */
export function missingMeta(
  endpoint: string | null,
  ttlSeconds: number,
  availability: Availability = "pending",
  notes: string[] = []
): SourceMeta {
  return buildMeta({
    endpoint,
    origin: "none",
    availability,
    fetchedAt: null,
    ttlSeconds,
    notes,
  })
}

/** Traduit l'état de couverture stocké en disponibilité exposée. */
export function availabilityFromCoverage(status: CoverageStatus | null | undefined): Availability {
  switch (status) {
    case CoverageStatus.OK:
      return "available"
    case CoverageStatus.EMPTY:
      return "empty"
    case CoverageStatus.PREMIUM:
      return "premium"
    case CoverageStatus.NOT_FOUND:
      return "not_found"
    case CoverageStatus.ERROR:
    case CoverageStatus.RATE_LIMITED:
      return "error"
    case CoverageStatus.SKIPPED:
    case CoverageStatus.PENDING:
    case null:
    case undefined:
      return "pending"
    default:
      return "pending"
  }
}

/** `true` si la donnée mérite un appel au fournisseur. */
export function isExpired(expiresAt: Date | null | undefined, now: Date = new Date()): boolean {
  if (!expiresAt) return true
  return expiresAt.getTime() <= now.getTime()
}
