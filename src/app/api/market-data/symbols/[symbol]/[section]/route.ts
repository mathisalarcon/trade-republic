import {
  dateParam,
  handle,
  intParam,
  readOptionsFrom,
} from "@/app/api/market-data/_lib/http"
import { marketData } from "@/lib/market-data"
import { MarketDataError } from "@/lib/market-data/errors"

/**
 * `GET /api/market-data/symbols/{symbole}/{section}`
 *
 * Sections disponibles :
 *
 *   * `quote` — dernier cours connu, avec séance d'appartenance et état du
 *     marché à l'observation ;
 *   * `fundamentals` — ratios, séries et réponse brute du fournisseur ;
 *   * `profile` — secteur, capitalisation, devise, place, introduction ;
 *   * `analysts` — consensus et son historique ;
 *   * `earnings` — surprises de résultats passées ;
 *   * `insiders` — transactions déclarées et sentiment mensuel ;
 *   * `filings` — dépôts réglementaires ;
 *   * `peers` — pairs sectoriels publiés par le fournisseur ;
 *   * `news` — actualités de l'entreprise sur une plage de dates ;
 *   * `history` — historique de clôtures accumulé par le service.
 *
 * Paramètres communs : `?refresh=1` pour forcer un appel au fournisseur,
 * `?cacheOnly=1` pour l'interdire, `?priority=agent` pour passer devant la
 * synchronisation de fond.
 *
 * Toutes ces sections sont regroupées dans un seul handler à dessein : elles
 * partagent exactement le même contrat (résolution du titre, politique de
 * lecture, enveloppe de provenance), et les séparer en dix fichiers n'aurait
 * fait que dupliquer ce contrat dix fois.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ symbol: string; section: string }> }
): Promise<Response> {
  const { symbol, section } = await params
  const { searchParams } = new URL(request.url)
  const options = readOptionsFrom(searchParams)

  return handle(async () => {
    switch (section) {
      case "quote":
        return marketData.prices.quote(symbol, options)

      case "fundamentals":
        return marketData.company.fundamentals(symbol, options)

      case "profile":
        return marketData.company.profile(symbol, options)

      case "analysts":
        return marketData.company.analysts(symbol, options)

      case "earnings":
        return marketData.company.earnings(symbol, options)

      case "insiders":
        return marketData.company.insiders(symbol, options)

      case "filings":
        return marketData.company.filings(symbol, {
          ...options,
          limit: intParam(searchParams, "limit", 25, { min: 1, max: 100 }),
        })

      case "peers":
        return marketData.company.peers(symbol, options)

      case "news":
        return marketData.news.company(
          symbol,
          {
            from: dateParam(searchParams, "from"),
            to: dateParam(searchParams, "to"),
            limit: intParam(searchParams, "limit", 25, { min: 1, max: 250 }),
          },
          options
        )

      case "history":
        return marketData.prices.history(symbol, {
          from: dateParam(searchParams, "from"),
          to: dateParam(searchParams, "to"),
          limit: intParam(searchParams, "limit", 365, { min: 1, max: 5000 }),
        })

      default:
        throw new MarketDataError("bad_request", `Section inconnue : « ${section} »`, {
          details: {
            available: [
              "quote",
              "fundamentals",
              "profile",
              "analysts",
              "earnings",
              "insiders",
              "filings",
              "peers",
              "news",
              "history",
            ],
          },
        })
    }
  })
}
