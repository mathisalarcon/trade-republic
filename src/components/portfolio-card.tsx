import { Badge } from "@/components/ui/badge"
import { Card, CardHeader, CardOverline } from "@/components/ui/card"
import { Delta } from "@/components/ui/delta"
import {
  SegmentedControl,
  SegmentedControlItem,
  SegmentedControlList,
} from "@/components/ui/segmented-control"
import { Sparkline } from "@/components/ui/sparkline"
import { cn } from "@/lib/utils"

/**
 * 05 — Composants · Portfolio card
 *
 * KPI principal du dashboard : valeur totale, variation du jour, courbe et
 * sélecteur de période.
 */
const PERIODS = ["1H", "1J", "1S", "1M", "1A", "Tout"] as const

type PortfolioCardProps = React.ComponentProps<typeof Card> & {
  /** Valeur totale déjà formatée. Ex. `$128 450,32`. */
  value: string
  /** Variation du jour déjà formatée, sans flèche. Ex. `3,12 %`. */
  change: string
  /** Variation absolue déjà formatée. Ex. `+3 884,10 $ aujourd’hui`. */
  changeAbsolute: string
  trend?: "up" | "down"
  history: number[]
  managedByAi?: boolean
  defaultPeriod?: (typeof PERIODS)[number]
}

function PortfolioCard({
  className,
  value,
  change,
  changeAbsolute,
  trend = "up",
  history,
  managedByAi = false,
  defaultPeriod = "1J",
  ...props
}: PortfolioCardProps) {
  return (
    <Card className={cn("w-90", className)} {...props}>
      <CardHeader>
        <CardOverline>Valeur du portefeuille</CardOverline>
        {managedByAi ? <Badge tone="ai">Géré par l’IA</Badge> : null}
      </CardHeader>

      <p className="type-data-xl text-ink">{value}</p>

      <div className="flex items-center gap-2">
        <Delta direction={trend} value={change} />
        <span className="type-body-s text-ink-tertiary">{changeAbsolute}</span>
      </div>

      <Sparkline points={history} trend={trend} width={320} height={96} area className="w-full" />

      <SegmentedControl defaultValue={defaultPeriod}>
        <SegmentedControlList>
          {PERIODS.map((period) => (
            <SegmentedControlItem key={period} value={period}>
              {period}
            </SegmentedControlItem>
          ))}
        </SegmentedControlList>
      </SegmentedControl>
    </Card>
  )
}

export { PortfolioCard }
