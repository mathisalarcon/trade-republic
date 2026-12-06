/**
 * Calendrier financier et état des marchés.
 *
 * Les calendriers sont les jeux de données les plus rentables de l'offre
 * gratuite : un seul appel couvre toutes les sociétés d'une plage de dates.
 * Là où les fondamentaux coûtent un appel par titre, le calendrier de
 * résultats coûte un appel pour l'univers entier.
 *
 * Le calendrier macroéconomique (`/calendar/economic`), lui, est réservé aux
 * offres payantes : le calendrier se limite donc aux résultats et aux
 * introductions en bourse, ce que `getCalendarCapabilities` énonce
 * explicitement plutôt que de laisser constater un trou.
 *
 * Les jours fériés et l'état de séance ne sont pas un ornement : c'est ce qui
 * permet au worker de ne pas enregistrer de clôture un jour sans cotation, et
 * au service de ne jamais présenter un cours de vendredi soir comme récent.
 */

import { GlobalDataset } from "@/generated/prisma/enums"
import { prisma } from "@/lib/db/client"
import { PRIMARY_EXCHANGE_CODE, getConfig } from "@/lib/market-data/config"
import {
  ensureGlobalDataset,
  metaFromGlobalOutcome,
  type GlobalSpec,
} from "@/lib/market-data/ensure"
import { FINNHUB_CAPABILITIES } from "@/lib/market-data/providers/finnhub/capabilities"
import { getProvider } from "@/lib/market-data/providers"
import type {
  ProviderEarningsEvent,
  ProviderHoliday,
  ProviderIpoEvent,
  ProviderMarketStatus,
} from "@/lib/market-data/providers/types"
import {
  addDays,
  dateInZone,
  isWeekend,
  isoDateToUtcDate,
  todayInMarketZone,
  type IsoDate,
} from "@/lib/market-data/time"
import type { ReadOptions, Sourced } from "@/lib/market-data/types"

// ---------------------------------------------------------------------------
// Calendrier de résultats
// ---------------------------------------------------------------------------

export type EarningsCalendarEntry = {
  symbol: string
  /** `true` si le ticker correspond à un titre de notre catalogue. */
  inCatalog: boolean
  eventDate: Date
  /** `bmo` avant ouverture, `amc` après clôture, `dmh` en séance. */
  hour: string | null
  quarter: number | null
  year: number | null
  epsEstimate: number | null
  epsActual: number | null
  revenueEstimate: number | null
  revenueActual: number | null
}

function earningsCalendarSpec(range: { from: IsoDate; to: IsoDate }): GlobalSpec<ProviderEarningsEvent[]> {
  return {
    dataset: GlobalDataset.EARNINGS_CALENDAR,
    capability: "earningsCalendar",
    fetch: (context) => getProvider().getEarningsCalendar(range, context),
    persist: async (events, fetchedAt) => {
      for (const event of events) {
        // Le calendrier annonce des tickers qui ne sont pas tous au
        // catalogue (sociétés étrangères, véhicules non cotés aux États-Unis).
        // On les conserve avec `symbolId` nul plutôt que de les écarter.
        const ref = await prisma.symbol.findUnique({
          where: { symbol: event.symbol },
          select: { id: true },
        })

        const data = {
          symbolId: ref?.id ?? null,
          hour: event.hour,
          epsEstimate: event.epsEstimate,
          epsActual: event.epsActual,
          revenueEstimate: event.revenueEstimate,
          revenueActual: event.revenueActual,
          source: getProvider().name,
          fetchedAt,
        }

        await prisma.earningsEvent.upsert({
          where: {
            symbol_eventDate_quarter_year: {
              symbol: event.symbol,
              eventDate: event.eventDate,
              quarter: event.quarter ?? 0,
              year: event.year ?? 0,
            },
          },
          create: {
            symbol: event.symbol,
            eventDate: event.eventDate,
            quarter: event.quarter ?? 0,
            year: event.year ?? 0,
            ...data,
          },
          update: data,
        })
      }
      return { itemCount: events.length }
    },
  }
}

/**
 * Publications de résultats sur une plage de dates.
 *
 * La fenêtre synchronisée par le worker est bornée par la configuration. Une
 * demande qui en sort déclenche un appel ciblé : la base ne contient pas
 * l'année entière, et répondre « rien » serait faux.
 */
export async function getEarningsCalendar(
  range: { from?: IsoDate; to?: IsoDate; symbol?: string } = {},
  options: ReadOptions = {}
): Promise<Sourced<EarningsCalendarEntry[]>> {
  const config = getConfig()
  const now = new Date()

  const from = range.from ?? dateInZone(addDays(now, -config.sync.earningsCalendarDaysBack), "UTC")
  const to = range.to ?? dateInZone(addDays(now, config.sync.earningsCalendarDaysAhead), "UTC")

  const outsideSyncedWindow =
    from < dateInZone(addDays(now, -config.sync.earningsCalendarDaysBack), "UTC") ||
    to > dateInZone(addDays(now, config.sync.earningsCalendarDaysAhead), "UTC")

  const outcome = await ensureGlobalDataset(
    earningsCalendarSpec({ from, to }),
    options,
    outsideSyncedWindow
  )

  const rows = await prisma.earningsEvent.findMany({
    where: {
      eventDate: { gte: isoDateToUtcDate(from), lte: isoDateToUtcDate(to) },
      ...(range.symbol ? { symbol: range.symbol.trim().toUpperCase() } : {}),
    },
    orderBy: [{ eventDate: "asc" }, { symbol: "asc" }],
  })

  const data: EarningsCalendarEntry[] = rows.map((row) => ({
    symbol: row.symbol,
    inCatalog: row.symbolId !== null,
    eventDate: row.eventDate,
    hour: row.hour,
    quarter: row.quarter,
    year: row.year,
    epsEstimate: row.epsEstimate,
    epsActual: row.epsActual,
    revenueEstimate: row.revenueEstimate === null ? null : Number(row.revenueEstimate),
    revenueActual: row.revenueActual === null ? null : Number(row.revenueActual),
  }))

  return {
    data,
    meta: metaFromGlobalOutcome(GlobalDataset.EARNINGS_CALENDAR, outcome, {
      hasData: data.length > 0,
      notes: [`Plage couverte : du ${from} au ${to}.`],
    }),
  }
}

// ---------------------------------------------------------------------------
// Introductions en bourse
// ---------------------------------------------------------------------------

export type IpoCalendarEntry = {
  symbol: string
  eventDate: Date
  name: string | null
  exchange: string | null
  status: string | null
  /** Prix ou fourchette, tels que publiés (`17.00-19.00`). */
  priceRange: string | null
  numberOfShares: number | null
  totalSharesValue: number | null
}

function ipoCalendarSpec(range: { from: IsoDate; to: IsoDate }): GlobalSpec<ProviderIpoEvent[]> {
  return {
    dataset: GlobalDataset.IPO_CALENDAR,
    capability: "ipoCalendar",
    fetch: (context) => getProvider().getIpoCalendar(range, context),
    persist: async (events, fetchedAt) => {
      for (const event of events) {
        const data = {
          name: event.name,
          exchange: event.exchange,
          status: event.status,
          priceRange: event.priceRange,
          numberOfShares: event.numberOfShares,
          totalSharesValue: event.totalSharesValue,
          source: getProvider().name,
          fetchedAt,
        }
        await prisma.ipoEvent.upsert({
          where: { symbol_eventDate: { symbol: event.symbol, eventDate: event.eventDate } },
          create: { symbol: event.symbol, eventDate: event.eventDate, ...data },
          update: data,
        })
      }
      return { itemCount: events.length }
    },
  }
}

export async function getIpoCalendar(
  range: { from?: IsoDate; to?: IsoDate } = {},
  options: ReadOptions = {}
): Promise<Sourced<IpoCalendarEntry[]>> {
  const config = getConfig()
  const now = new Date()
  const from = range.from ?? dateInZone(addDays(now, -config.sync.ipoCalendarDaysBack), "UTC")
  const to = range.to ?? dateInZone(addDays(now, config.sync.ipoCalendarDaysAhead), "UTC")

  const outcome = await ensureGlobalDataset(ipoCalendarSpec({ from, to }), options)

  const rows = await prisma.ipoEvent.findMany({
    where: { eventDate: { gte: isoDateToUtcDate(from), lte: isoDateToUtcDate(to) } },
    orderBy: { eventDate: "asc" },
  })

  return {
    data: rows.map((row) => ({
      symbol: row.symbol,
      eventDate: row.eventDate,
      name: row.name,
      exchange: row.exchange,
      status: row.status,
      priceRange: row.priceRange,
      numberOfShares: row.numberOfShares === null ? null : Number(row.numberOfShares),
      totalSharesValue: row.totalSharesValue === null ? null : Number(row.totalSharesValue),
    })),
    meta: metaFromGlobalOutcome(GlobalDataset.IPO_CALENDAR, outcome, {
      hasData: rows.length > 0,
      notes: [`Plage couverte : du ${from} au ${to}.`],
    }),
  }
}

// ---------------------------------------------------------------------------
// État des marchés
// ---------------------------------------------------------------------------

export type MarketStatusView = {
  exchange: string
  isOpen: boolean
  session: string | null
  holidayName: string | null
  timezone: string | null
  /** Horodatage de l'état chez le fournisseur. */
  observedAt: Date | null
}

const marketStatusSpec: GlobalSpec<ProviderMarketStatus> = {
  dataset: GlobalDataset.MARKET_STATUS,
  capability: "marketStatus",
  fetch: (context) => getProvider().getMarketStatus(PRIMARY_EXCHANGE_CODE, context),
  persist: async (status, fetchedAt) => {
    const data = {
      isOpen: status.isOpen,
      session: status.session,
      holidayName: status.holidayName,
      timezone: status.timezone,
      observedAt: status.observedAt,
      fetchedAt,
    }
    await prisma.marketSessionState.upsert({
      where: { exchange: PRIMARY_EXCHANGE_CODE },
      create: { exchange: PRIMARY_EXCHANGE_CODE, ...data },
      update: data,
    })
    return { itemCount: 1 }
  },
}

export async function getMarketStatus(options: ReadOptions = {}): Promise<Sourced<MarketStatusView | null>> {
  const outcome = await ensureGlobalDataset(marketStatusSpec, options)
  const row = await prisma.marketSessionState.findUnique({ where: { exchange: PRIMARY_EXCHANGE_CODE } })

  return {
    data: row
      ? {
          exchange: row.exchange,
          isOpen: row.isOpen,
          session: row.session,
          holidayName: row.holidayName,
          timezone: row.timezone,
          observedAt: row.observedAt,
        }
      : null,
    meta: metaFromGlobalOutcome(GlobalDataset.MARKET_STATUS, outcome, {
      hasData: row !== null,
      dataAt: row?.observedAt ?? null,
    }),
  }
}

// ---------------------------------------------------------------------------
// Jours fériés
// ---------------------------------------------------------------------------

const marketHolidaysSpec: GlobalSpec<ProviderHoliday[]> = {
  dataset: GlobalDataset.MARKET_HOLIDAYS,
  capability: "marketHolidays",
  fetch: (context) => getProvider().getMarketHolidays(PRIMARY_EXCHANGE_CODE, context),
  persist: async (holidays, fetchedAt) => {
    for (const holiday of holidays) {
      const data = {
        eventName: holiday.eventName,
        tradingHour: holiday.tradingHour,
        fetchedAt,
      }
      await prisma.marketHoliday.upsert({
        where: {
          exchange_holidayDate: {
            exchange: PRIMARY_EXCHANGE_CODE,
            holidayDate: holiday.holidayDate,
          },
        },
        create: { exchange: PRIMARY_EXCHANGE_CODE, holidayDate: holiday.holidayDate, ...data },
        update: data,
      })
    }
    return { itemCount: holidays.length }
  },
}

export type HolidayView = {
  holidayDate: Date
  eventName: string | null
  /** Horaires de séance écourtée, quand le fournisseur les précise. */
  tradingHour: string | null
}

export async function getMarketHolidays(options: ReadOptions = {}): Promise<Sourced<HolidayView[]>> {
  const outcome = await ensureGlobalDataset(marketHolidaysSpec, options)

  const rows = await prisma.marketHoliday.findMany({
    where: { exchange: PRIMARY_EXCHANGE_CODE },
    orderBy: { holidayDate: "asc" },
  })

  return {
    data: rows.map((row) => ({
      holidayDate: row.holidayDate,
      eventName: row.eventName,
      tradingHour: row.tradingHour,
    })),
    meta: metaFromGlobalOutcome(GlobalDataset.MARKET_HOLIDAYS, outcome, { hasData: rows.length > 0 }),
  }
}

/**
 * `true` si la date est une séance de bourse.
 *
 * Le week-end se déduit du calendrier, les jours fériés viennent du
 * fournisseur. Quand la liste des jours fériés n'a jamais été récupérée, la
 * fonction renvoie `null` : ne pas savoir est une réponse acceptable, se
 * tromper ne l'est pas — un historique daté d'un jour férié serait une donnée
 * fausse définitivement inscrite en base.
 */
export async function isTradingDay(date: IsoDate = todayInMarketZone()): Promise<boolean | null> {
  if (isWeekend(date)) return false

  const state = await prisma.datasetState.findUnique({ where: { dataset: GlobalDataset.MARKET_HOLIDAYS } })
  if (!state?.fetchedAt) return null

  const holiday = await prisma.marketHoliday.findUnique({
    where: { exchange_holidayDate: { exchange: PRIMARY_EXCHANGE_CODE, holidayDate: isoDateToUtcDate(date) } },
  })

  // Une séance écourtée reste une séance : seuls les jours fériés sans
  // horaires de cotation sont fermés.
  if (holiday && (holiday.tradingHour === null || holiday.tradingHour.trim() === "")) return false
  return true
}

// ---------------------------------------------------------------------------
// Capacités
// ---------------------------------------------------------------------------

/** Ce que le calendrier peut et ne peut pas contenir, avec les raisons. */
export function getCalendarCapabilities() {
  return {
    earnings: FINNHUB_CAPABILITIES.earningsCalendar,
    ipo: FINNHUB_CAPABILITIES.ipoCalendar,
    economic: FINNHUB_CAPABILITIES.economicCalendar,
    dividends: FINNHUB_CAPABILITIES.dividends,
    splits: FINNHUB_CAPABILITIES.splits,
  }
}
