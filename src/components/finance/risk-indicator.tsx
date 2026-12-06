import { cn } from "@/lib/utils"
import type { RiskLevel } from "@/types/finance"

/**
 * Niveau de risque — échelle ordonnée à quatre crans.
 *
 * La jauge est doublée d’un libellé : le niveau ne se lit jamais à la seule
 * couleur, et l’échelle reste lisible en niveaux de gris.
 */
const LEVELS: RiskLevel[] = ["low", "moderate", "elevated", "high"]

const LEVEL_META: Record<RiskLevel, { label: string; tone: string; text: string }> = {
  low: { label: "Low", tone: "bg-bull", text: "text-ink-bull" },
  moderate: { label: "Moderate", tone: "bg-bull", text: "text-ink-bull" },
  elevated: { label: "Elevated", tone: "bg-warning", text: "text-ink-warning" },
  high: { label: "High", tone: "bg-bear", text: "text-ink-bear" },
}

type RiskIndicatorProps = Omit<React.ComponentProps<"div">, "children"> & {
  level: RiskLevel
  /** Masque le libellé : barres seules, dans un tableau par exemple. */
  hideLabel?: boolean
}

function RiskIndicator({ className, level, hideLabel = false, ...props }: RiskIndicatorProps) {
  const activeIndex = LEVELS.indexOf(level)
  const { label, tone, text } = LEVEL_META[level]

  return (
    <div
      data-slot="risk-indicator"
      role="img"
      aria-label={`Risk level: ${label}`}
      className={cn("inline-flex items-center gap-2", className)}
      {...props}
    >
      <span className="flex items-end gap-0.5" aria-hidden>
        {LEVELS.map((step, index) => (
          <span
            key={step}
            className={cn(
              "w-1 rounded-full transition-colors duration-(--duration-micro)",
              index === 0 && "h-2",
              index === 1 && "h-2.5",
              index === 2 && "h-3",
              index === 3 && "h-3.5",
              index <= activeIndex ? tone : "bg-muted"
            )}
          />
        ))}
      </span>
      {hideLabel ? null : <span className={cn("type-label-s", text)}>{label}</span>}
    </div>
  )
}

export { RiskIndicator, LEVEL_META }
