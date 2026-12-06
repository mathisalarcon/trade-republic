"use client"

import {
  SegmentedControl,
  SegmentedControlItem,
  SegmentedControlList,
} from "@/components/ui/segmented-control"
import { cn } from "@/lib/utils"
import type { Timeframe } from "@/types/finance"

/**
 * Sélecteur de période.
 *
 * Construit sur le `SegmentedControl` de la charte — aucun style propre,
 * seulement la liste des périodes et le contrôle de la valeur.
 */
const DEFAULT_RANGES: Timeframe[] = ["1D", "1W", "1M", "3M", "6M", "YTD", "1Y", "ALL"]

type TimeRangeSelectorProps = {
  value: Timeframe
  onValueChange: (value: Timeframe) => void
  ranges?: Timeframe[]
  className?: string
  /** Libellé du groupe, pour les lecteurs d’écran. */
  label?: string
}

function TimeRangeSelector({
  value,
  onValueChange,
  ranges = DEFAULT_RANGES,
  className,
  label = "Time range",
}: TimeRangeSelectorProps) {
  return (
    <SegmentedControl
      value={value}
      onValueChange={(next) => onValueChange(next as Timeframe)}
      className={cn("min-w-0 max-w-full", className)}
    >
      <SegmentedControlList aria-label={label} className="max-w-full overflow-x-auto">
        {ranges.map((range) => (
          <SegmentedControlItem key={range} value={range} className="shrink-0">
            {range}
          </SegmentedControlItem>
        ))}
      </SegmentedControlList>
    </SegmentedControl>
  )
}

export { TimeRangeSelector, DEFAULT_RANGES }
