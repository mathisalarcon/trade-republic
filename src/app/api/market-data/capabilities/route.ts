import { handle } from "@/app/api/market-data/_lib/http"
import { marketData } from "@/lib/market-data"

/**
 * `GET /api/market-data/capabilities`
 *
 * Carte des capacités du fournisseur sur l'offre en cours, établie par appels
 * réels et non déduite de la documentation. Chaque entrée porte son endpoint,
 * son statut (`available`, `premium`, `unsupported`) et la raison constatée.
 */
export async function GET(): Promise<Response> {
  return handle(async () => marketData.monitoring.capabilities())
}
