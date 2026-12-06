"use client"

import { Tabs } from "@base-ui/react/tabs"
import { cn } from "@/lib/utils"

/**
 * 05 — Composants · Segmented control
 *
 * Sélecteur de période pour les graphiques.
 */
function SegmentedControl({ className, ...props }: Tabs.Root.Props) {
  return <Tabs.Root data-slot="segmented-control" className={cn("inline-flex", className)} {...props} />
}

function SegmentedControlList({ className, ...props }: Tabs.List.Props) {
  return (
    <Tabs.List
      data-slot="segmented-control-list"
      className={cn("inline-flex items-center gap-0.5 rounded-md bg-subtle p-[3px]", className)}
      {...props}
    />
  )
}

function SegmentedControlItem({ className, ...props }: Tabs.Tab.Props) {
  return (
    <Tabs.Tab
      data-slot="segmented-control-item"
      className={cn(
        "type-label-s flex items-center rounded-sm px-3 py-1.5 text-ink-tertiary",
        "transition-all duration-(--duration-micro) ease-charte",
        "hover:text-ink-secondary",
        "aria-selected:bg-raised aria-selected:text-ink aria-selected:shadow-e1",
        className
      )}
      {...props}
    />
  )
}

export { SegmentedControl, SegmentedControlList, SegmentedControlItem }
