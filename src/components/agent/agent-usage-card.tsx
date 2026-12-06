import { Separator } from "@/components/ui/separator"
import { formatCompact, formatCurrency, formatDuration, formatInteger } from "@/lib/formatters"
import { cn } from "@/lib/utils"
import type { AgentRuntime } from "@/types/agent"

/**
 * Consommation de l’agent — décisions, outils, jetons et coût.
 *
 * Grille dense, sans carte propre : le bloc vit dans la carte de l’agent.
 */
type UsageStat = { label: string; value: string; hint?: string }

type AgentUsageCardProps = Omit<React.ComponentProps<"div">, "children"> & {
  runtime: AgentRuntime
}

function AgentUsageCard({ className, runtime, ...props }: AgentUsageCardProps) {
  const stats: UsageStat[] = [
    { label: "Decisions", value: formatInteger(runtime.decisionsCount), hint: "last 30 days" },
    { label: "Tool calls", value: formatInteger(runtime.toolCallsCount), hint: "last 30 days" },
    {
      label: "Tokens",
      value: formatCompact(runtime.tokensIn + runtime.tokensOut),
      hint: `${formatCompact(runtime.tokensIn)} in · ${formatCompact(runtime.tokensOut)} out`,
    },
    { label: "Model cost", value: formatCurrency(runtime.cost), hint: "last 30 days" },
    { label: "Uptime", value: formatDuration(runtime.uptimeMs), hint: "since last restart" },
  ]

  return (
    <div
      data-slot="agent-usage"
      className={cn(
        "grid grid-cols-2 gap-x-4 gap-y-4 md:grid-cols-3 lg:grid-cols-5",
        className
      )}
      {...props}
    >
      {stats.map((stat, index) => (
        <div key={stat.label} className="flex min-w-0 items-start gap-4">
          {index > 0 ? <Separator orientation="vertical" className="hidden h-8 lg:block" /> : null}
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="type-overline truncate text-ink-tertiary">{stat.label}</span>
            <span className="type-data-m truncate text-ink">{stat.value}</span>
            {stat.hint ? (
              <span className="type-body-s truncate text-ink-tertiary">{stat.hint}</span>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  )
}

export { AgentUsageCard }
