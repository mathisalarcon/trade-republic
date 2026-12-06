"use client"

import { Check, ChevronsUpDown } from "lucide-react"
import { Select as SelectPrimitive } from "@base-ui/react/select"
import { cn } from "@/lib/utils"

/**
 * Select — choix unique dans une liste courte (devise, tri, benchmark).
 * Déclencheur aligné sur `Button variant="secondary"`, popup sur `raised`.
 */
function Select<Value>(props: SelectPrimitive.Root.Props<Value>) {
  return <SelectPrimitive.Root {...props} />
}

function SelectTrigger({
  className,
  size = "m",
  children,
  ...props
}: SelectPrimitive.Trigger.Props & { size?: "s" | "m" }) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      className={cn(
        "flex items-center justify-between gap-2 rounded-md border border-line-strong bg-[var(--color-action-secondary)] text-ink",
        "bg-[image:var(--gradient-button-sheen-subtle)] shadow-button-secondary",
        "transition-colors duration-(--duration-micro) ease-charte",
        "hover:bg-subtle data-disabled:pointer-events-none data-disabled:opacity-50",
        size === "s" ? "type-label-s h-8 min-w-28 px-2.5" : "type-label-m h-10 min-w-36 px-3",
        className
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon className="flex">
        <ChevronsUpDown className="size-4 text-ink-tertiary" aria-hidden />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  )
}

function SelectValue(props: SelectPrimitive.Value.Props) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />
}

function SelectContent({ className, children, ...props }: SelectPrimitive.Popup.Props) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner className="z-50 outline-none" sideOffset={6}>
        <SelectPrimitive.Popup
          data-slot="select-content"
          className={cn(
            "max-h-(--available-height) min-w-(--anchor-width) overflow-y-auto rounded-md border border-line bg-raised p-1 shadow-e3",
            "origin-(--transform-origin) transition-[transform,opacity] duration-(--duration-micro) ease-charte",
            "data-starting-style:scale-[0.98] data-starting-style:opacity-0",
            "data-ending-style:scale-[0.98] data-ending-style:opacity-0",
            className
          )}
          {...props}
        >
          {children}
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  )
}

function SelectItem({ className, children, ...props }: SelectPrimitive.Item.Props) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "type-label-m grid cursor-default grid-cols-[16px_1fr] items-center gap-2 rounded-sm px-2 py-1.5 text-ink-secondary outline-none",
        "data-highlighted:bg-subtle data-highlighted:text-ink",
        "data-disabled:pointer-events-none data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      <SelectPrimitive.ItemIndicator className="col-start-1 flex">
        <Check className="size-3.5 text-ink-brand" aria-hidden />
      </SelectPrimitive.ItemIndicator>
      <SelectPrimitive.ItemText className="col-start-2">{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  )
}

export { Select, SelectTrigger, SelectValue, SelectContent, SelectItem }
