import { Sparkle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardTitle } from "@/components/ui/card"
import { Sparkline } from "@/components/ui/sparkline"
import { Toggle } from "@/components/ui/toggle"
import { cn } from "@/lib/utils"

/**
 * 05 — Composants · Bot card
 *
 * Carte de bot de trading automatisé : statut, toggle marche/arrêt,
 * courbe d’equity et KPIs.
 */
type BotCardProps = React.ComponentProps<typeof Card> & {
  name: string
  /** Sous-titre : marchés et stratégie. Ex. `BTC · ETH · SOL — Suivi de tendance`. */
  strategy: string
  running?: boolean
  risk: "faible" | "modéré" | "élevé"
  equity: number[]
  /** P&L 30 j déjà formaté. Ex. `+12,4 %`. */
  pnl: string
  pnlTrend?: "up" | "down"
  /** Win rate déjà formaté. Ex. `68,2 %`. */
  winRate: string
  trades: string
}

function Stat({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="type-body-s truncate text-ink-tertiary">{label}</span>
      <span className={cn("type-data-l truncate", className)}>{value}</span>
    </div>
  )
}

function BotCard({
  className,
  name,
  strategy,
  running = true,
  risk,
  equity,
  pnl,
  pnlTrend = "up",
  winRate,
  trades,
  ...props
}: BotCardProps) {
  return (
    <Card className={cn("w-90", className)} {...props}>
      <div className="flex items-center gap-3">
        <span
          className="gradient-brand flex size-10 shrink-0 items-center justify-center rounded-md text-on-brand"
          aria-hidden
        >
          <Sparkle className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <CardTitle className="truncate">{name}</CardTitle>
          <span className="type-body-s truncate text-ink-tertiary">{strategy}</span>
        </div>
        <Toggle defaultChecked={running} aria-label={`Activer ${name}`} />
      </div>

      <div className="flex gap-1.5">
        <Badge tone={running ? "bull" : "neutral"}>{running ? "Actif" : "En pause"}</Badge>
        <Badge tone="warning">Risque {risk}</Badge>
      </div>

      <Sparkline
        points={equity}
        trend={pnlTrend}
        width={320}
        height={72}
        area
        className="w-full"
      />

      <div className="flex gap-2">
        <Stat
          label="P&L 30 j"
          value={pnl}
          className={pnlTrend === "up" ? "text-ink-bull" : "text-ink-bear"}
        />
        <Stat label="Win rate" value={winRate} className="text-ink" />
        <Stat label="Trades" value={trades} className="text-ink" />
      </div>
    </Card>
  )
}

export { BotCard }
