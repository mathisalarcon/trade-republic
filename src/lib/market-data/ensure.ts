/**
 * Orchestration cache / TTL / fournisseur.
 *
 * Tous les services de lecture suivent la même séquence : lire la couverture,
 * décider s'il faut appeler le fournisseur, appeler, persister, requalifier.
 * Elle est écrite une seule fois ici — sans quoi chaque service
 * réimplémenterait sa propre notion de « périmé », et la politique de quota
 * finirait par différer d'un endpoint à l'autre.
 *
 * Deux comportements méritent d'être explicités, parce qu'ils sont des choix
 * et pas des évidences :
 *
 *   * **Un échec ne fait pas disparaître la donnée.** Quand le quota est
 *     saturé ou le fournisseur en panne, la donnée précédemment stockée est
 *     servie, marquée périmée, avec la raison en clair dans `meta.notes`.
 *     Une erreur opaque obligerait l'agent à décider sans rien ; une donnée
 *     datée et annoncée comme telle lui laisse le choix.
 *   * **Un jeu réservé aux offres payantes n'est jamais retenté.** La
 *     capacité est connue, le résultat l'est aussi : insister coûterait du
 *     quota pour un 403 certain.
 */

import {
  CoverageStatus,
  type Dataset,
  type EnrichmentTier,
  type GlobalDataset,
} from "@/generated/prisma/enums"
import { prisma } from "@/lib/db/client"
import { ttlForDataset, ttlForGlobalDataset } from "@/lib/market-data/config"
import {
  markFailure,
  markGlobalFailure,
  markGlobalSuccess,
  markSuccess,
  readCoverage,
  readGlobalState,
  type CoverageRecord,
  type GlobalStateRecord,
} from "@/lib/market-data/coverage"
import { MarketDataError, toMarketDataError, type MarketDataErrorCode } from "@/lib/market-data/errors"
import { availabilityFromCoverage, buildMeta, isExpired } from "@/lib/market-data/freshness"
import { getProvider } from "@/lib/market-data/providers"
import { capabilityOf } from "@/lib/market-data/providers/finnhub/capabilities"
import type { CapabilityKey, ProviderCallContext } from "@/lib/market-data/providers/types"
import type { DataOrigin, ReadOptions, SourceMeta } from "@/lib/market-data/types"

/** Identité minimale d'un titre, suffisante pour tous les services. */
export type SymbolRef = {
  id: number
  symbol: string
  displaySymbol: string | null
  description: string | null
  assetKind: string
  enrichmentTier: EnrichmentTier
  mic: string | null
  currency: string | null
  isListed: boolean
}

const SYMBOL_SELECT = {
  id: true,
  symbol: true,
  displaySymbol: true,
  description: true,
  assetKind: true,
  enrichmentTier: true,
  mic: true,
  currency: true,
  isListed: true,
} as const

/** Cherche un titre au catalogue local. */
export async function findSymbol(symbol: string): Promise<SymbolRef | null> {
  return prisma.symbol.findUnique({
    where: { symbol: symbol.trim().toUpperCase() },
    select: SYMBOL_SELECT,
  })
}

/**
 * Résout un titre, ou échoue avec un message actionnable.
 *
 * Le catalogue est la porte d'entrée du service : un symbole absent signifie
 * soit qu'il n'existe pas chez le fournisseur, soit que le catalogue n'a
 * jamais été synchronisé. Le message distingue les deux — un « not found »
 * sec sur une base vide enverrait sur une fausse piste.
 */
export async function resolveSymbol(symbol: string): Promise<SymbolRef> {
  const found = await findSymbol(symbol)
  if (found) return found

  const catalogSize = await prisma.symbol.count()
  if (catalogSize === 0) {
    throw new MarketDataError(
      "not_found",
      "Le catalogue local est vide. Lancez `npm run market-data:sync -- --job=catalog` " +
        "avant d'interroger un titre.",
      { details: { symbol } }
    )
  }

  throw new MarketDataError("not_found", `Symbole « ${symbol} » inconnu du catalogue`, {
    details: { symbol, catalogSize },
  })
}

/**
 * Spécification d'un jeu de données : comment le récupérer, comment le
 * stocker. Le reste — quota, TTL, erreurs, couverture — est générique.
 */
export type DatasetSpec<T> = {
  dataset: Dataset
  capability: CapabilityKey
  /** Appel au fournisseur. Le contexte porte la priorité et l'annulation. */
  fetch(ref: SymbolRef, context: ProviderCallContext): Promise<T>
  /**
   * Écriture en base. Renvoie le nombre de champs obtenus (mesure de
   * complétude) et si la réponse est vide côté fournisseur — une absence de
   * donnée n'est pas un échec.
   *
   * Déclarée en syntaxe de méthode à dessein : les paramètres y sont
   * bivariants, ce qui permet de rassembler des spécifications de types
   * différents dans un même registre (`DATASET_SPECS`) sans perdre la
   * vérification de type à chaque point d'appel, où `ensureDataset` reste
   * générique.
   */
  persist(ref: SymbolRef, data: T, fetchedAt: Date): Promise<{ fieldCount: number; empty: boolean }>
}

export type EnsureOutcome = {
  coverage: CoverageRecord
  /** `true` si un appel au fournisseur a eu lieu. */
  fetched: boolean
  /** Classe d'erreur si l'appel a échoué, `null` sinon. */
  errorCode: MarketDataErrorCode | null
  errorMessage: string | null
  endpoint: string | null
}

/**
 * Garantit qu'un jeu de données est aussi à jour que la politique l'exige.
 *
 * Ne lève pas d'exception sur échec de récupération : l'issue est décrite
 * dans le résultat, à charge de l'appelant de servir ce qu'il a. Les seules
 * exceptions qui traversent sont celles qui désignent une erreur de notre
 * côté — symbole inconnu, requête mal formée.
 */
export async function ensureDataset<T>(
  ref: SymbolRef,
  spec: DatasetSpec<T>,
  options: ReadOptions = {}
): Promise<EnsureOutcome> {
  const policy = options.policy ?? "cache-first"
  const priority = options.priority ?? "interactive"
  const capability = capabilityOf(spec.capability)
  const endpoint = capability.endpoint

  let coverage = await readCoverage(ref.id, spec.dataset)

  const base: EnsureOutcome = { coverage, fetched: false, errorCode: null, errorMessage: null, endpoint }

  if (policy === "cache-only") return base

  // Capacité payante : le résultat est connu, aucun appel n'est tenté.
  if (capability.status !== "available") {
    if (coverage.status !== CoverageStatus.PREMIUM) {
      coverage = await markFailure(ref.id, spec.dataset, "premium")
    }
    return { ...base, coverage, errorCode: "premium", errorMessage: capability.note ?? null }
  }

  // Un jeu déjà classé payant n'est repris qu'après le long report prévu à
  // cet effet — typiquement après un changement d'offre.
  if (coverage.status === CoverageStatus.PREMIUM && !isExpired(coverage.expiresAt)) {
    return { ...base, coverage, errorCode: "premium" }
  }

  const needsFetch = policy === "force-refresh" || coverage.fetchedAt === null || isExpired(coverage.expiresAt)
  if (!needsFetch) return base

  const context: ProviderCallContext = {
    priority,
    symbol: ref.symbol,
    signal: options.timeoutMs ? AbortSignal.timeout(options.timeoutMs) : undefined,
  }

  try {
    const fetchedAt = new Date()
    const data = await spec.fetch(ref, context)
    const persisted = await spec.persist(ref, data, fetchedAt)
    coverage = await markSuccess(ref.id, spec.dataset, {
      fieldCount: persisted.fieldCount,
      empty: persisted.empty,
      fetchedAt,
    })
    return { coverage, fetched: true, errorCode: null, errorMessage: null, endpoint }
  } catch (error) {
    const normalized = toMarketDataError(error, endpoint)

    if (normalized.code === "bad_request") throw normalized

    coverage = await markFailure(ref.id, spec.dataset, normalized.code)
    return {
      coverage,
      fetched: false,
      errorCode: normalized.code,
      errorMessage: normalized.message,
      endpoint,
    }
  }
}

/** Métadonnées de provenance déduites d'une issue de `ensureDataset`. */
export function metaFromOutcome(
  dataset: Dataset,
  outcome: EnsureOutcome,
  options: { hasData: boolean; dataAt?: Date | null; notes?: string[] } = { hasData: false }
): SourceMeta {
  const notes = [...(options.notes ?? [])]

  if (outcome.errorCode !== null) {
    notes.push(describeFailure(outcome))
  }

  const origin: DataOrigin = !options.hasData ? "none" : outcome.fetched ? "provider" : "database"

  return buildMeta({
    endpoint: outcome.endpoint,
    origin,
    availability: availabilityFromCoverage(outcome.coverage.status),
    fetchedAt: outcome.coverage.fetchedAt,
    dataAt: options.dataAt ?? null,
    ttlSeconds: ttlForDataset(dataset),
    notes,
  })
}

// ---------------------------------------------------------------------------
// Jeux de données globaux
// ---------------------------------------------------------------------------

/**
 * Spécification d'un jeu de données non rattaché à un symbole : catalogue,
 * flux général d'actualités, calendriers, état des marchés.
 */
export type GlobalSpec<T> = {
  dataset: GlobalDataset
  capability: CapabilityKey
  fetch(context: ProviderCallContext): Promise<T>
  persist(data: T, fetchedAt: Date): Promise<{ itemCount: number }>
}

export type GlobalEnsureOutcome = {
  state: GlobalStateRecord
  fetched: boolean
  errorCode: MarketDataErrorCode | null
  errorMessage: string | null
  endpoint: string | null
}

/**
 * Même logique que `ensureDataset`, pour un jeu global.
 *
 * `force` permet de court-circuiter le TTL sans passer par `force-refresh` —
 * utile quand la plage demandée dépasse celle déjà stockée : la donnée en
 * base est fraîche, mais elle ne couvre pas la question posée.
 */
export async function ensureGlobalDataset<T>(
  spec: GlobalSpec<T>,
  options: ReadOptions = {},
  force = false
): Promise<GlobalEnsureOutcome> {
  const policy = options.policy ?? "cache-first"
  const priority = options.priority ?? "interactive"
  const capability = capabilityOf(spec.capability)
  const endpoint = capability.endpoint

  let state = await readGlobalState(spec.dataset)
  const base: GlobalEnsureOutcome = {
    state,
    fetched: false,
    errorCode: null,
    errorMessage: null,
    endpoint,
  }

  if (policy === "cache-only") return base

  if (capability.status !== "available") {
    return { ...base, errorCode: "premium", errorMessage: capability.note ?? null }
  }

  const needsFetch =
    force || policy === "force-refresh" || state.fetchedAt === null || isExpired(state.expiresAt)
  if (!needsFetch) return base

  const context: ProviderCallContext = {
    priority,
    signal: options.timeoutMs ? AbortSignal.timeout(options.timeoutMs) : undefined,
  }

  try {
    const fetchedAt = new Date()
    const data = await spec.fetch(context)
    const persisted = await spec.persist(data, fetchedAt)
    await markGlobalSuccess(spec.dataset, { itemCount: persisted.itemCount, fetchedAt })
    state = await readGlobalState(spec.dataset)
    return { state, fetched: true, errorCode: null, errorMessage: null, endpoint }
  } catch (error) {
    const normalized = toMarketDataError(error, endpoint)
    if (normalized.code === "bad_request") throw normalized

    await markGlobalFailure(spec.dataset, normalized.code)
    state = await readGlobalState(spec.dataset)
    return {
      state,
      fetched: false,
      errorCode: normalized.code,
      errorMessage: normalized.message,
      endpoint,
    }
  }
}

/** Métadonnées de provenance d'un jeu global. */
export function metaFromGlobalOutcome(
  dataset: GlobalDataset,
  outcome: GlobalEnsureOutcome,
  options: { hasData: boolean; dataAt?: Date | null; notes?: string[] }
): SourceMeta {
  const notes = [...(options.notes ?? [])]
  if (outcome.errorCode !== null) {
    notes.push(
      describeFailure({
        coverage: {
          status: CoverageStatus.PENDING,
          fieldCount: null,
          fetchedAt: outcome.state.fetchedAt,
          expiresAt: outcome.state.expiresAt,
          attempts: 0,
          lastErrorCode: outcome.errorCode,
          lastErrorAt: outcome.state.lastErrorAt,
        },
        fetched: outcome.fetched,
        errorCode: outcome.errorCode,
        errorMessage: outcome.errorMessage,
        endpoint: outcome.endpoint,
      })
    )
  }

  return buildMeta({
    endpoint: outcome.endpoint,
    origin: !options.hasData ? "none" : outcome.fetched ? "provider" : "database",
    availability: availabilityFromCoverage(outcome.state.status),
    fetchedAt: outcome.state.fetchedAt,
    dataAt: options.dataAt ?? null,
    ttlSeconds: ttlForGlobalDataset(dataset),
    notes,
  })
}

/** Formule lisible d'un échec, destinée à `meta.notes`. */
function describeFailure(outcome: EnsureOutcome): string {
  switch (outcome.errorCode) {
    case "premium":
      return `Donnée réservée aux offres payantes de ${getProvider().name}${
        outcome.endpoint ? ` (${outcome.endpoint})` : ""
      }. ${outcome.errorMessage ?? ""}`.trim()
    case "quota_exhausted":
      return "Quota fournisseur saturé : donnée servie depuis la base, non rafraîchie."
    case "rate_limited":
      return "Limite de débit du fournisseur atteinte : donnée servie depuis la base."
    case "not_found":
      return "Titre inconnu du fournisseur sur ce jeu de données."
    case "timeout":
      return "Délai dépassé : donnée servie depuis la base."
    default:
      return `Échec de rafraîchissement (${outcome.errorCode}) : donnée servie depuis la base.`
  }
}
