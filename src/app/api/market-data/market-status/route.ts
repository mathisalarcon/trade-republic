import { handle, readOptionsFrom } from "@/app/api/market-data/_lib/http"
import { marketData } from "@/lib/market-data"

/**
 * `GET /api/market-data/market-status`
 *
 * État de la séance américaine : ouverte ou fermée, phase en cours, jour
 * férié éventuel, fuseau de la place. À consulter avant de présenter un cours
 * comme récent — c'est cette donnée qui distingue une cotation en séance
 * d'une clôture de la veille.
 */
export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url)
  return handle(() => marketData.calendar.marketStatus(readOptionsFrom(searchParams)))
}
