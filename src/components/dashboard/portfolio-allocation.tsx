import { Card } from "@/components/ui/card"
import { AllocationChart } from "@/components/charts/allocation-chart"
import { SectionHeader } from "@/components/shared/section-header"
import type { AllocationBreakdown } from "@/types/portfolio"

/**
 * Section G — Portfolio allocation.
 *
 * Quatre lectures d’une même répartition. Chacune inclut la trésorerie :
 * les parts somment toujours à la valeur totale du portefeuille.
 */
type PortfolioAllocationProps = {
  breakdowns: AllocationBreakdown[]
  totalValue: number
}

function PortfolioAllocation({ breakdowns, totalValue }: PortfolioAllocationProps) {
  return (
    <Card className="gap-5">
      <SectionHeader title="Allocation" description="Cash included — slices add up to the total value." />
      <AllocationChart breakdowns={breakdowns} total={totalValue} />
    </Card>
  )
}

export { PortfolioAllocation }
