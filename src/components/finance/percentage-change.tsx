import { Delta } from "@/components/ui/delta"
import { directionOf, formatPercent } from "@/lib/formatters"
import { cn } from "@/lib/utils"

/**
 * Variation en pourcentage.
 *
 * Enveloppe `Delta` (charte) en lui confiant le formatage : la flèche et le
 * fond colorés viennent du composant de la charte, le nombre du formateur.
 * `inverted` sert aux séries où une hausse n’est pas une bonne nouvelle (VIX).
 */
type PercentageChangeProps = Omit<React.ComponentProps<typeof Delta>, "value" | "direction"> & {
  /** Ratio décimal. `0.0432` = +4,32 %. */
  value: number
  digits?: number
  /** Sans le fond coloré : simple texte teinté. */
  plain?: boolean
  inverted?: boolean
}

function PercentageChange({
  className,
  value,
  digits = 2,
  plain = false,
  inverted = false,
  ...props
}: PercentageChangeProps) {
  const raw = directionOf(value)
  const direction = inverted && raw !== "flat" ? (raw === "up" ? "down" : "up") : raw
  const label = formatPercent(value, { signed: true, digits })

  if (plain) {
    return (
      <span
        data-slot="percentage-change"
        className={cn(
          "type-data-m",
          direction === "up" && "text-ink-bull",
          direction === "down" && "text-ink-bear",
          direction === "flat" && "text-ink-secondary",
          className
        )}
      >
        {label}
      </span>
    )
  }

  return <Delta direction={direction} value={label.replace(/^[+−]/, "")} className={className} {...props} />
}

export { PercentageChange }
