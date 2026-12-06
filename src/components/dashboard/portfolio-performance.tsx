import { Card } from "@/components/ui/card"
import { PortfolioChart } from "@/components/charts/portfolio-chart"
import { SectionHeader } from "@/components/shared/section-header"
import { formatCurrency } from "@/lib/formatters"
import type { PerformanceSeries } from "@/types/portfolio"

/**
 * Section B — Portfolio performance.
 *
 * La carte reste un composant serveur : seul le graphique, qui a besoin du
 * survol et du sélecteur de période, bascule côté client.
 */
type PortfolioPerformanceProps = {
  performance: PerformanceSeries
}

function PortfolioPerformance({ performance }: PortfolioPerformanceProps) {
  const deposits = performance.cashFlows.filter((flow) => flow.type === "deposit")
  const total = deposits.reduce((sum, flow) => sum + flow.amount, 0)

  return (
    <Card className="gap-5">
      <SectionHeader
        title="Portfolio performance"
        description={`Net of ${deposits.length} deposits totalling ${formatCurrency(total, { rounded: true })}, marked on the chart.`}
      />
      <PortfolioChart
        series={performance.portfolio}
        intraday={performance.intraday}
        benchmark={performance.benchmark}
        cashFlows={performance.cashFlows}
      />
    </Card>
  )
}

export { PortfolioPerformance }
