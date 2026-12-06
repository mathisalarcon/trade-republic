import { handle, readOptionsFrom } from "@/app/api/market-data/_lib/http"
import { marketData } from "@/lib/market-data"

/**
 * `GET /api/market-data/symbols/AAPL`
 *
 * Dossier complet d'un titre : identité, profil, fondamentaux, consensus
 * d'analystes, surprises de résultats, initiés et pairs. Chaque section porte
 * sa propre fraîcheur — une fraîcheur globale serait fausse pour la moitié
 * des champs, les TTL allant de quinze minutes pour un cours à trente jours
 * pour un profil.
 *
 * `?refresh=1` force le rafraîchissement de toutes les sections, ce qui
 * consomme autant d'appels qu'il y a de jeux de données. Préférer la route
 * `refresh` pour cibler un sous-ensemble.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ symbol: string }> }
): Promise<Response> {
  const { symbol } = await params
  const { searchParams } = new URL(request.url)

  return handle(() => marketData.company.overview(symbol, readOptionsFrom(searchParams)))
}
