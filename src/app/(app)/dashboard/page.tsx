import type { Metadata } from "next"
import { Badge } from "@/components/ui/badge"
import { PageHeader } from "@/components/shared/page-header"
import { ActivityFeedSection } from "@/components/dashboard/activity-feed-section"
import { AgentOverview } from "@/components/dashboard/agent-overview"
import { MarketOverview } from "@/components/dashboard/market-overview"
import { OpenPositions } from "@/components/dashboard/open-positions"
import { PortfolioAllocation } from "@/components/dashboard/portfolio-allocation"
import { PortfolioOverview } from "@/components/dashboard/portfolio-overview"
import { PortfolioPerformance } from "@/components/dashboard/portfolio-performance"
import { RecentDecisions } from "@/components/dashboard/recent-decisions"
import { RiskOverview } from "@/components/dashboard/risk-overview"
import { ToolsInfrastructure } from "@/components/dashboard/tools-infrastructure"
import { formatDateTime } from "@/lib/formatters"
import {
  DEMO_ACTIVITY,
  DEMO_AGENT,
  DEMO_ALLOCATIONS,
  DEMO_AS_OF,
  DEMO_CASH_FLOWS,
  DEMO_DATA_NOTICE,
  DEMO_DECISIONS,
  DEMO_MARKETS,
  DEMO_PERFORMANCE,
  DEMO_PORTFOLIO,
  DEMO_POSITIONS,
  DEMO_RISK,
  DEMO_TOOLS,
} from "@/lib/mocks"

export const metadata: Metadata = {
  title: "Dashboard — Aurion AI",
  description: "Supervision du portefeuille et de l’agent de trading autonome.",
}

/**
 * Dashboard — centre de contrôle de l’agent.
 *
 * La page n’est qu’un assemblage : chaque section est un composant autonome
 * qui reçoit ses données en propriétés. Aucun calcul ici, aucune donnée en
 * dur — tout vient de `lib/mocks`, qui sera remplacé par des appels réels
 * sans toucher aux composants.
 *
 * Composant serveur : seuls le graphique, le tableau triable et le panneau de
 * contrôle de l’agent s’exécutent côté client.
 */
export default function DashboardPage() {
  const accountOpenedAt = DEMO_CASH_FLOWS[0].t

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Dashboard"
        description={`Portfolio and agent supervision · snapshot of ${formatDateTime(DEMO_AS_OF)} UTC`}
        eyebrow={<Badge tone="warning">{DEMO_DATA_NOTICE}</Badge>}
      />

      {/* A — Portfolio overview */}
      <PortfolioOverview
        summary={DEMO_PORTFOLIO}
        risk={DEMO_RISK}
        performance={DEMO_PERFORMANCE}
        accountOpenedAt={accountOpenedAt}
        asOf={DEMO_AS_OF}
      />

      {/* B — Performance · G — Allocation */}
      <div className="grid grid-cols-1 gap-5 min-[1200px]:grid-cols-3">
        <div className="min-w-0 min-[1200px]:col-span-2">
          <PortfolioPerformance performance={DEMO_PERFORMANCE} />
        </div>
        <PortfolioAllocation breakdowns={DEMO_ALLOCATIONS} totalValue={DEMO_PORTFOLIO.totalValue} />
      </div>

      {/* C — AI agent */}
      <AgentOverview runtime={DEMO_AGENT} asOf={DEMO_AS_OF} />

      {/* D — Open positions · I — Risk */}
      <div className="grid grid-cols-1 gap-5 min-[1200px]:grid-cols-3">
        <div className="min-w-0 min-[1200px]:col-span-2">
          <OpenPositions positions={DEMO_POSITIONS} investedCapital={DEMO_PORTFOLIO.investedCapital} />
        </div>
        <RiskOverview risk={DEMO_RISK} dailyChange={DEMO_PORTFOLIO.dailyPnl.relative} />
      </div>

      {/* E — Recent decisions · H — Activity feed */}
      <div className="grid grid-cols-1 gap-5 min-[1200px]:grid-cols-3">
        <div className="min-w-0 min-[1200px]:col-span-2">
          <RecentDecisions decisions={DEMO_DECISIONS} positions={DEMO_POSITIONS} asOf={DEMO_AS_OF} />
        </div>
        <ActivityFeedSection events={DEMO_ACTIVITY} asOf={DEMO_AS_OF} />
      </div>

      {/* F — Markets */}
      <MarketOverview markets={DEMO_MARKETS} asOf={DEMO_AS_OF} />

      {/* J — Tools & infrastructure */}
      <ToolsInfrastructure tools={DEMO_TOOLS} asOf={DEMO_AS_OF} />
    </div>
  )
}
