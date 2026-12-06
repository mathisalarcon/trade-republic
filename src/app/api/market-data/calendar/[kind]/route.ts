import { dateParam, handle, readOptionsFrom } from "@/app/api/market-data/_lib/http"
import { marketData } from "@/lib/market-data"
import { MarketDataError } from "@/lib/market-data/errors"

/**
 * `GET /api/market-data/calendar/{kind}`
 *
 *   * `earnings` — publications de résultats, filtrables par `?symbol=` ;
 *   * `ipo` — introductions en bourse ;
 *   * `holidays` — jours fériés et séances écourtées de la place américaine ;
 *   * `capabilities` — ce que le calendrier peut contenir, et ce qu'il ne
 *     peut pas : le calendrier macroéconomique, les dividendes et les
 *     divisions d'actions sont réservés aux offres payantes.
 *
 * Plage par défaut pour `earnings` et `ipo` : la fenêtre synchronisée par le
 * worker (configurable). Une plage plus large déclenche un appel ciblé au
 * fournisseur, la base ne couvrant pas toute l'année.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ kind: string }> }
): Promise<Response> {
  const { kind } = await params
  const { searchParams } = new URL(request.url)
  const options = readOptionsFrom(searchParams)

  return handle(async () => {
    switch (kind) {
      case "earnings":
        return marketData.calendar.earnings(
          {
            from: dateParam(searchParams, "from"),
            to: dateParam(searchParams, "to"),
            symbol: searchParams.get("symbol") ?? undefined,
          },
          options
        )

      case "ipo":
        return marketData.calendar.ipo(
          { from: dateParam(searchParams, "from"), to: dateParam(searchParams, "to") },
          options
        )

      case "holidays":
        return marketData.calendar.holidays(options)

      case "capabilities":
        return marketData.calendar.capabilities()

      default:
        throw new MarketDataError("bad_request", `Calendrier inconnu : « ${kind} »`, {
          details: { available: ["earnings", "ipo", "holidays", "capabilities"] },
        })
    }
  })
}
