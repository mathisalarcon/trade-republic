import { assertAuthorized, handle } from "@/app/api/market-data/_lib/http"
import { marketData } from "@/lib/market-data"
import { MarketDataError } from "@/lib/market-data/errors"
import type { Dataset } from "@/generated/prisma/enums"

/**
 * `POST /api/market-data/symbols/{symbole}/refresh`
 *
 * Force la mise à jour d'un titre. Corps attendu, tous les champs optionnels :
 *
 * ```json
 * { "mode": "await" | "background", "datasets": ["FUNDAMENTALS", "QUOTE"] }
 * ```
 *
 * `await` exécute les appels immédiatement et répond quand c'est fait ;
 * `background` place le titre en tête de la file du worker et répond aussitôt.
 * Dans les deux cas la demande est prioritaire : la synchronisation de fond
 * est suspendue le temps nécessaire.
 *
 * Route en `POST` parce qu'elle consomme du quota et modifie l'état de la
 * base — un `GET` serait rejouable par un préchargement de navigateur.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ symbol: string }> }
): Promise<Response> {
  const { symbol } = await params
  assertAuthorized(request)

  return handle(async () => {
    const body = await readBody(request)
    const mode = body.mode === "background" ? "background" : "await"

    return marketData.refresh.symbol(symbol, {
      mode,
      priority: "agent",
      datasets: Array.isArray(body.datasets) ? (body.datasets as Dataset[]) : undefined,
    })
  })
}

async function readBody(request: Request): Promise<{ mode?: string; datasets?: unknown }> {
  const text = await request.text()
  if (text.trim() === "") return {}

  try {
    return JSON.parse(text) as { mode?: string; datasets?: unknown }
  } catch {
    throw new MarketDataError("bad_request", "Corps de requête JSON invalide")
  }
}
