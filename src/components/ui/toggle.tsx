"use client"

import { Switch } from "@base-ui/react/switch"
import { cn } from "@/lib/utils"

/**
 * 05 — Composants · Toggle
 *
 * Activation d’un bot ou d’une option. On = bull (bot en marche).
 */
function Toggle({ className, ...props }: Switch.Root.Props) {
  return (
    <Switch.Root
      data-slot="toggle"
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5",
        "bg-muted data-[checked]:bg-bull",
        "transition-colors duration-(--duration-micro) ease-charte",
        "disabled:pointer-events-none disabled:opacity-50",
        className
      )}
      {...props}
    >
      <Switch.Thumb
        className={cn(
          "size-5 rounded-full bg-neutral-0 shadow-e1",
          "transition-transform duration-(--duration-micro) ease-charte",
          "data-[checked]:translate-x-5"
        )}
      />
    </Switch.Root>
  )
}

export { Toggle }
