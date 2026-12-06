"use client"

import * as React from "react"
import { TimeRangeSelector } from "@/components/finance/time-range-selector"
import { Toggle } from "@/components/ui/toggle"
import { PercentageChange } from "@/components/finance/percentage-change"
import { PriceDisplay } from "@/components/finance/price-display"
import { formatAxisDate, formatCurrency, formatDateTime, formatTime } from "@/lib/formatters"
import { cn } from "@/lib/utils"
import type { SeriesPoint, Timeframe } from "@/types/finance"
import type { CashFlow } from "@/types/portfolio"

/**
 * Courbe de valorisation du portefeuille.
 *
 * Tracé en SVG, sans dépendance : le projet n’embarque pas de bibliothèque de
 * graphiques et la charte n’en impose pas. Le `viewBox` s’étire avec le
 * conteneur (`preserveAspectRatio="none"`) pendant que les traits gardent leur
 * épaisseur (`vectorEffect`) ; les textes, eux, sont du HTML posé par-dessus,
 * donc jamais déformés.
 */

const VIEW_WIDTH = 1000
const VIEW_HEIGHT = 260
/**
 * Le tracé occupe toute la hauteur du `viewBox` : la respiration vient de
 * l’échelle (6 % de marge sur les valeurs), pas d’un padding interne. Grille
 * HTML et courbe SVG partagent donc exactement le même repère, quelle que
 * soit la hauteur réelle du graphique.
 */
const PLOT_HEIGHT = "h-50 sm:h-60 lg:h-65"

/** Nombre de séances couvertes par chaque période. `null` = toute la série. */
const RANGE_SESSIONS: Record<Timeframe, number | null> = {
  "1D": 0,
  "1W": 5,
  "1M": 22,
  "3M": 66,
  "6M": 132,
  YTD: null,
  "1Y": null,
  ALL: null,
}

type PortfolioChartProps = {
  /** Série quotidienne complète. */
  series: SeriesPoint[]
  /** Séance en cours, utilisée par la période « 1D ». */
  intraday: SeriesPoint[]
  benchmark?: SeriesPoint[]
  benchmarkLabel?: string
  cashFlows?: CashFlow[]
  defaultRange?: Timeframe
  className?: string
}

type Scale = { min: number; max: number }

function buildPath(points: SeriesPoint[], scale: Scale, close: boolean): string {
  if (points.length === 0) return ""
  const span = scale.max - scale.min || 1
  const stepX = points.length > 1 ? VIEW_WIDTH / (points.length - 1) : 0

  const coords = points.map((point, index) => {
    const x = index * stepX
    const y = (1 - (point.value - scale.min) / span) * VIEW_HEIGHT
    return `${x.toFixed(2)},${y.toFixed(2)}`
  })

  const line = `M${coords.join(" L")}`
  return close ? `${line} L${VIEW_WIDTH},${VIEW_HEIGHT} L0,${VIEW_HEIGHT} Z` : line
}

function PortfolioChart({
  series,
  intraday,
  benchmark,
  benchmarkLabel = "S&P 500",
  cashFlows = [],
  defaultRange = "6M",
  className,
}: PortfolioChartProps) {
  const [range, setRange] = React.useState<Timeframe>(defaultRange)
  const [showBenchmark, setShowBenchmark] = React.useState(false)
  const [hover, setHover] = React.useState<number | null>(null)

  const intradayRange = range === "1D"

  const { points, benchmarkPoints } = React.useMemo(() => {
    if (intradayRange) return { points: intraday, benchmarkPoints: [] as SeriesPoint[] }
    const sessions = RANGE_SESSIONS[range]
    const start = sessions === null ? 0 : Math.max(0, series.length - sessions)
    return {
      points: series.slice(start),
      benchmarkPoints: benchmark ? benchmark.slice(start) : [],
    }
  }, [intradayRange, intraday, range, series, benchmark])

  const withBenchmark = showBenchmark && benchmarkPoints.length > 1

  const scale = React.useMemo<Scale>(() => {
    const values = points.map((point) => point.value)
    if (withBenchmark) values.push(...benchmarkPoints.map((point) => point.value))
    const min = Math.min(...values)
    const max = Math.max(...values)
    // 6 % de respiration : la courbe ne touche jamais le cadre.
    const padding = (max - min || Math.abs(max) * 0.02 || 1) * 0.06
    return { min: min - padding, max: max + padding }
  }, [points, benchmarkPoints, withBenchmark])

  const first = points[0]?.value ?? 0
  const last = points.at(-1)?.value ?? 0
  const activeIndex = hover ?? points.length - 1
  const activePoint = points[activeIndex]
  const activeValue = activePoint?.value ?? last

  // La variation se lit toujours par rapport au début de la période affichée.
  const changeAbsolute = activeValue - first
  const changeRelative = first === 0 ? 0 : changeAbsolute / first
  const positive = changeAbsolute >= 0

  const lineColor = positive ? "var(--color-text-bull)" : "var(--color-text-bear)"
  const areaId = React.useId()

  const gridValues = React.useMemo(() => {
    const steps = 4
    return Array.from({ length: steps + 1 }, (_, index) => scale.max - ((scale.max - scale.min) / steps) * index)
  }, [scale])

  const axisLabels = React.useMemo(() => {
    if (points.length === 0) return []
    const count = Math.min(5, points.length)
    const granularity = !intradayRange && points.length > 70 ? "month" : "day"
    return Array.from({ length: count }, (_, index) => {
      const pointIndex = Math.round((index * (points.length - 1)) / (count - 1 || 1))
      const point = points[pointIndex]
      return {
        key: point.t,
        label: intradayRange ? formatTime(point.t) : formatAxisDate(point.t, granularity),
      }
    })
  }, [points, intradayRange])

  /** Apports tombant dans la fenêtre affichée, en position relative. */
  const flowMarkers = React.useMemo(() => {
    if (points.length < 2 || intradayRange) return []
    const start = new Date(points[0].t).getTime()
    const end = new Date(points.at(-1)!.t).getTime()
    const span = end - start || 1

    return cashFlows
      .map((flow) => ({ flow, time: new Date(flow.t).getTime() }))
      .filter(({ time }) => time > start && time <= end)
      .map(({ flow, time }) => ({ flow, ratio: (time - start) / span }))
  }, [cashFlows, points, intradayRange])

  const handlePointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width === 0 || points.length === 0) return
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    setHover(Math.round(ratio * (points.length - 1)))
  }

  const hoverRatio = points.length > 1 ? activeIndex / (points.length - 1) : 0
  const valueSpan = scale.max - scale.min || 1
  const hoverTop = 1 - (activeValue - scale.min) / valueSpan

  return (
    <div className={cn("flex flex-col gap-5", className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="flex flex-col gap-1.5">
          <PriceDisplay value={activeValue} size="xl" />
          <div className="flex flex-wrap items-center gap-2">
            <PercentageChange value={changeRelative} />
            <span className="type-body-s text-ink-tertiary">
              {formatCurrency(changeAbsolute, { signed: true })} ·{" "}
              {hover === null ? `${range} to date` : formatDateTime(activePoint!.t)}
            </span>
          </div>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-4">
          {benchmark && benchmark.length > 1 ? (
            <label className="flex cursor-pointer items-center gap-2">
              <Toggle
                checked={showBenchmark}
                onCheckedChange={setShowBenchmark}
                className="h-5 w-9 data-[checked]:bg-brand [&>span]:size-4 [&>span]:data-[checked]:translate-x-4"
              />
              <span className="type-label-s whitespace-nowrap text-ink-secondary">{benchmarkLabel}</span>
            </label>
          ) : null}
          <TimeRangeSelector value={range} onValueChange={setRange} />
        </div>
      </div>

      <figure className="m-0 flex flex-col gap-2">
        <div className="flex min-w-0 gap-3">
          {/* Axe des ordonnées : HTML, donc jamais étiré par le viewBox. */}
          <div
            className={cn("flex w-14 shrink-0 flex-col justify-between sm:w-16", PLOT_HEIGHT)}
            aria-hidden
          >
            {gridValues.map((value) => (
              // `h-0` : l’étiquette se centre sur sa graduation, pas en dessous.
              <span key={value} className="type-data-s flex h-0 items-center text-ink-tertiary">
                {formatCurrency(value, { compact: true })}
              </span>
            ))}
          </div>

          <div
            className={cn("relative min-w-0 flex-1 touch-pan-y", PLOT_HEIGHT)}
            onPointerMove={handlePointer}
            onPointerLeave={() => setHover(null)}
            role="img"
            aria-label={`Portfolio value over ${range}: ${formatCurrency(last)}, ${
              positive ? "up" : "down"
            } ${formatCurrency(Math.abs(changeAbsolute))} over the period.`}
          >
            {/* Grille — lignes HTML alignées sur les graduations. */}
            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden>
              {gridValues.map((value) => (
                <span key={value} className="h-px w-full bg-grid" />
              ))}
            </div>

            <svg
              viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
              preserveAspectRatio="none"
              className="absolute inset-0 size-full"
              aria-hidden
            >
              <defs>
                <linearGradient id={areaId} x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor={positive ? "rgb(22 199 132 / 0.35)" : "rgb(246 70 93 / 0.35)"}
                  />
                  <stop offset="100%" stopColor={positive ? "rgb(22 199 132 / 0)" : "rgb(246 70 93 / 0)"} />
                </linearGradient>
              </defs>

              <path d={buildPath(points, scale, true)} fill={`url(#${areaId})`} />

              {withBenchmark ? (
                <path
                  d={buildPath(benchmarkPoints, scale, false)}
                  fill="none"
                  stroke="var(--color-neutral-500)"
                  strokeWidth={1.5}
                  strokeDasharray="5 4"
                  vectorEffect="non-scaling-stroke"
                />
              ) : null}

              <path
                d={buildPath(points, scale, false)}
                fill="none"
                stroke={lineColor}
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>

            {/* Apports — trait vertical discret, hors tracé. */}
            {flowMarkers.map(({ flow, ratio }) => (
              <span
                key={flow.t}
                className="pointer-events-none absolute inset-y-0 w-px border-l border-dashed border-line-strong"
                style={{ left: `${ratio * 100}%` }}
                title={`Deposit ${formatCurrency(flow.amount)}`}
                aria-hidden
              />
            ))}

            {/* Réticule — seulement au survol. */}
            {hover !== null && activePoint ? (
              <>
                <span
                  className="pointer-events-none absolute inset-y-0 w-px bg-crosshair"
                  style={{ left: `${hoverRatio * 100}%` }}
                  aria-hidden
                />
                <span
                  className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-surface"
                  style={{
                    left: `${hoverRatio * 100}%`,
                    top: `${hoverTop * 100}%`,
                    borderColor: lineColor,
                  }}
                  aria-hidden
                />
                <div
                  className={cn(
                    "pointer-events-none absolute top-2 z-10 flex min-w-40 flex-col gap-1",
                    "rounded-md border border-line bg-raised px-3 py-2 shadow-e2"
                  )}
                  style={{
                    left: `${hoverRatio * 100}%`,
                    transform: `translateX(${hoverRatio > 0.7 ? "-100%" : hoverRatio < 0.3 ? "0%" : "-50%"})`,
                  }}
                >
                  <span className="type-body-s text-ink-tertiary">{formatDateTime(activePoint.t)}</span>
                  <span className="type-data-m text-ink">{formatCurrency(activePoint.value)}</span>
                  {withBenchmark && benchmarkPoints[activeIndex] ? (
                    <span className="type-data-s text-ink-tertiary">
                      {benchmarkLabel} {formatCurrency(benchmarkPoints[activeIndex].value, { compact: true })}
                    </span>
                  ) : null}
                </div>
              </>
            ) : null}
          </div>
        </div>

        {/* Axe des abscisses. */}
        <div className="flex justify-between pl-[68px] sm:pl-[76px]" aria-hidden>
          {axisLabels.map((label) => (
            <span key={label.key} className="type-data-s text-ink-tertiary">
              {label.label}
            </span>
          ))}
        </div>
      </figure>
    </div>
  )
}

export { PortfolioChart }
