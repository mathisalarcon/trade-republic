import { handle } from "@/app/api/market-data/_lib/http"
import { marketData } from "@/lib/market-data"

/**
 * `GET /api/market-data/quota`
 *
 * Consommation de la minute en cours, ventilée par priorité, avec les
 * créneaux restants pour une demande prioritaire et pour la synchronisation
 * de fond. `providerRemaining` reprend l'en-tête `x-ratelimit-remaining` du
 * fournisseur, qui fait foi en cas de divergence.
 */
export async function GET(): Promise<Response> {
  return handle(() => marketData.monitoring.quota())
}
