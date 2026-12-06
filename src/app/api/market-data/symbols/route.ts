import { handle, intParam } from "@/app/api/market-data/_lib/http"
import { marketData } from "@/lib/market-data"

/**
 * `GET /api/market-data/symbols?q=apple&limit=20&includeOtc=1`
 *
 * Recherche dans le catalogue local. Aucun appel au fournisseur : les 31 000
 * symboles américains sont déjà en base, et la recherche ne consomme donc
 * aucun quota.
 *
 * Sans `q`, renvoie la photographie du catalogue — volumétrie par nature
 * d'instrument, par place et par niveau d'enrichissement.
 */
export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url)
  const query = searchParams.get("q")?.trim() ?? ""

  if (query === "") {
    return handle(() => marketData.catalog.stats())
  }

  return handle(() =>
    marketData.catalog.search(query, {
      limit: intParam(searchParams, "limit", 20, { min: 1, max: 100 }),
      listedOnly: searchParams.get("includeOtc") !== "1",
    })
  )
}
