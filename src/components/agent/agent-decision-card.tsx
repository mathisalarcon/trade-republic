import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { AssetIcon } from "@/components/finance/asset-icon"
import { RiskIndicator } from "@/components/finance/risk-indicator"
import { ConfidenceIndicator } from "@/components/agent/confidence-indicator"
import { formatRelativeTime } from "@/lib/formatters"
import { cn } from "@/lib/utils"
import type { AgentDecision, DecisionAction, DecisionExecution } from "@/types/agent"

/**
 * Décision de l’agent.
 *
 * Deux rendus : `card` isolée, ou `plain` pour une liste de décisions dans
 * une seule surface — ce que fait le dashboard, pour éviter d’empiler les
 * cartes.
 */
const ACTION_META: Record<DecisionAction, { tone: "bull" | "bear" | "neutral" | "ai" }> = {
  BUY: { tone: "bull" },
  SELL: { tone: "bear" },
  HOLD: { tone: "neutral" },
  WATCH: { tone: "ai" },
}

const EXECUTION_META: Record<DecisionExecution, { label: string; className: string }> = {
  executed: { label: "Executed", className: "text-ink-bull" },
  pending: { label: "Pending", className: "text-ink-warning" },
  skipped: { label: "No order", className: "text-ink-tertiary" },
  rejected: { label: "Rejected", className: "text-ink-bear" },
}

type AgentDecisionCardProps = Omit<React.ComponentProps<"div">, "children"> & {
  decision: AgentDecision
  /** Instant de référence pour l’horodatage relatif. */
  asOf: string
  /** Couleur de la pastille de l’actif, si connue du portefeuille. */
  accentColor?: string
  variant?: "card" | "plain"
}

function AgentDecisionCard({
  className,
  decision,
  asOf,
  accentColor,
  variant = "plain",
  ...props
}: AgentDecisionCardProps) {
  const execution = EXECUTION_META[decision.execution]

  const body = (
    <>
      <div className="flex min-w-0 items-start gap-3">
        <AssetIcon symbol={decision.symbol} color={accentColor} size="s" className="mt-0.5" />

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="type-label-m text-ink">{decision.symbol}</span>
            <Badge tone={ACTION_META[decision.action].tone}>{decision.action}</Badge>
            <span className="type-body-s truncate text-ink-tertiary">{decision.assetName}</span>
          </div>
          <p className="type-body-s text-ink-secondary">{decision.rationale}</p>
        </div>

        <time
          dateTime={decision.createdAt}
          className="type-body-s shrink-0 whitespace-nowrap text-ink-tertiary"
        >
          {formatRelativeTime(decision.createdAt, asOf)}
        </time>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pl-10">
        <ConfidenceIndicator value={decision.confidence} label="Confidence" className="w-36" size="s" />
        <RiskIndicator level={decision.risk} />
        <span className={cn("type-label-s", execution.className)}>{execution.label}</span>
        <span className="type-body-s text-ink-tertiary">
          {decision.sourcesCount} {decision.sourcesCount === 1 ? "source" : "sources"}
        </span>
      </div>
    </>
  )

  if (variant === "card") {
    return (
      <Card className={cn("gap-3", className)} {...props}>
        {body}
      </Card>
    )
  }

  return (
    <div data-slot="agent-decision" className={cn("flex flex-col gap-3 py-4", className)} {...props}>
      {body}
    </div>
  )
}

export { AgentDecisionCard, ACTION_META, EXECUTION_META }
