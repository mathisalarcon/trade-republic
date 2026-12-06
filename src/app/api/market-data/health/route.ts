import { handle } from "@/app/api/market-data/_lib/http"
import { marketData } from "@/lib/market-data"

/**
 * `GET /api/market-data/health`
 *
 * État complet du service : quota de la minute en cours et sa répartition,
 * progression de l'enrichissement par jeu de données, couverture de
 * l'univers, fraîcheur des jeux globaux, erreurs par endpoint sur les
 * vingt-quatre dernières heures, et avertissements.
 *
 * Aucun appel au fournisseur : la route reste consultable quand celui-ci est
 * injoignable, ce qui est précisément le moment où on la consulte.
 */
export async function GET(): Promise<Response> {
  return handle(() => marketData.monitoring.health())
}
