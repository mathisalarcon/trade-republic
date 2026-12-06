import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

/**
 * 05 — Composants · Delta
 *
 * Variation de prix / P&L. Monospace, signe + flèche obligatoires.
 */
const deltaVariants = cva("type-data-m inline-flex shrink-0 items-center rounded-xs px-2 py-0.5", {
  variants: {
    direction: {
      up: "bg-bull-subtle text-ink-bull",
      down: "bg-bear-subtle text-ink-bear",
      flat: "bg-subtle text-ink-secondary",
    },
  },
  defaultVariants: {
    direction: "up",
  },
})

const ARROW = { up: "▲", down: "▼", flat: "" } as const

type DeltaProps = Omit<React.ComponentProps<"span">, "children"> &
  VariantProps<typeof deltaVariants> & {
    /** Valeur déjà formatée, sans flèche. Ex. `2,34 %`. */
    value: string
  }

function Delta({ className, direction = "up", value, ...props }: DeltaProps) {
  const arrow = ARROW[direction ?? "up"]
  return (
    <span data-slot="delta" className={cn(deltaVariants({ direction, className }))} {...props}>
      {arrow ? `${arrow} ${value}` : value}
    </span>
  )
}

export { Delta, deltaVariants }
