"use client"

import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"
import { cn } from "@/lib/utils"

/**
 * Tooltip — libellé court au survol / focus. Surface `raised`, élévation e2,
 * apparition 120 ms (micro-interaction).
 *
 * `TooltipProvider` est monté une fois dans l’App Shell.
 */
const TooltipProvider = TooltipPrimitive.Provider
const TooltipRoot = TooltipPrimitive.Root
const TooltipTrigger = TooltipPrimitive.Trigger

function TooltipContent({
  className,
  children,
  sideOffset = 8,
  side,
  align,
  ...props
}: TooltipPrimitive.Popup.Props &
  Pick<TooltipPrimitive.Positioner.Props, "sideOffset" | "side" | "align">) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Positioner sideOffset={sideOffset} side={side} align={align} className="z-50">
        <TooltipPrimitive.Popup
          data-slot="tooltip-content"
          className={cn(
            "type-label-s max-w-64 rounded-sm border border-line bg-raised px-2.5 py-1.5 text-ink shadow-e2",
            "origin-(--transform-origin) transition-[transform,opacity] duration-(--duration-micro) ease-charte",
            "data-starting-style:scale-[0.98] data-starting-style:opacity-0",
            "data-ending-style:scale-[0.98] data-ending-style:opacity-0",
            className
          )}
          {...props}
        >
          {children}
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  )
}

/** Raccourci : déclencheur + contenu, pour les cas simples. */
function Tooltip({
  content,
  children,
  side,
  align,
  sideOffset,
  ...props
}: TooltipPrimitive.Root.Props & {
  content: React.ReactNode
  children: React.ReactNode
  side?: TooltipPrimitive.Positioner.Props["side"]
  align?: TooltipPrimitive.Positioner.Props["align"]
  sideOffset?: number
}) {
  return (
    <TooltipRoot {...props}>
      <TooltipTrigger render={children as React.ReactElement<Record<string, unknown>>} />
      <TooltipContent side={side} align={align} sideOffset={sideOffset}>
        {content}
      </TooltipContent>
    </TooltipRoot>
  )
}

export { Tooltip, TooltipProvider, TooltipRoot, TooltipTrigger, TooltipContent }
