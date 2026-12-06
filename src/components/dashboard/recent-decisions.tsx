import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { AgentDecisionCard } from "@/components/agent/agent-decision-card"
import { SectionHeader } from "@/components/shared/section-header"
import type { AgentDecision } from "@/types/agent"
import type { Position } from "@/types/portfolio"

/**
 * Section E — Recent AI decisions.
 *
 * Les niveaux de confiance sont ceux que l’agent déclare : ce ne sont pas
 * des probabilités validées statistiquement, et le composant le rappelle.
 */
type RecentDecisionsProps = {
  decisions: AgentDecision[]
  positions: Position[]
  asOf: string
}

function RecentDecisions({ decisions, positions, asOf }: RecentDecisionsProps) {
  const colorBySymbol = new Map(positions.map((position) => [position.symbol, position.accentColor]))

  return (
    <Card className="gap-2">
      <SectionHeader
        title="Recent AI decisions"
        description="Confidence is self-reported by the agent, not a validated probability."
        actions={
          <Link href="/decisions" className={buttonVariants({ variant: "secondary", size: "s" })}>
            View all
          </Link>
        }
      />
      <div className="flex flex-col divide-y divide-line">
        {decisions.map((decision) => (
          <AgentDecisionCard
            key={decision.id}
            decision={decision}
            asOf={asOf}
            accentColor={colorBySymbol.get(decision.symbol)}
          />
        ))}
      </div>
    </Card>
  )
}

export { RecentDecisions }
