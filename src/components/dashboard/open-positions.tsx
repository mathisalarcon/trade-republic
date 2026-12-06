import { Card } from "@/components/ui/card"
import { PositionTable } from "@/components/finance/position-table"
import { SectionHeader } from "@/components/shared/section-header"
import { formatCurrency } from "@/lib/formatters"
import type { Position } from "@/types/portfolio"

/**
 * Section D — Open positions.
 */
type OpenPositionsProps = {
  positions: Position[]
  investedCapital: number
}

function OpenPositions({ positions, investedCapital }: OpenPositionsProps) {
  const winners = positions.filter((position) => position.unrealizedPnl > 0).length

  return (
    <Card className="gap-4">
      <SectionHeader
        title="Open positions"
        description={`${positions.length} holdings · ${winners} in profit · ${formatCurrency(investedCapital)} invested`}
      />
      <PositionTable positions={positions} />
    </Card>
  )
}

export { OpenPositions }
