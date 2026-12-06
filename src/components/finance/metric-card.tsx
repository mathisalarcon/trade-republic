import type { LucideIcon } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Sparkline } from "@/components/ui/sparkline"
import { PercentageChange } from "@/components/finance/percentage-change"
import { PriceDisplay } from "@/components/finance/price-display"
import { directionOf, formatCurrency, formatPercent } from "@/lib/formatters"
import { cn } from "@/lib/utils"

/**
 * Indicateur clé.
 *
 * Deux rendus pour un même bloc : `card` quand il vit seul, `plain` quand
 * plusieurs indicateurs partagent une surface — c’est le cas sur le dashboard,
 * où une grille unique évite l’empilement de cartes.
 */
type MetricCardProps = Omit<React.ComponentProps<"div">, "children"> & {
  label: string
  value: number
  /** Variation relative. Ratio décimal. */
  changePercent?: number
  /** Variation absolue, devise de base. */
  changeAbsolute?: number
  /** Texte de contexte sous la valeur, quand il n’y a pas de variation. */
  hint?: string
  icon?: LucideIcon
  sparkline?: number[]
  /**
   * Visuel libre au pied de la carte (jauge, barre de répartition) quand
   * l’indicateur n’a pas de série temporelle. Ignoré si `sparkline` est fourni.
   */
  chart?: React.ReactNode
  /**
   * Nature de la valeur. `percent` attend un ratio décimal (`0.1532`),
   * comme partout ailleurs dans le modèle.
   */
  format?: "currency" | "number" | "percent"
  size?: "l" | "m"
  variant?: "card" | "plain"
  /** Teinte la valeur selon son signe (P&L). */
  colorValue?: boolean
}

function MetricCard({
  className,
  label,
  value,
  changePercent,
  changeAbsolute,
  hint,
  icon: Icon,
  sparkline,
  chart,
  format = "currency",
  size = "m",
  variant = "plain",
  colorValue = false,
  ...props
}: MetricCardProps) {
  const direction = directionOf(value)
  // La courbe suit la variation annoncée ; à défaut, sa propre pente — une
  // série qui descend ne doit pas être tracée en vert.
  const slope = sparkline ? (sparkline.at(-1) ?? 0) - (sparkline[0] ?? 0) : 0
  const sparklineTrend =
    directionOf(changePercent ?? slope) === "down" ? ("down" as const) : ("up" as const)
  const valueTone = colorValue
    ? direction === "up"
      ? "text-ink-bull"
      : direction === "down"
        ? "text-ink-bear"
        : "text-ink-secondary"
    : "text-ink"

  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="type-overline truncate text-ink-tertiary">{label}</span>
        {Icon ? <Icon className="size-4 shrink-0 text-ink-tertiary" aria-hidden /> : null}
      </div>

      {format === "percent" ? (
        <span className={cn(size === "l" ? "type-data-xl" : "type-data-l", "truncate", valueTone)}>
          {formatPercent(value, { signed: colorValue })}
        </span>
      ) : (
        <PriceDisplay
          value={value}
          size={size === "l" ? "xl" : "l"}
          currency={format === "currency"}
          signed={colorValue}
          className={cn("truncate", valueTone)}
        />
      )}

      <div className="flex min-h-5 items-center gap-2">
        {changePercent === undefined ? null : (
          <PercentageChange value={changePercent} plain className="type-data-s" />
        )}
        {changeAbsolute === undefined ? null : (
          <span className="type-body-s truncate text-ink-tertiary">
            {formatCurrency(changeAbsolute, { signed: true })}
          </span>
        )}
        {changePercent === undefined && changeAbsolute === undefined && hint ? (
          <span className="type-body-s truncate text-ink-tertiary">{hint}</span>
        ) : null}
      </div>

      {sparkline ? (
        <Sparkline
          points={sparkline}
          trend={sparklineTrend}
          width={160}
          height={36}
          area
          className="mt-1 w-full"
        />
      ) : chart ? (
        <div className="mt-1">{chart}</div>
      ) : null}
    </>
  )

  if (variant === "card") {
    return (
      <Card className={cn("gap-2", className)} {...props}>
        {body}
      </Card>
    )
  }

  return (
    <div data-slot="metric-card" className={cn("flex min-w-0 flex-col gap-2", className)} {...props}>
      {body}
    </div>
  )
}

export { MetricCard }
