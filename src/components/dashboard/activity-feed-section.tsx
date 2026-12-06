import { Card } from "@/components/ui/card"
import { AgentActivityFeed } from "@/components/agent/agent-activity-feed"
import { SectionHeader } from "@/components/shared/section-header"
import type { AgentActivityEvent } from "@/types/agent"

/**
 * Section H — Agent activity feed.
 */
type ActivityFeedSectionProps = {
  events: AgentActivityEvent[]
  asOf: string
}

function ActivityFeedSection({ events, asOf }: ActivityFeedSectionProps) {
  return (
    <Card className="gap-4">
      <SectionHeader title="Agent activity" description="Most recent first." />
      <AgentActivityFeed events={events} asOf={asOf} viewportClassName="max-h-[460px]" />
    </Card>
  )
}

export { ActivityFeedSection }
