import { Card } from "@/components/ui/card"
import { ToolStatus } from "@/components/agent/tool-status"
import { SectionHeader } from "@/components/shared/section-header"
import { StatusIndicator } from "@/components/ui/status-indicator"
import { formatInteger } from "@/lib/formatters"
import type { AgentTool } from "@/types/agent"

/**
 * Section J — Tools & infrastructure.
 *
 * L’état global se déduit des outils eux-mêmes : il ne peut pas annoncer
 * « tout va bien » pendant qu’un outil est dégradé.
 */
type ToolsInfrastructureProps = {
  tools: AgentTool[]
  asOf: string
}

function ToolsInfrastructure({ tools, asOf }: ToolsInfrastructureProps) {
  const down = tools.filter((tool) => tool.availability === "down").length
  const degraded = tools.filter((tool) => tool.availability === "degraded").length
  const calls = tools.reduce((total, tool) => total + tool.callsCount, 0)

  const [tone, label] =
    down > 0
      ? (["bear", `${down} down`] as const)
      : degraded > 0
        ? (["warning", `${degraded} degraded`] as const)
        : (["bull", "All operational"] as const)

  return (
    <Card className="gap-5">
      <SectionHeader
        title="Tools & infrastructure"
        meta={<StatusIndicator tone={tone} size="s" label={label} />}
        description={`${tools.length} tools available to the agent · ${formatInteger(calls)} calls over the last 30 days`}
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {tools.map((tool) => (
          <ToolStatus key={tool.id} tool={tool} asOf={asOf} />
        ))}
      </div>
    </Card>
  )
}

export { ToolsInfrastructure }
