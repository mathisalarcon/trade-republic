import { Card } from "@/components/ui/card"
import { MarketTicker } from "@/components/finance/market-ticker"
import { RefreshIndicator } from "@/components/shared/refresh-indicator"
import { SectionHeader } from "@/components/shared/section-header"
import type { MarketOverview as MarketOverviewData } from "@/types/market"

/**
 * Section F — Market overview.
 *
 * Une grille d’indices sur une seule surface : les séparateurs suffisent à
 * les distinguer, inutile d’empiler six cartes.
 */
type MarketOverviewProps = {
  markets: MarketOverviewData
  asOf: string
}

function MarketOverview({ markets, asOf }: MarketOverviewProps) {
  return (
    <Card className="gap-5">
      <SectionHeader
        title="Markets"
        description="Major indices tracked by the agent."
        actions={<RefreshIndicator updatedAt={markets.asOf} asOf={asOf} />}
      />

      <div className="grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-2 xl:grid-cols-3">
        {markets.indices.map((index) => (
          <MarketTicker key={index.id} index={index} />
        ))}
      </div>
    </Card>
  )
}

export { MarketOverview }
