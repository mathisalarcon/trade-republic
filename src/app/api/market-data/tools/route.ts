import { assertAuthorized, handle } from "@/app/api/market-data/_lib/http"
import { MarketDataError } from "@/lib/market-data/errors"
import { executeTool, getToolDefinitions, listToolNames } from "@/lib/market-data/agent/tools"

/**
 * `GET /api/market-data/tools`
 *
 * Définitions des outils du service, au format attendu par l'API Claude
 * (`name`, `description`, `input_schema`). Un agent hébergé ailleurs peut
 * donc les déclarer sans importer le code du projet.
 *
 * L'agent de trading d'Aurion, lui, tournera dans le même processus : il
 * importera `@/lib/market-data/agent/tools` directement, sans passer par HTTP.
 */
export async function GET(): Promise<Response> {
  return handle(async () => ({
    tools: getToolDefinitions(),
    usage:
      "POST sur cette même route avec {\"name\": \"<outil>\", \"input\": { … }} " +
      "pour exécuter un outil et recevoir son résultat.",
  }))
}

/**
 * `POST /api/market-data/tools`
 *
 * Exécute un outil par son nom. Le résultat est celui de l'appel de fonction
 * correspondant, enveloppe de provenance comprise.
 *
 * Les erreurs conservent leur code de domaine (`premium`, `quota_exhausted`,
 * `not_found`…) : c'est ce qui permet à l'agent de décider s'il doit
 * renoncer, attendre, ou se contenter de la donnée en base.
 */
export async function POST(request: Request): Promise<Response> {
  assertAuthorized(request)

  return handle(async () => {
    const text = await request.text()

    let body: { name?: unknown; input?: unknown }
    try {
      body = text.trim() === "" ? {} : (JSON.parse(text) as { name?: unknown; input?: unknown })
    } catch {
      throw new MarketDataError("bad_request", "Corps de requête JSON invalide")
    }

    if (typeof body.name !== "string") {
      throw new MarketDataError("bad_request", "Le champ `name` est obligatoire", {
        details: { available: listToolNames() },
      })
    }

    const input =
      body.input && typeof body.input === "object" && !Array.isArray(body.input)
        ? (body.input as Record<string, unknown>)
        : {}

    return { name: body.name, result: await executeTool(body.name, input) }
  })
}
