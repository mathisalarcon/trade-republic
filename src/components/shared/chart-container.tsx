import { Card } from "@/components/ui/card"
import { SectionHeader } from "@/components/shared/section-header"
import { cn } from "@/lib/utils"

/**
 * Cadre commun des graphiques — en-tête, légende et zone de tracé.
 *
 * Centralise les marges et l’ordre des blocs pour que tous les graphiques
 * de l’application s’alignent entre eux.
 */
type ChartContainerProps = Omit<React.ComponentProps<typeof Card>, "title"> & {
  title: string
  description?: string
  meta?: React.ReactNode
  actions?: React.ReactNode
  /** Bloc chiffré entre l’en-tête et le tracé (valeur courante, variation). */
  summary?: React.ReactNode
  legend?: React.ReactNode
  children: React.ReactNode
}

function ChartContainer({
  className,
  title,
  description,
  meta,
  actions,
  summary,
  legend,
  children,
  ...props
}: ChartContainerProps) {
  return (
    <Card data-slot="chart-container" className={cn("gap-5", className)} {...props}>
      <SectionHeader title={title} description={description} meta={meta} actions={actions} />
      {summary}
      <div className="min-w-0">{children}</div>
      {legend}
    </Card>
  )
}

export { ChartContainer }
