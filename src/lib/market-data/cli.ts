/**
 * Outil en ligne de commande du service `market-data`.
 *
 * Destiné à l'exploitation : vérifier l'état du service, retester la
 * disponibilité réelle des endpoints après un changement d'offre, lancer un
 * screening, forcer un rafraîchissement, purger les données.
 *
 *   npm run market-data -- health
 *   npm run market-data -- quota
 *   npm run market-data -- capabilities
 *   npm run market-data -- capabilities --probe     # teste réellement les endpoints
 *   npm run market-data -- refresh AAPL
 *   npm run market-data -- refresh AAPL --background
 *   npm run market-data -- screener '{"conditions":[{"field":"peTtm","operator":"lt","value":15}]}'
 *   npm run market-data -- purge --confirm
 */

import "dotenv/config"
import { disconnectPrisma, prisma } from "@/lib/db/client"
import { getConfig } from "@/lib/market-data/config"
import { isMarketDataError } from "@/lib/market-data/errors"
import { FINNHUB_CAPABILITIES, CAPABILITIES_VERIFIED_ON } from "@/lib/market-data/providers/finnhub/capabilities"
import { getProvider } from "@/lib/market-data/providers"
import type { CapabilityKey, ProviderCallContext } from "@/lib/market-data/providers/types"
import * as quota from "@/lib/market-data/quota/governor"
import { getServiceHealth } from "@/lib/market-data/services/monitoring"
import { refreshSymbol } from "@/lib/market-data/services/refresh"
import { runScreener, type ScreenerQuery } from "@/lib/market-data/services/screener"
import { dateInZone, addDays } from "@/lib/market-data/time"

const USAGE = `
Outil d'exploitation market-data.

  health                        État complet : quotas, couverture, erreurs, avertissements.
  quota                         Consommation de la minute en cours.
  capabilities [--probe]        Carte des capacités. Avec --probe, teste réellement chaque
                                endpoint accessible (consomme une vingtaine d'appels).
  refresh <SYMBOLE> [--background]
                                Rafraîchit un titre, en attente ou en tâche de fond.
  screener '<json>'             Exécute une requête de screening et affiche les résultats.
  sync-state                    Avancement des tâches de synchronisation.
  purge --confirm               Supprime toutes les données issues du fournisseur.
`.trim()

/** Symbole de référence des sondes : une société de grande taille, bien couverte. */
const PROBE_SYMBOL = "AAPL"

async function commandHealth(): Promise<void> {
  const health = await getServiceHealth()

  console.log(`Fournisseur : ${health.provider}`)
  console.log(
    `Capacités : ${health.capabilities.available} accessibles, ` +
      `${health.capabilities.premium} réservées aux offres payantes ` +
      `(carte vérifiée le ${health.capabilitiesVerifiedOn})`
  )

  console.log("\nQuota de la minute en cours")
  const { quota: q } = health
  console.log(
    `  ${q.used}/${q.safetyCap} consommés — agent ${q.agentUsed}, interface ${q.interactiveUsed}, synchro ${q.syncUsed}`
  )
  console.log(
    `  disponible : ${q.availableForPriority} pour une demande prioritaire, ${q.availableForSync} pour la synchro`
  )
  console.log(`  fournisseur : ${q.providerRemaining ?? "?"} restants selon ses en-têtes`)
  console.log(`  synchronisation : ${q.syncPaused ? "en pause" : "active"}`)

  console.log("\nUnivers")
  const u = health.universe
  console.log(`  ${u.cataloged} symboles au catalogue, dont ${u.listed} cotés et actifs`)
  console.log(
    `  enrichissement : ${u.fullEnrichment} complets, ${u.priceOnly} en prix seul, ${u.excluded} écartés`
  )
  console.log(
    `  données : ${u.withProfile} profils, ${u.withFundamentals} jeux de fondamentaux, ${u.withQuote} cours`
  )
  console.log(
    `  historique : ${u.dailyCloseRows} séances enregistrées` +
      (u.historyStart ? ` du ${u.historyStart.toISOString().slice(0, 10)} au ${u.historyEnd?.toISOString().slice(0, 10)}` : "")
  )

  console.log("\nProgression par jeu de données")
  for (const dataset of health.datasets) {
    const percent = (dataset.completion * 100).toFixed(1).padStart(5)
    console.log(
      `  ${dataset.dataset.padEnd(22)} ${percent} %  ` +
        `couverts ${dataset.covered}/${dataset.eligible - dataset.premium}` +
        (dataset.pending > 0 ? ` · ${dataset.pending} en attente` : "") +
        (dataset.expired > 0 ? ` · ${dataset.expired} périmés` : "") +
        (dataset.failed > 0 ? ` · ${dataset.failed} en échec` : "") +
        (dataset.premium > 0 ? ` · ${dataset.premium} payants` : "")
    )
  }

  console.log("\nJeux globaux")
  for (const state of health.globalDatasets) {
    const age = state.ageSeconds === null ? "jamais récupéré" : `il y a ${formatDuration(state.ageSeconds)}`
    console.log(
      `  ${state.dataset.padEnd(18)} ${state.status.padEnd(8)} ${age}` +
        (state.itemCount === null ? "" : ` · ${state.itemCount} éléments`) +
        (state.expired ? " · à rafraîchir" : "")
    )
  }

  if (health.endpoints.length > 0) {
    console.log("\nEndpoints (24 dernières heures)")
    for (const endpoint of health.endpoints) {
      const errors = Object.entries(endpoint.errors)
        .map(([code, count]) => `${code}×${count}`)
        .join(", ")
      console.log(
        `  ${endpoint.endpoint.padEnd(30)} ${String(endpoint.calls).padStart(6)} appels · ` +
          `${(endpoint.failureRate * 100).toFixed(1)} % d'échecs · ${endpoint.avgDurationMs} ms` +
          (errors ? ` · ${errors}` : "")
      )
    }
  }

  if (health.warnings.length > 0) {
    console.log("\nAvertissements")
    for (const warning of health.warnings) console.log(`  • ${warning}`)
  }
}

async function commandQuota(): Promise<void> {
  const snapshot = await quota.snapshot()
  console.log(JSON.stringify(snapshot, null, 2))
}

/**
 * Affiche la carte des capacités, et la vérifie à la demande.
 *
 * La sonde appelle réellement chaque capacité déclarée accessible, avec un
 * titre de référence. Elle sert à détecter deux situations : une capacité
 * déclarée accessible qui ne l'est plus, et l'inverse — une capacité déclarée
 * payante qui le serait devenue accessible après un changement d'offre.
 */
async function commandCapabilities(probe: boolean): Promise<void> {
  console.log(`Carte des capacités — vérifiée le ${CAPABILITIES_VERIFIED_ON}\n`)

  const keys = Object.keys(FINNHUB_CAPABILITIES) as CapabilityKey[]
  for (const key of keys) {
    const capability = FINNHUB_CAPABILITIES[key]
    const marker = capability.status === "available" ? "✓" : capability.status === "premium" ? "✗" : "—"
    console.log(`  ${marker} ${key.padEnd(24)} ${(capability.endpoint ?? "").padEnd(32)} ${capability.status}`)
  }

  if (!probe) {
    console.log("\nAjoutez --probe pour tester réellement les endpoints accessibles.")
    return
  }

  console.log("\nSondage des capacités accessibles…\n")
  const provider = getProvider()
  const context: ProviderCallContext = { priority: "interactive" }
  const today = dateInZone(new Date(), "UTC")
  const lastWeek = dateInZone(addDays(new Date(), -7), "UTC")

  const probes: { key: CapabilityKey; run: () => Promise<unknown> }[] = [
    { key: "symbolSearch", run: () => provider.searchSymbols("apple", context) },
    { key: "companyProfile", run: () => provider.getProfile(PROBE_SYMBOL, context) },
    { key: "peers", run: () => provider.getPeers(PROBE_SYMBOL, context) },
    { key: "quote", run: () => provider.getQuote(PROBE_SYMBOL, context) },
    { key: "basicFinancials", run: () => provider.getMetrics(PROBE_SYMBOL, context) },
    { key: "recommendationTrends", run: () => provider.getRecommendations(PROBE_SYMBOL, context) },
    { key: "earningsSurprises", run: () => provider.getEarningsSurprises(PROBE_SYMBOL, context) },
    { key: "insiderTransactions", run: () => provider.getInsiderTransactions(PROBE_SYMBOL, context) },
    {
      key: "insiderSentiment",
      run: () => provider.getInsiderSentiment(PROBE_SYMBOL, { from: lastWeek, to: today }, context),
    },
    { key: "secFilings", run: () => provider.getFilings(PROBE_SYMBOL, context) },
    { key: "generalNews", run: () => provider.getGeneralNews("general", context) },
    {
      key: "companyNews",
      run: () => provider.getCompanyNews(PROBE_SYMBOL, { from: lastWeek, to: today }, context),
    },
    { key: "earningsCalendar", run: () => provider.getEarningsCalendar({ from: today, to: today }, context) },
    { key: "ipoCalendar", run: () => provider.getIpoCalendar({ from: lastWeek, to: today }, context) },
    { key: "marketStatus", run: () => provider.getMarketStatus("US", context) },
    { key: "marketHolidays", run: () => provider.getMarketHolidays("US", context) },
  ]

  for (const { key, run } of probes) {
    try {
      const result = await run()
      const size = Array.isArray(result) ? `${result.length} éléments` : "objet"
      console.log(`  ✓ ${key.padEnd(24)} accessible · ${size}`)
    } catch (error) {
      const code = isMarketDataError(error) ? error.code : "erreur"
      console.log(`  ✗ ${key.padEnd(24)} ${code} · ${error instanceof Error ? error.message : ""}`)
    }
  }

  console.log(
    "\nLe catalogue (`/stock/symbol`) n'est pas sondé : il télécharge 7,4 Mo. " +
      "Utilisez `--job=catalog` du worker pour le vérifier."
  )
}

async function commandRefresh(symbol: string, background: boolean): Promise<void> {
  const report = await refreshSymbol(symbol, { mode: background ? "background" : "await" })

  console.log(`${report.symbol} · mode ${report.mode} · ${report.durationMs} ms`)
  for (const result of report.results) {
    console.log(
      `  ${result.dataset.padEnd(22)} ${result.status.padEnd(8)}` +
        (result.refreshed ? " rafraîchi" : "") +
        (result.errorCode ? ` ${result.errorCode}` : "") +
        (result.errorMessage ? ` — ${result.errorMessage}` : "")
    )
  }
  if (report.queued.length > 0) {
    console.log(`  mis en tête de file : ${report.queued.join(", ")}`)
  }
  console.log(
    `  quota : ${report.quota.used}/${report.quota.safetyCap} consommés cette minute`
  )
}

async function commandScreener(rawQuery: string | undefined): Promise<void> {
  const query: ScreenerQuery = rawQuery ? (JSON.parse(rawQuery) as ScreenerQuery) : {}
  const result = await runScreener(query)

  console.log(
    `${result.page.total} titres correspondent · page de ${result.data.length} ` +
      `(décalage ${result.page.offset})\n`
  )

  for (const row of result.data) {
    const extras = Object.entries(row.values)
      .slice(0, 6)
      .map(([key, value]) => `${key}=${formatValue(value)}`)
      .join(" ")
    console.log(
      `  ${row.symbol.padEnd(8)} ${(row.description ?? "").slice(0, 32).padEnd(34)} ` +
        (row.rankScore === null ? "" : `score=${row.rankScore.toFixed(3)} `) +
        extras
    )
  }

  for (const note of result.meta.notes) console.log(`\n  ${note}`)
}

async function commandSyncState(): Promise<void> {
  const jobs = await prisma.syncJob.findMany({ orderBy: { key: "asc" } })
  if (jobs.length === 0) {
    console.log("Aucune tâche de synchronisation n'a encore tourné.")
    return
  }
  for (const job of jobs) {
    console.log(
      `${job.key.padEnd(14)} ${job.status.padEnd(8)} ${job.processed}/${job.total} traités · ` +
        `${job.succeeded} succès, ${job.failed} échecs` +
        (job.lastRunAt ? ` · dernier passage ${job.lastRunAt.toISOString().slice(0, 19)}` : "")
    )
  }
}

/**
 * Supprime toutes les données issues du fournisseur.
 *
 * Les conditions d'utilisation de Finnhub imposent la suppression des données
 * à la fin de l'accès et interdisent leur redistribution : cette commande
 * existe pour pouvoir s'y conformer sans vider la base à la main.
 */
async function commandPurge(confirmed: boolean): Promise<void> {
  if (!confirmed) {
    console.log(
      "Cette commande supprime catalogue, profils, fondamentaux, cours, historique, " +
        "analystes, initiés, actualités et calendriers.\nRelancez avec --confirm pour l'exécuter."
    )
    return
  }

  // L'ordre suit les dépendances : les cascades font le reste.
  const counts = {
    newsLinks: (await prisma.newsLink.deleteMany({})).count,
    news: (await prisma.newsArticle.deleteMany({})).count,
    earningsEvents: (await prisma.earningsEvent.deleteMany({})).count,
    ipoEvents: (await prisma.ipoEvent.deleteMany({})).count,
    holidays: (await prisma.marketHoliday.deleteMany({})).count,
    sessions: (await prisma.marketSessionState.deleteMany({})).count,
    symbols: (await prisma.symbol.deleteMany({})).count,
    datasetStates: (await prisma.datasetState.deleteMany({})).count,
    syncJobs: (await prisma.syncJob.deleteMany({})).count,
    apiCalls: (await prisma.apiCall.deleteMany({})).count,
    quotaWindows: (await prisma.quotaWindow.deleteMany({})).count,
  }

  console.log("Données supprimées :")
  for (const [table, count] of Object.entries(counts)) {
    console.log(`  ${table.padEnd(16)} ${count}`)
  }
  console.log(
    "\nLes tables liées aux symboles (profils, fondamentaux, cours, historique, " +
      "analystes, initiés, couverture) ont été supprimées en cascade."
  )
}

function formatValue(value: unknown): string {
  if (value === null) return "—"
  if (typeof value === "number") return Number.isInteger(value) ? String(value) : value.toFixed(4)
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return String(value)
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`
  if (seconds < 3_600) return `${Math.round(seconds / 60)} min`
  if (seconds < 86_400) return `${Math.round(seconds / 3_600)} h`
  return `${Math.round(seconds / 86_400)} j`
}

async function main(): Promise<number> {
  const [command, ...rest] = process.argv.slice(2)
  const flags = new Set(rest.filter((argument) => argument.startsWith("--")))
  const positional = rest.filter((argument) => !argument.startsWith("--"))

  if (!command || command === "--help" || command === "-h" || command === "help") {
    console.log(USAGE)
    return 0
  }

  if (!getConfig().provider.apiKey && command !== "purge") {
    console.error("FINNHUB_API_KEY est absente de l'environnement.")
    return 1
  }

  try {
    switch (command) {
      case "health":
        await commandHealth()
        return 0
      case "quota":
        await commandQuota()
        return 0
      case "capabilities":
        await commandCapabilities(flags.has("--probe"))
        return 0
      case "refresh": {
        if (!positional[0]) {
          console.error("Usage : npm run market-data -- refresh <SYMBOLE> [--background]")
          return 1
        }
        await commandRefresh(positional[0], flags.has("--background"))
        return 0
      }
      case "screener":
        await commandScreener(positional[0])
        return 0
      case "sync-state":
        await commandSyncState()
        return 0
      case "purge":
        await commandPurge(flags.has("--confirm"))
        return 0
      default:
        console.error(`Commande inconnue : « ${command} ».\n`)
        console.log(USAGE)
        return 1
    }
  } catch (error) {
    if (isMarketDataError(error)) {
      console.error(`[${error.code}] ${error.message}`)
      return 1
    }
    console.error(error instanceof Error ? error.message : error)
    return 1
  } finally {
    await disconnectPrisma().catch(() => undefined)
  }
}

main()
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    console.error(error)
    process.exit(1)
  })
