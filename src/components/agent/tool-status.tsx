import { Database, Globe, Hash, MessageCircle, Newspaper, Brain, Filter, ChartCandlestick } from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { StatusIndicator } from "@/components/ui/status-indicator"
import { formatInteger, formatLatency, formatRelativeTime } from "@/lib/formatters"
import { cn } from "@/lib/utils"
import type { AgentTool, ToolAvailability } from "@/types/agent"

/**
 * État opérationnel d’un outil mis à disposition de l’agent.
 */
const AVAILABILITY_META: Record<
  ToolAvailability,
  { label: string; tone: "bull" | "warning" | "bear" | "neutral" }
> = {
  operational: { label: "Operational", tone: "bull" },
  degraded: { label: "Degraded", tone: "warning" },
  down: { label: "Down", tone: "bear" },
  idle: { label: "Idle", tone: "neutral" },
}

/** Une icône par outil — la liste est fermée, définie côté produit. */
const TOOL_ICONS: Record<string, LucideIcon> = {
  news: Newspaper,
  "market-data": ChartCandlestick,
  screener: Filter,
  browser: Globe,
  x: Hash,
  reddit: MessageCircle,
  memory: Brain,
  broker: Database,
}

type ToolStatusProps = Omit<React.ComponentProps<"div">, "children"> & {
  tool: AgentTool
  /** Instant de référence pour « last used ». */
  asOf: string
}

function ToolStatus({ className, tool, asOf, ...props }: ToolStatusProps) {
  const { label, tone } = AVAILABILITY_META[tool.availability]
  const Icon = TOOL_ICONS[tool.id] ?? Database

  return (
    <div
      data-slot="tool-status"
      className={cn(
        "flex min-w-0 items-start gap-3 rounded-md border border-line bg-sunken p-3",
        className
      )}
      {...props}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-subtle text-ink-secondary">
        <Icon className="size-4" aria-hidden />
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <span className="type-label-m truncate text-ink">{tool.name}</span>
          <StatusIndicator tone={tone} size="s" label={label} className="shrink-0" />
        </div>

        <p className="type-body-s truncate text-ink-tertiary">{tool.description}</p>

        <dl className="type-data-s flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-tertiary">
          <div className="flex gap-1">
            <dt className="sr-only">Calls</dt>
            <dd className="text-ink-secondary">{formatInteger(tool.callsCount)}</dd>
            <span aria-hidden>calls</span>
          </div>
          <span aria-hidden>·</span>
          <div className="flex gap-1">
            <dt className="sr-only">Average latency</dt>
            <dd className="text-ink-secondary">{formatLatency(tool.latencyMs)}</dd>
          </div>
          <span aria-hidden>·</span>
          <div className="flex gap-1">
            <dt className="sr-only">Errors</dt>
            <dd className={tool.errorsCount > 0 ? "text-ink-bear" : "text-ink-secondary"}>
              {tool.errorsCount}
            </dd>
            <span aria-hidden>err</span>
          </div>
          <span aria-hidden>·</span>
          <div className="flex gap-1">
            <dt className="sr-only">Last used</dt>
            <dd>{formatRelativeTime(tool.lastUsedAt, asOf)}</dd>
          </div>
        </dl>
      </div>
    </div>
  )
}

export { ToolStatus, AVAILABILITY_META }
