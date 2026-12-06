import { formatPercent } from "@/lib/formatters"
import { cn } from "@/lib/utils"

/**
 * Confiance déclarée par l’agent.
 *
 * Le libellé dit « declared » et le `title` le rappelle : il s’agit de
 * l’auto-évaluation du modèle, pas d’une probabilité validée
 * statistiquement. Le dégradé IA est réservé à ce type d’indicateur.
 */
type ConfidenceIndicatorProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Ratio décimal, de 0 à 1. */
  value: number
  label?: string
  size?: "s" | "m"
  /** Affiche la valeur sans la jauge (tableaux denses). */
  valueOnly?: boolean
}

function ConfidenceIndicator({
  className,
  value,
  label = "Declared confidence",
  size = "m",
  valueOnly = false,
  ...props
}: ConfidenceIndicatorProps) {
  const percent = Math.min(100, Math.max(0, value * 100))
  const formatted = formatPercent(value, { digits: 0 })

  if (valueOnly) {
    return (
      <span
        className={cn("type-data-m text-ink-ai", className)}
        title="Self-reported by the agent — not a statistically validated probability"
      >
        {formatted}
      </span>
    )
  }

  return (
    <div
      data-slot="confidence-indicator"
      className={cn("flex min-w-0 flex-col gap-1.5", className)}
      title="Self-reported by the agent — not a statistically validated probability"
      {...props}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="type-overline truncate text-ink-tertiary">{label}</span>
        <span className="type-data-s shrink-0 text-ink-ai">{formatted}</span>
      </div>
      <div
        role="meter"
        aria-valuenow={Math.round(percent)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        className={cn("w-full overflow-hidden rounded-full bg-subtle", size === "s" ? "h-1" : "h-1.5")}
      >
        <div className="gradient-ai h-full rounded-full" style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}

export { ConfidenceIndicator }
