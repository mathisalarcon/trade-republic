import { Card } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { RiskIndicator } from "@/components/finance/risk-indicator"
import { SectionHeader } from "@/components/shared/section-header"
import { formatPercent } from "@/lib/formatters"
import { cn } from "@/lib/utils"
import type { RiskOverview as RiskOverviewData } from "@/types/portfolio"

/**
 * Section I — Risk overview.
 *
 * Tous les chiffres sont dérivés des positions réelles du portefeuille
 * (`lib/finance.ts`) : ils ne peuvent pas contredire les autres sections.
 */
type RiskOverviewProps = {
  risk: RiskOverviewData
  /** P&L du jour, pour situer la consommation du seuil de perte. */
  dailyChange: number
}

function Row({
  label,
  value,
  tone = "default",
  hint,
}: {
  label: string
  value: string
  tone?: "default" | "bull" | "bear" | "warning"
  hint?: string
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <span className="type-body-s min-w-0 truncate text-ink-secondary">{label}</span>
      <span className="flex shrink-0 items-baseline gap-2">
        {hint ? <span className="type-body-s text-ink-tertiary">{hint}</span> : null}
        <span
          className={cn(
            "type-data-m",
            tone === "bull" && "text-ink-bull",
            tone === "bear" && "text-ink-bear",
            tone === "warning" && "text-ink-warning",
            tone === "default" && "text-ink"
          )}
        >
          {value}
        </span>
      </span>
    </div>
  )
}

function RiskOverview({ risk, dailyChange }: RiskOverviewProps) {
  const limitUsed = risk.dailyLossLimit.used
  const limitTone = limitUsed > 0.75 ? "bear" : limitUsed > 0.4 ? "warning" : "bull"

  return (
    <Card className="gap-4 self-start">
      <SectionHeader
        title="Risk"
        meta={<RiskIndicator level={risk.level} />}
        description="Derived from current holdings."
      />

      {/* Répartition investi / trésorerie — les deux parts somment à 100 %. */}
      <div className="flex flex-col gap-2">
        <div
          className="flex h-2.5 w-full overflow-hidden rounded-full bg-subtle"
          role="img"
          aria-label={`Invested ${formatPercent(risk.exposure, { digits: 1 })}, cash ${formatPercent(
            risk.cashRatio,
            { digits: 1 }
          )}`}
        >
          <span className="h-full bg-brand" style={{ width: `${risk.exposure * 100}%` }} />
          <span className="h-full bg-muted" style={{ width: `${risk.cashRatio * 100}%` }} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="type-body-s flex items-center gap-1.5 text-ink-tertiary">
            <span className="size-2 rounded-xs bg-brand" aria-hidden />
            Invested
          </span>
          <span className="type-body-s flex items-center gap-1.5 text-ink-tertiary">
            Cash
            <span className="size-2 rounded-xs bg-muted" aria-hidden />
          </span>
        </div>
      </div>

      <div className="flex flex-col divide-y divide-line">
        <Row label="Portfolio exposure" value={formatPercent(risk.exposure, { digits: 1 })} />
        <Row label="Cash ratio" value={formatPercent(risk.cashRatio, { digits: 1 })} />
        <Row
          label="Largest position"
          value={formatPercent(risk.largestPosition.weight, { digits: 1 })}
          hint={risk.largestPosition.symbol}
        />
        <Row
          label="Top 3 concentration"
          value={formatPercent(risk.concentration, { digits: 1 })}
          tone={risk.concentration > 0.45 ? "warning" : "default"}
        />
        <Row
          label="Max drawdown"
          value={formatPercent(risk.maxDrawdown, { digits: 2 })}
          tone="bear"
          hint="since inception"
        />
      </div>

      <Separator />

      <Progress
        value={limitUsed * 100}
        tone={limitTone}
        label="Daily loss limit"
        valueLabel={`${formatPercent(limitUsed, { digits: 0 })} used`}
      />
      <p className="type-body-s -mt-1 text-ink-tertiary">
        Limit set at {formatPercent(risk.dailyLossLimit.limit, { digits: 2 })} of total value. Today:{" "}
        <span className={dailyChange >= 0 ? "text-ink-bull" : "text-ink-bear"}>
          {formatPercent(dailyChange, { signed: true })}
        </span>
        .
      </p>
    </Card>
  )
}

export { RiskOverview }
