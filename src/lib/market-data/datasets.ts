/**
 * Définition des jeux de données : comment chacun se récupère et se stocke.
 *
 * Un `DatasetSpec` par jeu, rassemblés ici pour que le worker et les lectures
 * à la demande empruntent exactement le même chemin d'écriture. Il n'existe
 * donc qu'une seule façon d'écrire un profil ou des fondamentaux en base,
 * qu'elle soit déclenchée par la synchronisation de fond ou par une demande
 * de l'agent.
 *
 * Deux règles traversent tout le fichier :
 *
 *   * **Les agrégats sont dérivés, jamais saisis.** Consensus d'analystes,
 *     moyenne des surprises, sentiment d'initiés sur trois mois : tout est
 *     recalculé depuis les lignes de détail stockées. Aucun agrégat ne peut
 *     donc contredire ses propres composants.
 *   * **Une clôture n'est écrite que si le fournisseur date le cours.** Un
 *     cours sans horodatage n'est rattaché à aucune séance, et aucune séance
 *     n'est inventée pour l'accueillir.
 */

import { createHash } from "node:crypto"
import { Dataset, EnrichmentTier } from "@/generated/prisma/enums"
import { prisma } from "@/lib/db/client"
import { datasetsForTier, shouldPromoteTier } from "@/lib/market-data/config"
import { ensureCoverageRows } from "@/lib/market-data/coverage"
import type { DatasetSpec, SymbolRef } from "@/lib/market-data/ensure"
import { getProvider } from "@/lib/market-data/providers"
import type {
  ProviderEarningsSurprise,
  ProviderFiling,
  ProviderInsiderSentiment,
  ProviderInsiderTransaction,
  ProviderMetrics,
  ProviderProfile,
  ProviderQuote,
  ProviderRecommendation,
} from "@/lib/market-data/providers/types"
import { dateInZone, isoDateToUtcDate, toUtcDateOnly, tradingDateOf } from "@/lib/market-data/time"
import { countFilledFields } from "@/lib/market-data/units"

/** Profondeur conservée pour les dépôts SEC — les plus récents d'abord. */
const MAX_FILINGS_STORED = 100

/** Nombre de mois agrégés dans le sentiment d'initiés. */
const INSIDER_SUMMARY_MONTHS = 3

// ---------------------------------------------------------------------------
// Profil
// ---------------------------------------------------------------------------

export const profileSpec: DatasetSpec<ProviderProfile> = {
  dataset: Dataset.PROFILE,
  capability: "companyProfile",

  fetch: (ref, context) => getProvider().getProfile(ref.symbol, context),

  async persist(ref, profile, fetchedAt) {
    const data = {
      name: profile.name,
      country: profile.country,
      currency: profile.currency,
      estimateCurrency: profile.estimateCurrency,
      exchangeName: profile.exchangeName,
      ipoDate: profile.ipoDate,
      marketCapMillions: profile.marketCapMillions,
      sharesOutstandingMillions: profile.sharesOutstandingMillions,
      floatingSharesMillions: profile.floatingSharesMillions,
      industry: profile.industry,
      logoUrl: profile.logoUrl,
      phone: profile.phone,
      websiteUrl: profile.websiteUrl,
      isEmpty: profile.isEmpty,
      source: getProvider().name,
      fetchedAt,
    }

    await prisma.companyProfile.upsert({
      where: { symbolId: ref.id },
      create: { symbolId: ref.id, ...data },
      update: data,
    })

    return {
      fieldCount: countFilledFields({ ...data, fetchedAt: null, source: null, isEmpty: null }),
      empty: profile.isEmpty,
    }
  },
}

// ---------------------------------------------------------------------------
// Fondamentaux
// ---------------------------------------------------------------------------

export const fundamentalsSpec: DatasetSpec<ProviderMetrics> = {
  dataset: Dataset.FUNDAMENTALS,
  capability: "basicFinancials",

  fetch: (ref, context) => getProvider().getMetrics(ref.symbol, context),

  async persist(ref, metrics, fetchedAt) {
    const data = {
      ...metrics.normalized,
      rawMetrics: metrics.raw as object,
      series: (metrics.series ?? undefined) as object | undefined,
      metricCount: metrics.metricCount,
      source: getProvider().name,
      fetchedAt,
    }

    await prisma.fundamentals.upsert({
      where: { symbolId: ref.id },
      create: { symbolId: ref.id, ...data },
      update: data,
    })

    await promoteTierIfNeeded(ref, metrics.metricCount)

    return { fieldCount: metrics.metricCount, empty: metrics.metricCount === 0 }
  },
}

/**
 * Promotion automatique du niveau d'enrichissement.
 *
 * Un titre classé « prix uniquement » faute de type exploitable, mais dont le
 * fournisseur publie des dizaines de métriques comptables, est une société :
 * il passe en enrichissement complet et ses lignes de couverture sont créées.
 * C'est ce qui évite de laisser durablement sous-enrichis les 941 symboles
 * dont le catalogue ne précise pas le type.
 */
async function promoteTierIfNeeded(ref: SymbolRef, metricCount: number): Promise<void> {
  if (!shouldPromoteTier(ref.enrichmentTier, metricCount)) return

  await prisma.symbol.update({
    where: { id: ref.id },
    data: { enrichmentTier: EnrichmentTier.FULL },
  })
  await ensureCoverageRows(ref.id, datasetsForTier(EnrichmentTier.FULL))
}

// ---------------------------------------------------------------------------
// Cours
// ---------------------------------------------------------------------------

export const quoteSpec: DatasetSpec<ProviderQuote> = {
  dataset: Dataset.QUOTE,
  capability: "quote",

  fetch: (ref, context) => getProvider().getQuote(ref.symbol, context),

  async persist(ref, quote, fetchedAt) {
    const data = {
      current: quote.current,
      changeAbsolute: quote.changeAbsolute,
      changeRatio: quote.changeRatio,
      dayHigh: quote.dayHigh,
      dayLow: quote.dayLow,
      dayOpen: quote.dayOpen,
      previousClose: quote.previousClose,
      quoteAt: quote.quoteAt,
      source: getProvider().name,
      fetchedAt,
    }

    await prisma.latestQuote.upsert({
      where: { symbolId: ref.id },
      create: { symbolId: ref.id, ...data },
      update: data,
    })

    if (quote.quoteAt !== null && quote.current !== null) {
      await recordDailyClose(ref.id, quote, fetchedAt)
    }

    return {
      fieldCount: countFilledFields({ ...data, source: null, fetchedAt: null }),
      empty: quote.current === null,
    }
  },
}

/**
 * Enregistre le cours dans l'historique, à la séance qui lui correspond.
 *
 * La séance est déduite de l'horodatage du cours dans le fuseau de la place,
 * et non de la date du jour : un cours lu le samedi matin à Paris appartient
 * à la séance du vendredi à New York.
 *
 * En cours de séance, la ligne contient le dernier cours connu ; elle
 * converge vers la clôture à mesure des rafraîchissements, et la porte
 * définitivement une fois le marché fermé. `priceAt` permet de savoir à quel
 * moment de la séance la valeur a été observée.
 */
async function recordDailyClose(symbolId: number, quote: ProviderQuote, fetchedAt: Date): Promise<void> {
  if (quote.quoteAt === null || quote.current === null) return

  const tradingDate = isoDateToUtcDate(tradingDateOf(quote.quoteAt))

  const data = {
    close: quote.current,
    dayOpen: quote.dayOpen,
    dayHigh: quote.dayHigh,
    dayLow: quote.dayLow,
    previousClose: quote.previousClose,
    changeRatio: quote.changeRatio,
    priceAt: quote.quoteAt,
    source: getProvider().name,
    fetchedAt,
  }

  await prisma.dailyClose.upsert({
    where: { symbolId_tradingDate: { symbolId, tradingDate } },
    create: { symbolId, tradingDate, ...data },
    update: data,
  })
}

// ---------------------------------------------------------------------------
// Analystes
// ---------------------------------------------------------------------------

export const recommendationsSpec: DatasetSpec<ProviderRecommendation[]> = {
  dataset: Dataset.RECOMMENDATIONS,
  capability: "recommendationTrends",

  fetch: (ref, context) => getProvider().getRecommendations(ref.symbol, context),

  async persist(ref, trends, fetchedAt) {
    for (const trend of trends) {
      const data = {
        strongBuy: trend.strongBuy,
        buy: trend.buy,
        hold: trend.hold,
        sell: trend.sell,
        strongSell: trend.strongSell,
        fetchedAt,
      }
      await prisma.recommendationTrend.upsert({
        where: { symbolId_period: { symbolId: ref.id, period: trend.period } },
        create: { symbolId: ref.id, period: trend.period, ...data },
        update: data,
      })
    }

    const latest = [...trends].sort((a, b) => b.period.getTime() - a.period.getTime())[0]

    if (latest) {
      const analystCount =
        latest.strongBuy + latest.buy + latest.hold + latest.sell + latest.strongSell
      const data = {
        period: latest.period,
        strongBuy: latest.strongBuy,
        buy: latest.buy,
        hold: latest.hold,
        sell: latest.sell,
        strongSell: latest.strongSell,
        analystCount,
        consensusScore: consensusScoreOf(latest),
        fetchedAt,
      }
      await prisma.recommendationSummary.upsert({
        where: { symbolId: ref.id },
        create: { symbolId: ref.id, ...data },
        update: data,
      })
    }

    return { fieldCount: trends.length, empty: trends.length === 0 }
  },
}

/**
 * Consensus sur une échelle de 1 à 5.
 *
 * 1 = achat fort unanime, 5 = vente forte unanime. L'échelle suit celle des
 * maisons d'analyse, où le plus petit score est le plus favorable — contre
 * l'intuition, mais conforme à l'usage du métier.
 */
export function consensusScoreOf(trend: ProviderRecommendation): number {
  const total = trend.strongBuy + trend.buy + trend.hold + trend.sell + trend.strongSell
  if (total === 0) return 0

  const weighted =
    trend.strongBuy * 1 + trend.buy * 2 + trend.hold * 3 + trend.sell * 4 + trend.strongSell * 5
  return weighted / total
}

export const earningsSurprisesSpec: DatasetSpec<ProviderEarningsSurprise[]> = {
  dataset: Dataset.EARNINGS_SURPRISES,
  capability: "earningsSurprises",

  fetch: (ref, context) => getProvider().getEarningsSurprises(ref.symbol, context),

  async persist(ref, surprises, fetchedAt) {
    for (const surprise of surprises) {
      const data = {
        year: surprise.year,
        quarter: surprise.quarter,
        epsActual: surprise.epsActual,
        epsEstimate: surprise.epsEstimate,
        surprise: surprise.surprise,
        surpriseRatio: surprise.surpriseRatio,
        fetchedAt,
      }
      await prisma.earningsSurprise.upsert({
        where: { symbolId_period: { symbolId: ref.id, period: surprise.period } },
        create: { symbolId: ref.id, period: surprise.period, ...data },
        update: data,
      })
    }

    const sorted = [...surprises].sort((a, b) => b.period.getTime() - a.period.getTime())
    const ratios = sorted.map((item) => item.surpriseRatio).filter((value): value is number => value !== null)

    const data = {
      lastPeriod: sorted[0]?.period ?? null,
      lastSurpriseRatio: sorted[0]?.surpriseRatio ?? null,
      avgSurpriseRatio:
        ratios.length === 0 ? null : ratios.reduce((total, value) => total + value, 0) / ratios.length,
      beatCount: sorted.filter((item) => (item.surpriseRatio ?? 0) > 0).length,
      periodCount: sorted.length,
      fetchedAt,
    }

    await prisma.earningsSummary.upsert({
      where: { symbolId: ref.id },
      create: { symbolId: ref.id, ...data },
      update: data,
    })

    return { fieldCount: surprises.length, empty: surprises.length === 0 }
  },
}

// ---------------------------------------------------------------------------
// Initiés
// ---------------------------------------------------------------------------

export const insiderTransactionsSpec: DatasetSpec<ProviderInsiderTransaction[]> = {
  dataset: Dataset.INSIDER_TRANSACTIONS,
  capability: "insiderTransactions",

  fetch: (ref, context) => getProvider().getInsiderTransactions(ref.symbol, context),

  async persist(ref, transactions, fetchedAt) {
    for (const transaction of transactions) {
      const fingerprint = fingerprintOf(ref.symbol, transaction)
      const data = {
        symbolId: ref.id,
        personName: transaction.personName,
        shareCount: transaction.shareCount,
        shareChange: transaction.shareChange,
        transactionPrice: transaction.transactionPrice,
        transactionCode: transaction.transactionCode,
        transactionDate: transaction.transactionDate,
        filedDate: transaction.filedDate,
        fetchedAt,
      }
      await prisma.insiderTransaction.upsert({
        where: { fingerprint },
        create: { fingerprint, ...data },
        update: data,
      })
    }

    await refreshInsiderSummary(ref.id, fetchedAt)

    return { fieldCount: transactions.length, empty: transactions.length === 0 }
  },
}

/**
 * Empreinte de déduplication.
 *
 * Le fournisseur ne publie pas d'identifiant de transaction : l'empreinte est
 * construite sur les champs qui l'identifient réellement. Deux déclarations
 * identiques le même jour par la même personne pour le même nombre de titres
 * au même prix sont, en pratique, la même ligne republiée.
 */
export function fingerprintOf(symbol: string, transaction: ProviderInsiderTransaction): string {
  const parts = [
    symbol,
    transaction.personName ?? "",
    transaction.transactionDate?.toISOString().slice(0, 10) ?? "",
    transaction.transactionCode ?? "",
    String(transaction.shareChange ?? ""),
    String(transaction.transactionPrice ?? ""),
  ]
  return createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 64)
}

export const insiderSentimentSpec: DatasetSpec<ProviderInsiderSentiment[]> = {
  dataset: Dataset.INSIDER_SENTIMENT,
  capability: "insiderSentiment",

  fetch: (ref, context) => {
    const now = new Date()
    const from = new Date(Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), 1))
    return getProvider().getInsiderSentiment(
      ref.symbol,
      { from: dateInZone(from, "UTC"), to: dateInZone(now, "UTC") },
      context
    )
  },

  async persist(ref, months, fetchedAt) {
    for (const month of months) {
      const data = { shareChange: month.shareChange, mspr: month.mspr, fetchedAt }
      await prisma.insiderSentiment.upsert({
        where: {
          symbolId_year_month: { symbolId: ref.id, year: month.year, month: month.month },
        },
        create: { symbolId: ref.id, year: month.year, month: month.month, ...data },
        update: data,
      })
    }

    await refreshInsiderSummary(ref.id, fetchedAt)

    return { fieldCount: months.length, empty: months.length === 0 }
  },
}

/**
 * Recalcule l'agrégat d'initiés depuis les lignes de détail stockées.
 *
 * Le MSPR retenu est la moyenne des trois derniers mois **publiés** et non
 * des trois derniers mois civils : le fournisseur publie avec plusieurs
 * semaines de retard, et compter des mois vides ferait tendre l'indicateur
 * vers zéro sans qu'aucun initié n'ait rien fait.
 */
async function refreshInsiderSummary(symbolId: number, fetchedAt: Date): Promise<void> {
  const [sentiments, transactions] = await Promise.all([
    prisma.insiderSentiment.findMany({
      where: { symbolId },
      orderBy: [{ year: "desc" }, { month: "desc" }],
      take: INSIDER_SUMMARY_MONTHS,
      select: { mspr: true, shareChange: true },
    }),
    prisma.insiderTransaction.findMany({
      where: { symbolId },
      orderBy: { transactionDate: "desc" },
      take: 200,
      select: { transactionDate: true, shareChange: true },
    }),
  ])

  const msprValues = sentiments.map((row) => row.mspr).filter((value): value is number => value !== null)
  const cutoff = new Date(Date.now() - INSIDER_SUMMARY_MONTHS * 30 * 86_400_000)
  const recent = transactions.filter(
    (row) => row.transactionDate !== null && row.transactionDate.getTime() >= cutoff.getTime()
  )

  const data = {
    mspr3Month:
      msprValues.length === 0
        ? null
        : msprValues.reduce((total, value) => total + value, 0) / msprValues.length,
    netShareChange3Month:
      recent.length === 0 ? null : recent.reduce((total, row) => total + (row.shareChange ?? 0), 0),
    transactionCount3Month: recent.length,
    lastTransactionDate: transactions[0]?.transactionDate ?? null,
    fetchedAt,
  }

  await prisma.insiderSummary.upsert({
    where: { symbolId },
    create: { symbolId, ...data },
    update: data,
  })
}

// ---------------------------------------------------------------------------
// Dépôts SEC et pairs
// ---------------------------------------------------------------------------

export const filingsSpec: DatasetSpec<ProviderFiling[]> = {
  dataset: Dataset.FILINGS,
  capability: "secFilings",

  fetch: (ref, context) => getProvider().getFilings(ref.symbol, context),

  async persist(ref, filings, fetchedAt) {
    // Les sociétés très suivies déposent des centaines de formulaires 4 par
    // an : on conserve les plus récents, suffisants pour un suivi d'actualité
    // réglementaire, et on borne la croissance de la table.
    const kept = [...filings]
      .sort((a, b) => (b.filedDate?.getTime() ?? 0) - (a.filedDate?.getTime() ?? 0))
      .slice(0, MAX_FILINGS_STORED)

    for (const filing of kept) {
      const data = {
        symbolId: ref.id,
        cik: filing.cik,
        form: filing.form,
        filedDate: filing.filedDate,
        acceptedAt: filing.acceptedAt,
        reportUrl: filing.reportUrl,
        filingUrl: filing.filingUrl,
        fetchedAt,
      }
      await prisma.secFiling.upsert({
        where: { accessNumber: filing.accessNumber },
        create: { accessNumber: filing.accessNumber, ...data },
        update: data,
      })
    }

    return { fieldCount: kept.length, empty: kept.length === 0 }
  },
}

export const peersSpec: DatasetSpec<string[]> = {
  dataset: Dataset.PEERS,
  capability: "peers",

  fetch: (ref, context) => getProvider().getPeers(ref.symbol, context),

  async persist(ref, peers, fetchedAt) {
    // La liste est remplacée : un pair retiré par le fournisseur ne doit pas
    // survivre en base.
    await prisma.symbolPeer.deleteMany({ where: { symbolId: ref.id } })

    if (peers.length > 0) {
      await prisma.symbolPeer.createMany({
        data: peers.map((peerSymbol, index) => ({
          symbolId: ref.id,
          peerSymbol,
          rank: index,
          fetchedAt,
        })),
        skipDuplicates: true,
      })
    }

    return { fieldCount: peers.length, empty: peers.length === 0 }
  },
}

// ---------------------------------------------------------------------------
// Registre
// ---------------------------------------------------------------------------

/** Spécifications indexées par jeu de données. */
export const DATASET_SPECS = {
  [Dataset.PROFILE]: profileSpec,
  [Dataset.FUNDAMENTALS]: fundamentalsSpec,
  [Dataset.QUOTE]: quoteSpec,
  [Dataset.RECOMMENDATIONS]: recommendationsSpec,
  [Dataset.EARNINGS_SURPRISES]: earningsSurprisesSpec,
  [Dataset.INSIDER_TRANSACTIONS]: insiderTransactionsSpec,
  [Dataset.INSIDER_SENTIMENT]: insiderSentimentSpec,
  [Dataset.FILINGS]: filingsSpec,
  [Dataset.PEERS]: peersSpec,
  // Les actualités d'entreprise ne sont pas synchronisées en masse : elles se
  // récupèrent à la demande, sur une plage de dates choisie par l'appelant.
} as const satisfies Partial<Record<Dataset, DatasetSpec<unknown>>>

export type SyncableDataset = keyof typeof DATASET_SPECS

/** `true` si le jeu de données est synchronisable par le worker. */
export function isSyncable(dataset: Dataset): dataset is SyncableDataset {
  return dataset in DATASET_SPECS
}

/**
 * Spécification d'un jeu, type de données effacé.
 *
 * Indexer le registre avec un jeu quelconque produit une union de
 * spécifications hétérogènes, que `ensureDataset` ne peut pas instancier.
 * Cette fonction la réduit à `DatasetSpec<unknown>` : l'orchestrateur n'a
 * jamais besoin de connaître la forme de la donnée, il se contente de passer
 * le résultat de `fetch` à `persist`. La correspondance entre les deux reste
 * garantie par la construction de chaque spécification.
 */
export function specFor(dataset: SyncableDataset): DatasetSpec<unknown> {
  return DATASET_SPECS[dataset]
}

/** Exporté pour les tests : conversion de séance utilisée par l'historique. */
export { toUtcDateOnly }
