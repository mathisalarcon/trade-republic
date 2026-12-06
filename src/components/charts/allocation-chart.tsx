"use client"

import * as React from "react"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs"
import { formatCurrency, formatPercent } from "@/lib/formatters"
import { cn } from "@/lib/utils"
import type { AllocationBreakdown, AllocationSlice } from "@/types/portfolio"

/**
 * Répartition du portefeuille — anneau et légende détaillée.
 *
 * Le tracé est un cercle unique dont chaque part est un segment de
 * `stroke-dasharray` : pas de dépendance, un seul nœud par part, et un
 * `viewBox` carré qui ne déforme jamais le dessin.
 */

const RADIUS = 56
const STROKE = 18
const CIRCUMFERENCE = 2 * Math.PI * RADIUS
/** Interstice entre deux parts, en unités de circonférence. */
const GAP = 1.5

type DonutProps = {
  slices: AllocationSlice[]
  total: number
  activeKey: string | null
  onHover: (key: string | null) => void
}

function Donut({ slices, total, activeKey, onHover }: DonutProps) {
  // Décalage cumulé de chaque part, calculé avant le rendu.
  const offsets = slices.reduce<number[]>((acc, slice, index) => {
    acc.push(index === 0 ? 0 : acc[index - 1] + slices[index - 1].weight * CIRCUMFERENCE)
    return acc
  }, [])

  return (
    <div className="relative mx-auto size-40 shrink-0 sm:size-44">
      <svg viewBox="0 0 160 160" className="size-full -rotate-90" role="presentation">
        <circle
          cx="80"
          cy="80"
          r={RADIUS}
          fill="none"
          stroke="var(--color-bg-subtle)"
          strokeWidth={STROKE}
        />
        {slices.map((slice, index) => {
          const length = Math.max(0, slice.weight * CIRCUMFERENCE - GAP)
          const dash = `${length} ${CIRCUMFERENCE - length}`
          const dashOffset = -offsets[index]
          const dimmed = activeKey !== null && activeKey !== slice.key

          return (
            <circle
              key={slice.key}
              cx="80"
              cy="80"
              r={RADIUS}
              fill="none"
              stroke={slice.color}
              strokeWidth={activeKey === slice.key ? STROKE + 4 : STROKE}
              strokeDasharray={dash}
              strokeDashoffset={dashOffset}
              strokeLinecap="butt"
              className="transition-all duration-(--duration-micro) ease-charte"
              style={{ opacity: dimmed ? 0.3 : 1 }}
              onMouseEnter={() => onHover(slice.key)}
              onMouseLeave={() => onHover(null)}
            />
          )
        })}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-0.5">
        <span className="type-overline text-ink-tertiary">Total</span>
        <span className="type-data-m text-ink">{formatCurrency(total, { compact: true })}</span>
      </div>
    </div>
  )
}

function Legend({
  slices,
  activeKey,
  onHover,
}: {
  slices: AllocationSlice[]
  activeKey: string | null
  onHover: (key: string | null) => void
}) {
  return (
    <ul className="flex min-w-0 flex-1 flex-col">
      {slices.map((slice) => (
        <li
          key={slice.key}
          onMouseEnter={() => onHover(slice.key)}
          onMouseLeave={() => onHover(null)}
          className={cn(
            "flex items-center gap-2.5 rounded-sm px-2 py-1.5",
            "transition-colors duration-(--duration-micro) ease-charte",
            activeKey === slice.key && "bg-subtle"
          )}
        >
          <span
            className="size-2.5 shrink-0 rounded-xs"
            style={{ backgroundColor: slice.color }}
            aria-hidden
          />
          <span className="type-label-s min-w-0 flex-1 truncate text-ink-secondary">{slice.label}</span>
          <span className="type-data-s shrink-0 text-ink-tertiary">
            {formatCurrency(slice.value, { compact: true })}
          </span>
          <span className="type-data-m w-14 shrink-0 text-right text-ink">
            {formatPercent(slice.weight, { digits: 1 })}
          </span>
        </li>
      ))}
    </ul>
  )
}

type AllocationChartProps = {
  breakdowns: AllocationBreakdown[]
  total: number
  className?: string
}

function AllocationChart({ breakdowns, total, className }: AllocationChartProps) {
  const [activeKey, setActiveKey] = React.useState<string | null>(null)

  return (
    <Tabs
      defaultValue={breakdowns[0]?.id}
      onValueChange={() => setActiveKey(null)}
      className={cn("gap-5", className)}
    >
      <TabsList>
        {breakdowns.map((breakdown) => (
          <TabsTab key={breakdown.id} value={breakdown.id}>
            {breakdown.label}
          </TabsTab>
        ))}
      </TabsList>

      {breakdowns.map((breakdown) => (
        <TabsPanel key={breakdown.id} value={breakdown.id} className="@container">
          <div className="flex flex-col items-center gap-6 @lg:flex-row @lg:items-center @lg:gap-8">
            <Donut
              slices={breakdown.slices}
              total={total}
              activeKey={activeKey}
              onHover={setActiveKey}
            />
            <Legend slices={breakdown.slices} activeKey={activeKey} onHover={setActiveKey} />
          </div>
        </TabsPanel>
      ))}
    </Tabs>
  )
}

export { AllocationChart }
