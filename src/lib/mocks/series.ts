import type { SeriesPoint } from "@/types/finance"

/**
 * Génération déterministe des séries de démonstration.
 *
 * Aucun `Math.random()` ni `Date.now()` : à graine égale la série est
 * identique sur le serveur et dans le navigateur (pas d’écart d’hydratation),
 * et stable d’un build à l’autre.
 */

/** PRNG mulberry32 — court, rapide, suffisant pour une courbe de démo. */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Bruit gaussien centré réduit (Box-Muller), à partir du PRNG. */
function gaussian(random: () => number): number {
  const u = Math.max(random(), Number.EPSILON)
  const v = random()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

const DAY_MS = 86_400_000

/** Séances de bourse (lundi → vendredi) entre deux dates incluses, en UTC. */
export function tradingDays(startIso: string, endIso: string): string[] {
  const days: string[] = []
  const end = new Date(endIso).getTime()
  for (let t = new Date(startIso).getTime(); t <= end; t += DAY_MS) {
    const date = new Date(t)
    const weekday = date.getUTCDay()
    if (weekday !== 0 && weekday !== 6) days.push(date.toISOString())
  }
  return days
}

/**
 * Marche aléatoire normalisée : part de 0, arrive exactement à 1, avec des
 * reculs intermédiaires. Sert de « forme » à laquelle on applique ensuite une
 * performance cible — les extrémités de la courbe restent donc exactes.
 */
export function normalizedShape(
  length: number,
  options: { seed: number; volatility?: number; drift?: number }
): number[] {
  const { seed, volatility = 1, drift = 0.08 } = options
  if (length <= 1) return length === 1 ? [1] : []

  const random = createRandom(seed)
  const walk: number[] = [0]
  for (let i = 1; i < length; i += 1) {
    walk.push(walk[i - 1] + drift + gaussian(random) * volatility)
  }

  const first = walk[0]
  const span = walk[length - 1] - first
  // Une marche qui n’avance pas rendrait la normalisation instable.
  if (Math.abs(span) < 1e-6) return walk.map((_, i) => i / (length - 1))
  return walk.map((value) => (value - first) / span)
}

/**
 * Construit une série de valorisation : apports cumulés + performance.
 * La valeur finale vaut exactement `netDeposits + totalPnl`.
 */
export function buildValueSeries(options: {
  days: string[]
  /** Apports datés, dans l’ordre chronologique. */
  deposits: { at: string; amount: number }[]
  totalPnl: number
  shape: number[]
}): SeriesPoint[] {
  const { days, deposits, totalPnl, shape } = options
  let depositIndex = 0
  let cumulated = 0

  return days.map((t, index) => {
    const time = new Date(t).getTime()
    while (depositIndex < deposits.length && new Date(deposits[depositIndex].at).getTime() <= time) {
      cumulated += deposits[depositIndex].amount
      depositIndex += 1
    }
    return { t, value: round2(cumulated + totalPnl * shape[index]) }
  })
}

/**
 * Série intrajournalière — un point toutes les `stepMinutes`, de `first` à
 * `last` inclus. Sert la période « 1D », que la série quotidienne ne peut
 * pas rendre.
 */
export function buildIntradaySeries(options: {
  seed: number
  startIso: string
  endIso: string
  stepMinutes: number
  first: number
  last: number
  volatility?: number
}): SeriesPoint[] {
  const { seed, startIso, endIso, stepMinutes, first, last, volatility = 0.5 } = options
  const start = new Date(startIso).getTime()
  const end = new Date(endIso).getTime()
  const stepMs = stepMinutes * 60_000
  const length = Math.max(2, Math.floor((end - start) / stepMs) + 1)
  const shape = normalizedShape(length, { seed, volatility, drift: 0.05 })

  return shape.map((value, index) => ({
    t: new Date(start + index * stepMs).toISOString(),
    value: round2(first + (last - first) * value),
  }))
}

/** Série courte pour une sparkline, bornée autour d’une valeur de clôture. */
export function buildSparkline(options: {
  seed: number
  length?: number
  /** Dernière valeur : la série y aboutit exactement. */
  last: number
  /** Première valeur : point de départ exact. */
  first: number
  volatility?: number
}): number[] {
  const { seed, length = 32, last, first, volatility = 0.35 } = options
  const shape = normalizedShape(length, { seed, volatility, drift: 0.1 })
  return shape.map((value) => round2(first + (last - first) * value))
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}
