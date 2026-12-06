import { handle } from "@/app/api/market-data/_lib/http"
import { marketData } from "@/lib/market-data"
import { MarketDataError } from "@/lib/market-data/errors"
import type { ScreenerQuery } from "@/lib/market-data/services/screener"

/**
 * `POST /api/market-data/screener`
 *
 * Exécute une requête de screening sur la base locale. Aucun appel au
 * fournisseur, aucun quota consommé : la requête peut balayer tout l'univers.
 *
 * ```json
 * {
 *   "conditions": [
 *     { "field": "marketCapMillions", "operator": "gte", "value": 2000 },
 *     { "field": "peTtm", "operator": "between", "value": [5, 20] },
 *     { "match": "any", "conditions": [
 *       { "field": "industry", "operator": "eq", "value": "Technology" },
 *       { "field": "industry", "operator": "eq", "value": "Healthcare" }
 *     ]}
 *   ],
 *   "rank": [
 *     { "field": "roeTtm", "weight": 2 },
 *     { "field": "peTtm", "weight": 1, "direction": "asc" }
 *   ],
 *   "maxAge": { "fundamentals": 604800 },
 *   "minMetricCount": 40,
 *   "limit": 25
 * }
 * ```
 *
 * `POST` et non `GET` : une requête de screening est un document structuré,
 * pas une liste de paramètres — l'exprimer en chaîne de requête la rendrait
 * illisible et limitée en taille.
 */
export async function POST(request: Request): Promise<Response> {
  return handle(async () => {
    const text = await request.text()

    let query: ScreenerQuery = {}
    if (text.trim() !== "") {
      try {
        query = JSON.parse(text) as ScreenerQuery
      } catch {
        throw new MarketDataError("bad_request", "Corps de requête JSON invalide")
      }
    }

    return marketData.screener.run(query)
  })
}

/**
 * `GET /api/market-data/screener`
 *
 * Rappelle la méthode attendue et renvoie les champs disponibles, pour qu'un
 * appel exploratoire ne reste pas sans réponse utile.
 */
export async function GET(): Promise<Response> {
  return handle(async () => ({
    message:
      "Envoyez une requête POST avec un corps JSON décrivant les conditions, " +
      "le tri et le classement. Les champs disponibles sont listés ci-dessous " +
      "et sur /api/market-data/screener/fields.",
    fields: marketData.screener.fields(),
  }))
}
