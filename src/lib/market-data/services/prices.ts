/**
 * Cours et historique.
 *
 * Le service ne fait aucun suivi continu : un cours n'est rafraîchi que
 * lorsqu'on le demande, et seulement si celui en base a dépassé son TTL
 * (quinze minutes par défaut). L'agent qui veut une valeur à l'instant passe
 * `policy: "force-refresh"`.
 *
 * Toute cotation servie dit **à quelle séance elle appartient** et **si le
 * marché était ouvert** au moment de l'observation. C'est la seule façon de
 * ne jamais présenter une clôture de vendredi soir comme un cours en direct :
 * la donnée est la même, mais ce qu'on en dit change tout.
 */

import { Dataset } from "@/generated/prisma/enums"
import { prisma } from "@/lib/db/client"
import { MARKET_TIMEZONE, PRIMARY_EXCHANGE_CODE, ttlForDataset } from "@/lib/market-data/config"
import { quoteSpec } from "@/lib/market-data/datasets"
import { ensureDataset, metaFromOutcome, resolveSymbol } from "@/lib/market-data/ensure"
import { buildMeta, missingMeta } from "@/lib/market-data/freshness"
import { dateInZone, secondsBetween } from "@/lib/market-data/time"
import type { IsoDate } from "@/lib/market-data/time"
import type { ReadOptions, Sourced } from "@/lib/market-data/types"
import { decimalToNumber } from "@/lib/market-data/units"

export type Quote = {
  symbol: string
  currency: string | null
  price: number | null
  changeAbsolute: number | null
  /** Variation du jour en ratio décimal (`0.0123` = +1,23 %). */
  changeRatio: number | null
  dayHigh: number | null
  dayLow: number | null
  dayOpen: number | null
  previousClose: number | null
  /** Horodatage du cours chez le fournisseur. */
  priceAt: Date | null
  /** Séance à laquelle ce cours appartient. */
  tradingDate: IsoDate | null
  /**
   * `true` si le cours a été observé marché ouvert. `false` signale une
   * clôture ou un cours hors séance — à ne jamais présenter comme instantané.
   */
  marketOpenAtObservation: boolean | null
  /** Secondes écoulées entre l'horodatage du cours et maintenant. */
  priceAgeSeconds: number | null
}

/**
 * Dernier cours connu d'un titre.
 *
 * Jamais d'erreur quand le rafraîchissement échoue : la valeur en base est
 * servie et `meta` porte la raison. Un agent préfère un cours daté d'une
 * heure, annoncé comme tel, à une exception.
 */
export async function getQuote(symbol: string, options: ReadOptions = {}): Promise<Sourced<Quote | null>> {
  const ref = await resolveSymbol(symbol)
  const outcome = await ensureDataset(ref, quoteSpec, options)

  const row = await prisma.latestQuote.findUnique({ where: { symbolId: ref.id } })
  const sessionOpen = await wasMarketOpenAt(row?.quoteAt ?? null)

  if (!row || row.current === null) {
    return {
      data: null,
      meta: metaFromOutcome(Dataset.QUOTE, outcome, { hasData: false }),
    }
  }

  const priceAt = row.quoteAt
  const notes: string[] = []

  if (priceAt !== null && sessionOpen === false) {
    notes.push(
      `Cours hors séance : dernière cotation du ${dateInZone(priceAt, MARKET_TIMEZONE)} ` +
        `(${MARKET_TIMEZONE}). Ce n'est pas un cours en temps réel.`
    )
  }

  const data: Quote = {
    symbol: ref.symbol,
    currency: ref.currency,
    price: decimalToNumber(row.current),
    changeAbsolute: decimalToNumber(row.changeAbsolute),
    changeRatio: row.changeRatio,
    dayHigh: decimalToNumber(row.dayHigh),
    dayLow: decimalToNumber(row.dayLow),
    dayOpen: decimalToNumber(row.dayOpen),
    previousClose: decimalToNumber(row.previousClose),
    priceAt,
    tradingDate: priceAt === null ? null : dateInZone(priceAt, MARKET_TIMEZONE),
    marketOpenAtObservation: sessionOpen,
    priceAgeSeconds: priceAt === null ? null : secondsBetween(priceAt, new Date()),
  }

  return {
    data,
    meta: metaFromOutcome(Dataset.QUOTE, outcome, { hasData: true, dataAt: priceAt, notes }),
  }
}

/**
 * Cours de plusieurs titres, en une passe.
 *
 * Chaque titre est traité séquentiellement : le gouverneur de quota limite de
 * toute façon le débit, et paralléliser ne ferait qu'empiler les attentes. Un
 * titre en échec n'interrompt pas les autres.
 */
export async function getQuotes(
  symbols: readonly string[],
  options: ReadOptions = {}
): Promise<Sourced<Quote | null>[]> {
  const results: Sourced<Quote | null>[] = []
  for (const symbol of symbols) {
    try {
      results.push(await getQuote(symbol, options))
    } catch {
      results.push({ data: null, meta: missingMeta("/quote", ttlForDataset(Dataset.QUOTE), "not_found") })
    }
  }
  return results
}

export type DailyClosePoint = {
  /** Séance concernée. */
  tradingDate: IsoDate
  close: number
  open: number | null
  high: number | null
  low: number | null
  previousClose: number | null
  changeRatio: number | null
  /** Horodatage du cours observé pour cette séance. */
  priceAt: Date
}

export type PriceHistory = {
  symbol: string
  points: DailyClosePoint[]
  /** Première séance couverte par notre historique. */
  coverageStart: IsoDate | null
  coverageEnd: IsoDate | null
  sessionCount: number
}

/**
 * Historique de clôtures, tel que le service l'a accumulé.
 *
 * Rappel qui mérite d'être lu avant d'exploiter cette fonction :
 * `/stock/candle` est réservé aux offres payantes de Finnhub. Aucun
 * historique antérieur à la mise en service n'est donc récupérable, et le
 * service n'en fabrique pas. Les séances sans cotation enregistrée sont
 * simplement absentes — jamais interpolées, jamais reportées.
 *
 * Pour des variations multi-périodes disponibles immédiatement, voir les
 * champs `priceReturn*` des fondamentaux, qui viennent du fournisseur.
 */
export async function getPriceHistory(
  symbol: string,
  options: { from?: IsoDate; to?: IsoDate; limit?: number } = {}
): Promise<Sourced<PriceHistory>> {
  const ref = await resolveSymbol(symbol)
  const limit = Math.min(Math.max(options.limit ?? 365, 1), 5_000)

  const rows = await prisma.dailyClose.findMany({
    where: {
      symbolId: ref.id,
      ...(options.from || options.to
        ? {
            tradingDate: {
              ...(options.from ? { gte: new Date(`${options.from}T00:00:00.000Z`) } : {}),
              ...(options.to ? { lte: new Date(`${options.to}T00:00:00.000Z`) } : {}),
            },
          }
        : {}),
    },
    orderBy: { tradingDate: "desc" },
    take: limit,
  })

  const points: DailyClosePoint[] = rows
    .map((row) => ({
      tradingDate: row.tradingDate.toISOString().slice(0, 10),
      close: decimalToNumber(row.close) ?? 0,
      open: decimalToNumber(row.dayOpen),
      high: decimalToNumber(row.dayHigh),
      low: decimalToNumber(row.dayLow),
      previousClose: decimalToNumber(row.previousClose),
      changeRatio: row.changeRatio,
      priceAt: row.priceAt,
    }))
    .reverse()

  const notes = [
    "Historique constitué par le service depuis sa mise en service : " +
      "`/stock/candle` est réservé aux offres payantes de Finnhub. " +
      "Aucune séance manquante n'est reconstituée.",
  ]

  return {
    data: {
      symbol: ref.symbol,
      points,
      coverageStart: points[0]?.tradingDate ?? null,
      coverageEnd: points.at(-1)?.tradingDate ?? null,
      sessionCount: points.length,
    },
    meta: buildMeta({
      endpoint: "/quote",
      origin: points.length > 0 ? "database" : "none",
      availability: points.length > 0 ? "available" : "pending",
      fetchedAt: rows[0]?.fetchedAt ?? null,
      dataAt: rows[0]?.priceAt ?? null,
      ttlSeconds: ttlForDataset(Dataset.QUOTE),
      notes,
    }),
  }
}

/**
 * État du marché au moment où un cours a été observé.
 *
 * Déduit de l'état de séance stocké : si l'observation est postérieure au
 * dernier état connu et que le marché était ouvert, le cours est considéré
 * observé en séance. `null` quand aucun état n'a encore été enregistré —
 * l'ignorance est préférable à une affirmation.
 */
async function wasMarketOpenAt(observedAt: Date | null): Promise<boolean | null> {
  if (observedAt === null) return null

  const session = await prisma.marketSessionState.findUnique({
    where: { exchange: PRIMARY_EXCHANGE_CODE },
  })
  if (!session?.observedAt) return null

  // Le cours est contemporain du dernier état connu : cet état fait foi.
  const sameMinute = Math.abs(secondsBetween(session.observedAt, observedAt)) < 120
  if (sameMinute) return session.isOpen

  // Sinon : un cours plus ancien que le dernier état connu appartient à une
  // séance antérieure, donc close.
  return observedAt.getTime() < session.observedAt.getTime() ? false : session.isOpen
}
