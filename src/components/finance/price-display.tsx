import { cva, type VariantProps } from "class-variance-authority"
import { formatCurrency, formatPrice } from "@/lib/formatters"
import { cn } from "@/lib/utils"

/**
 * Affichage d’un montant.
 *
 * Toujours en monospace tabulaire : les chiffres restent alignés d’une ligne
 * à l’autre et ne « dansent » pas quand une valeur change.
 */
const priceVariants = cva("tabular-nums text-ink", {
  variants: {
    size: {
      xl: "type-data-xl",
      l: "type-data-l",
      m: "type-data-m",
      s: "type-data-s",
    },
  },
  defaultVariants: { size: "m" },
})

type PriceDisplayProps = Omit<React.ComponentProps<"span">, "children"> &
  VariantProps<typeof priceVariants> & {
    value: number
    /** Avec le symbole de la devise. Sinon, nombre brut (cours unitaire). */
    currency?: boolean
    /** Notation compacte, pour les axes et les cartouches. */
    compact?: boolean
    signed?: boolean
  }

function PriceDisplay({
  className,
  value,
  size = "m",
  currency = true,
  compact = false,
  signed = false,
  ...props
}: PriceDisplayProps) {
  return (
    <span data-slot="price-display" className={cn(priceVariants({ size, className }))} {...props}>
      {currency ? formatCurrency(value, { compact, signed }) : formatPrice(value)}
    </span>
  )
}

export { PriceDisplay, priceVariants }
