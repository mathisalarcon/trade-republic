/**
 * Schémas de validation des réponses Finnhub.
 *
 * Choix assumé : la validation porte sur la **structure** (un tableau est un
 * tableau, un objet enveloppe contient bien sa clé de données) et non sur le
 * type de chaque champ. La normalisation des valeurs, elle, est faite par les
 * mappers via `units.ts`, qui tolèrent une chaîne là où un nombre est attendu,
 * une chaîne vide valant absence.
 *
 * La raison est pratique : Finnhub ajoute des champs sans préavis et change
 * parfois un nombre en chaîne. Un schéma strict ferait échouer la
 * récupération entière pour un champ inutilisé ; un schéma structurel laisse
 * passer la donnée utile et signale les vraies ruptures de contrat — une
 * enveloppe absente, un tableau devenu objet.
 */

import { z } from "zod"

/** Objet quelconque, clés inconnues conservées. */
const anyObject = z.looseObject({})

/** Tableau d'objets quelconques. */
const objectArray = z.array(anyObject)

export type RawObject = Record<string, unknown>

// — Catalogue ---------------------------------------------------------------

export const symbolListSchema = objectArray

export const symbolSearchSchema = z.looseObject({
  count: z.number().optional(),
  result: objectArray.nullish(),
})

/** `/stock/profile2` renvoie `{}` pour un ETF : l'objet vide est valide. */
export const profileSchema = anyObject

export const peersSchema = z.array(z.string())

// — Cours -------------------------------------------------------------------

export const quoteSchema = anyObject

// — Fondamentaux ------------------------------------------------------------

export const metricsSchema = z.looseObject({
  symbol: z.string().nullish(),
  metricType: z.string().nullish(),
  metric: anyObject.nullish(),
  series: anyObject.nullish(),
})

// — Analystes et initiés ----------------------------------------------------

export const recommendationSchema = objectArray

export const earningsSurpriseSchema = objectArray

export const insiderTransactionsSchema = z.looseObject({
  symbol: z.string().nullish(),
  data: objectArray.nullish(),
})

export const insiderSentimentSchema = z.looseObject({
  symbol: z.string().nullish(),
  data: objectArray.nullish(),
})

export const filingsSchema = objectArray

// — Actualités --------------------------------------------------------------

export const newsSchema = objectArray

// — Calendriers -------------------------------------------------------------

export const earningsCalendarSchema = z.looseObject({
  earningsCalendar: objectArray.nullish(),
})

export const ipoCalendarSchema = z.looseObject({
  ipoCalendar: objectArray.nullish(),
})

export const marketStatusSchema = anyObject

export const marketHolidaySchema = z.looseObject({
  data: objectArray.nullish(),
})
