/**
 * Worker de synchronisation — point d'entrée du processus.
 *
 * Indépendant de Next : il se lance seul, se supervise avec PM2 et ne partage
 * avec l'application que la base de données. C'est ce découplage qui permet
 * de redémarrer l'un sans interrompre l'autre, et au worker de travailler
 * pendant des heures sans requête HTTP pour le maintenir en vie.
 *
 * Utilisation :
 *
 *   npm run market-data:sync                      # boucle continue
 *   npm run market-data:sync -- --once            # un seul passage
 *   npm run market-data:sync -- --job=catalog     # catalogue seul, puis sortie
 *   npm run market-data:sync -- --job=enrichment  # enrichissement seul
 *   pm2 start ecosystem.config.cjs                # sous supervision
 *
 * Arrêt : `SIGINT` ou `SIGTERM` interrompent la boucle entre deux appels,
 * ferment le pool de connexions et sortent proprement. L'avancement est
 * persisté en base à chaque lot, donc un arrêt brutal ne coûte au pire qu'un
 * lot à refaire.
 */

import "dotenv/config"
import { disconnectPrisma } from "@/lib/db/client"
import { getConfig } from "@/lib/market-data/config"
import { syncCatalog } from "@/lib/market-data/services/catalog"
import { ALL_JOBS, runSyncLoop, type JobName } from "@/lib/market-data/sync/runner"

type Args = {
  once: boolean
  jobs: JobName[]
  catalogOnly: boolean
  help: boolean
}

function parseArgs(argv: readonly string[]): Args {
  const args: Args = { once: false, jobs: ALL_JOBS, catalogOnly: false, help: false }

  for (const argument of argv) {
    if (argument === "--once") args.once = true
    else if (argument === "--help" || argument === "-h") args.help = true
    else if (argument.startsWith("--job=")) {
      const value = argument.slice("--job=".length)
      if (value === "catalog") {
        args.catalogOnly = true
        args.once = true
      } else if ((ALL_JOBS as string[]).includes(value)) {
        args.jobs = [value as JobName]
        args.once = value === "maintenance" ? true : args.once
      } else {
        throw new Error(
          `Tâche inconnue : « ${value} ». Valeurs acceptées : catalog, ${ALL_JOBS.join(", ")}.`
        )
      }
    }
  }

  return args
}

const USAGE = `
Worker de synchronisation market-data.

  --once              Un seul passage, puis sortie.
  --job=catalog       Synchronise le catalogue de symboles, puis sort.
  --job=global        Jeux globaux : jours fériés, séance, calendriers, actualités.
  --job=close         Relevé des cours de clôture de la séance.
  --job=enrichment    Enrichissement fondamental de l'univers.
  --job=maintenance   Purge des données d'exploitation, puis sortie.
  --help              Affiche ce message.

Sans option, la boucle enchaîne les quatre tâches en continu et respecte la
réserve de quota laissée aux demandes prioritaires.
`.trim()

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2))

  if (args.help) {
    console.log(USAGE)
    return 0
  }

  const config = getConfig()
  if (!config.provider.apiKey) {
    console.error(
      "[market-data] FINNHUB_API_KEY est absente. Renseignez-la dans `.env` avant de lancer le worker."
    )
    return 1
  }

  const controller = new AbortController()
  let stopping = false

  const stop = (signal: string) => {
    if (stopping) {
      // Deuxième signal : l'utilisateur insiste, on sort sans attendre.
      console.log(`[market-data] ${signal} reçu de nouveau — sortie immédiate`)
      process.exit(130)
    }
    stopping = true
    console.log(`[market-data] ${signal} reçu — arrêt après l'appel en cours`)
    controller.abort()
  }

  process.on("SIGINT", () => stop("SIGINT"))
  process.on("SIGTERM", () => stop("SIGTERM"))

  try {
    if (args.catalogOnly) {
      const result = await syncCatalog({ priority: "sync", signal: controller.signal })
      console.log(
        `[market-data] catalogue synchronisé : ${result.received} symboles reçus, ` +
          `${result.written} lignes écrites, ${result.deactivated} désactivées, ` +
          `${result.coverageRowsCreated} lignes de suivi créées (${result.durationMs} ms)`
      )
      return 0
    }

    await runSyncLoop({ jobs: args.jobs, once: args.once, signal: controller.signal })
    return 0
  } catch (error) {
    console.error("[market-data] arrêt sur erreur :", error instanceof Error ? error.message : error)
    return 1
  } finally {
    await disconnectPrisma().catch(() => undefined)
  }
}

main()
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    console.error("[market-data] erreur non rattrapée :", error)
    process.exit(1)
  })
