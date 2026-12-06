import { directionOf, formatCurrency, formatPercent } from "@/lib/formatters"
import { cn } from "@/lib/utils"

/**
 * Gain ou perte — montant et, si fourni, rendement associé.
 *
 * Le signe est toujours explicite : jamais de montant nu dont le sens
 * dépendrait de la seule couleur.
 */
type ProfitLossProps = Omit<React.ComponentProps<"span">, "children"> & {
  amount: number
  /** Rendement associé. Ratio décimal. */
  percent?: number
  size?: "l" | "m" | "s"
  /** Affiche le rendement sous le montant plutôt qu’à côté. */
  stacked?: boolean
}

const SIZE_CLASS = { l: "type-data-l", m: "type-data-m", s: "type-data-s" } as const

function ProfitLoss({ className, amount, percent, size = "m", stacked = false, ...props }: ProfitLossProps) {
  const direction = directionOf(amount)
  const tone =
    direction === "up" ? "text-ink-bull" : direction === "down" ? "text-ink-bear" : "text-ink-secondary"

  return (
    <span
      data-slot="profit-loss"
      className={cn("inline-flex gap-1.5", stacked ? "flex-col items-end" : "items-baseline", className)}
      {...props}
    >
      <span className={cn(SIZE_CLASS[size], tone)}>{formatCurrency(amount, { signed: true })}</span>
      {percent === undefined ? null : (
        <span className={cn("type-data-s", stacked ? tone : "text-ink-tertiary")}>
          {formatPercent(percent, { signed: true })}
        </span>
      )}
    </span>
  )
}

export { ProfitLoss }
