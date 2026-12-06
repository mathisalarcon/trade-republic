import { Activity, Banknote, Layers, Percent, TrendingUp, Wallet } from "lucide-react"
import { Carousel, CarouselControls, CarouselItem, CarouselTrack } from "@/components/ui/carousel"
import { Progress } from "@/components/ui/progress"
import { MetricCard } from "@/components/finance/metric-card"
import { ConnectionStatus } from "@/components/shared/connection-status"
import { RefreshIndicator } from "@/components/shared/refresh-indicator"
import { SectionHeader } from "@/components/shared/section-header"
import { buildOverviewTrends } from "@/lib/finance"
import { formatDate, formatPercent } from "@/lib/formatters"
import type { PerformanceSeries, PortfolioSummary, RiskOverview } from "@/types/portfolio"

/**
 * Section A — Portfolio overview.
 *
 * Six cartes distinctes plutôt qu’une grille : chaque indicateur porte sa
 * propre surface et son propre visuel — une courbe quand il a une histoire,
 * une jauge de répartition quand il n’est qu’une part du tout.
 *
 * Le rail ne devient un carrousel que s’il déborde : au-delà d’environ
 * 1 500 px les six cartes tiennent côte à côte, en dessous elles défilent par
 * pages. Les courbes sont dérivées de la même série que le graphique de
 * performance, donc des mêmes chiffres que les cartes.
 */
type PortfolioOverviewProps = {
  summary: PortfolioSummary
  risk: RiskOverview
  performance: PerformanceSeries
  accountOpenedAt: string
  asOf: string
}

function PortfolioOverview({
  summary,
  risk,
  performance,
  accountOpenedAt,
  asOf,
}: PortfolioOverviewProps) {
  const trends = buildOverviewTrends(performance, summary)

  return (
    <Carousel>
      <SectionHeader
        title="Portfolio overview"
        meta={<ConnectionStatus state="delayed" label="Market data" />}
        actions={
          <>
            <RefreshIndicator updatedAt={asOf} asOf={asOf} />
            <CarouselControls />
          </>
        }
      />

      <CarouselTrack label="Portfolio metrics">
        <CarouselItem>
          <MetricCard
            variant="card"
            className="h-full"
            icon={Wallet}
            label="Total value"
            value={summary.totalValue}
            changePercent={summary.dailyPnl.relative}
            changeAbsolute={summary.dailyPnl.absolute}
            sparkline={trends.totalValue}
          />
        </CarouselItem>

        <CarouselItem>
          <MetricCard
            variant="card"
            className="h-full"
            icon={Banknote}
            label="Available cash"
            value={summary.availableCash}
            hint={`${formatPercent(risk.cashRatio, { digits: 1 })} of portfolio`}
            chart={
              <Progress
                value={risk.cashRatio * 100}
                tone="neutral"
                aria-label="Share of portfolio held in cash"
              />
            }
          />
        </CarouselItem>

        <CarouselItem>
          <MetricCard
            variant="card"
            className="h-full"
            icon={Layers}
            label="Invested capital"
            value={summary.investedCapital}
            hint={`${formatPercent(risk.exposure, { digits: 1 })} exposure`}
            chart={
              <Progress
                value={risk.exposure * 100}
                tone="brand"
                aria-label="Share of portfolio exposed to the market"
              />
            }
          />
        </CarouselItem>

        <CarouselItem>
          <MetricCard
            variant="card"
            className="h-full"
            icon={Activity}
            label="Daily P&L"
            value={summary.dailyPnl.absolute}
            changePercent={summary.dailyPnl.relative}
            colorValue
            sparkline={trends.dailyPnl}
          />
        </CarouselItem>

        <CarouselItem>
          <MetricCard
            variant="card"
            className="h-full"
            icon={TrendingUp}
            label="Total P&L"
            value={summary.totalPnl.absolute}
            changePercent={summary.totalPnl.relative}
            colorValue
            sparkline={trends.totalPnl}
          />
        </CarouselItem>

        <CarouselItem>
          <MetricCard
            variant="card"
            className="h-full"
            icon={Percent}
            label="Portfolio return"
            value={summary.portfolioReturn}
            format="percent"
            colorValue
            hint={`since ${formatDate(accountOpenedAt)}`}
            sparkline={trends.portfolioReturn}
          />
        </CarouselItem>
      </CarouselTrack>
    </Carousel>
  )
}

export { PortfolioOverview }
