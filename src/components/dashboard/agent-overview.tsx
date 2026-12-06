import { Sparkle } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { AgentControlPanel } from "@/components/agent/agent-control-panel"
import { AgentStatus } from "@/components/agent/agent-status"
import { AgentUsageCard } from "@/components/agent/agent-usage-card"
import { SectionHeader } from "@/components/shared/section-header"
import { formatDateTime, formatRelativeTime } from "@/lib/formatters"
import type { AgentRuntime } from "@/types/agent"

/**
 * Section C — AI agent overview.
 *
 * État, tâche en cours, échéances, consommation et contrôles. Les contrôles
 * sont annoncés comme des commandes de démonstration : rien n’est exécuté.
 */
type AgentOverviewProps = {
  runtime: AgentRuntime
  asOf: string
}

function Field({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="type-overline truncate text-ink-tertiary">{label}</span>
      <span className="type-data-m truncate text-ink">{value}</span>
      {hint ? <span className="type-body-s truncate text-ink-tertiary">{hint}</span> : null}
    </div>
  )
}

function AgentOverview({ runtime, asOf }: AgentOverviewProps) {
  return (
    <Card accent="ai" className="gap-5">
      <SectionHeader
        title="AI agent"
        meta={<AgentStatus state={runtime.state} variant="badge" />}
        description={`Model ${runtime.model}`}
        actions={<AgentControlPanel state={runtime.state} className="md:items-end" />}
      />

      {/* Tâche en cours — la seule information « vivante » de la carte. */}
      <div className="flex items-start gap-3 rounded-md border border-line-ai bg-ai-subtle px-4 py-3">
        <Sparkle className="mt-0.5 size-4 shrink-0 text-icon-ai" aria-hidden />
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="type-overline text-ink-ai">Current task</span>
          <p className="type-body-m text-ink">
            {runtime.currentTask ?? "Idle — waiting for the next scheduled run."}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-3">
        <Field
          label="Last analysis"
          value={formatRelativeTime(runtime.lastAnalysisAt, asOf)}
          hint={formatDateTime(runtime.lastAnalysisAt)}
        />
        <Field
          label="Next run"
          value={formatRelativeTime(runtime.nextRunAt, asOf)}
          hint={formatDateTime(runtime.nextRunAt)}
        />
        <Field
          label="Started"
          value={formatRelativeTime(runtime.startedAt, asOf)}
          hint={formatDateTime(runtime.startedAt)}
        />
      </div>

      <Separator />

      <AgentUsageCard runtime={runtime} />
    </Card>
  )
}

export { AgentOverview }
