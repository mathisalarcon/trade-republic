import {
  Activity,
  Brain,
  ChartLine,
  CircleCheck,
  CircleDashed,
  Filter,
  MessageCircle,
  Newspaper,
  Scale,
  ShieldAlert,
  Target,
  TriangleAlert,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { formatRelativeTime } from "@/lib/formatters"
import { cn } from "@/lib/utils"
import type { ActivityKind, ActivityStatus, AgentActivityEvent } from "@/types/agent"

/**
 * Évènement du flux d’activité de l’agent.
 *
 * Chaque type a son icône, chaque statut sa couleur — mais le statut est
 * aussi écrit dans le détail, jamais porté par la seule couleur.
 */
const KIND_ICONS: Record<ActivityKind, LucideIcon> = {
  analysis: ChartLine,
  news: Newspaper,
  screener: Filter,
  sentiment: MessageCircle,
  opportunity: Target,
  risk: ShieldAlert,
  order: Scale,
  execution: CircleCheck,
  rebalance: Activity,
  memory: Brain,
}

const STATUS_CLASS: Record<ActivityStatus, string> = {
  success: "border-line-bull/40 bg-bull-subtle text-ink-bull",
  pending: "border-line/60 bg-warning-subtle text-ink-warning",
  failed: "border-line-bear/40 bg-bear-subtle text-ink-bear",
  info: "border-line-ai/40 bg-ai-subtle text-ink-ai",
}

type AgentActivityItemProps = Omit<React.ComponentProps<"li">, "children"> & {
  event: AgentActivityEvent
  asOf: string
  /** Dernier élément : la ligne de temps s’arrête ici. */
  last?: boolean
}

function AgentActivityItem({ className, event, asOf, last = false, ...props }: AgentActivityItemProps) {
  const Icon = KIND_ICONS[event.kind] ?? CircleDashed
  const StatusIcon = event.status === "failed" ? TriangleAlert : Icon

  return (
    <li
      data-slot="agent-activity-item"
      className={cn("relative flex gap-3 pb-4 last:pb-0", className)}
      {...props}
    >
      {/* Ligne de temps — purement décorative. */}
      {last ? null : (
        <span className="absolute left-[15px] top-8 bottom-0 w-px bg-line" aria-hidden />
      )}

      <span
        className={cn(
          "z-10 flex size-8 shrink-0 items-center justify-center rounded-full border",
          STATUS_CLASS[event.status]
        )}
        aria-hidden
      >
        <StatusIcon className="size-4" />
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-1">
        <div className="flex min-w-0 items-baseline justify-between gap-3">
          <span className="type-label-s min-w-0 flex-1 truncate text-ink">{event.label}</span>
          <time
            dateTime={event.at}
            className="type-body-s shrink-0 whitespace-nowrap text-ink-tertiary"
          >
            {formatRelativeTime(event.at, asOf)}
          </time>
        </div>
        <p className="type-body-s truncate text-ink-tertiary">
          {event.detail ? `${event.detail} · ` : ""}
          {event.source}
        </p>
      </div>
    </li>
  )
}

export { AgentActivityItem, KIND_ICONS }
