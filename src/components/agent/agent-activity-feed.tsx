import { Inbox } from "lucide-react"
import { EmptyState } from "@/components/ui/empty-state"
import { ScrollArea } from "@/components/ui/scroll-area"
import { AgentActivityItem } from "@/components/agent/agent-activity-item"
import { cn } from "@/lib/utils"
import type { AgentActivityEvent } from "@/types/agent"

/**
 * Flux chronologique de l’activité de l’agent.
 *
 * Défile dans sa propre zone : la page garde sa hauteur quel que soit le
 * nombre d’évènements.
 */
type AgentActivityFeedProps = Omit<React.ComponentProps<"div">, "children"> & {
  events: AgentActivityEvent[]
  asOf: string
  /** Hauteur de la zone défilante. */
  viewportClassName?: string
}

function AgentActivityFeed({
  className,
  events,
  asOf,
  viewportClassName = "max-h-[420px]",
  ...props
}: AgentActivityFeedProps) {
  if (events.length === 0) {
    return <EmptyState icon={Inbox} title="No activity yet" description="The agent has not run yet." />
  }

  return (
    <div data-slot="agent-activity-feed" className={cn("min-w-0", className)} {...props}>
      <ScrollArea className={viewportClassName} viewportClassName="pr-3">
        <ol className="flex flex-col">
          {events.map((event, index) => (
            <AgentActivityItem
              key={event.id}
              event={event}
              asOf={asOf}
              last={index === events.length - 1}
            />
          ))}
        </ol>
      </ScrollArea>
    </div>
  )
}

export { AgentActivityFeed }
