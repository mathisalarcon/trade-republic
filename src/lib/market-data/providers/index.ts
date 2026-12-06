/**
 * Registre des fournisseurs.
 *
 * Point d'indirection volontaire : les services métier appellent
 * `getProvider()` et ignorent qui répond. Ajouter un fournisseur consiste à
 * l'enregistrer ici et à renseigner `MARKET_DATA_PROVIDER` — aucun service,
 * aucun dépôt, aucune route n'a à être modifié.
 */

import { finnhubProvider } from "@/lib/market-data/providers/finnhub/provider"
import type { MarketDataProvider } from "@/lib/market-data/providers/types"

const PROVIDERS: Record<string, MarketDataProvider> = {
  finnhub: finnhubProvider,
}

/** Fournisseur actif. */
export function getProvider(): MarketDataProvider {
  const name = process.env.MARKET_DATA_PROVIDER?.trim() || "finnhub"
  const provider = PROVIDERS[name]

  if (!provider) {
    throw new Error(
      `Fournisseur « ${name} » inconnu. Fournisseurs enregistrés : ${Object.keys(PROVIDERS).join(", ")}.`
    )
  }
  return provider
}

/** Noms des fournisseurs enregistrés. */
export function listProviders(): string[] {
  return Object.keys(PROVIDERS)
}

export type { MarketDataProvider } from "@/lib/market-data/providers/types"
