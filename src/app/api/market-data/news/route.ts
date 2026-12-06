import { handle, intParam, readOptionsFrom } from "@/app/api/market-data/_lib/http"
import { marketData } from "@/lib/market-data"

/**
 * `GET /api/market-data/news`
 *
 * Flux général d'actualités de marché, rafraîchi périodiquement par le
 * worker. Pour les actualités d'une entreprise, utiliser
 * `/api/market-data/symbols/{symbole}/news`, qui accepte une plage de dates.
 *
 * L'analyse de sentiment, les communiqués de presse et le sentiment social
 * sont réservés aux offres payantes du fournisseur.
 */
export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url)

  return handle(() =>
    marketData.news.general({
      ...readOptionsFrom(searchParams),
      category: searchParams.get("category") ?? undefined,
      limit: intParam(searchParams, "limit", 30, { min: 1, max: 200 }),
    })
  )
}
