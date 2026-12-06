import { Badge } from "@/components/ui/badge"
import { StatusIndicator } from "@/components/ui/status-indicator"
import { cn } from "@/lib/utils"
import type { AgentState } from "@/types/agent"

/**
 * Statut de l’agent IA.
 *
 * Six états, chacun avec son ton sémantique. `analyzing` et `running` sont
 * les seuls à pulser : le halo signale un travail réellement en cours.
 */
type StateMeta = {
  label: string
  tone: "bull" | "ai" | "warning" | "bear" | "neutral"
  pulse: boolean
}

const STATE_META: Record<AgentState, StateMeta> = {
  running: { label: "Running", tone: "bull", pulse: true },
  analyzing: { label: "Analyzing", tone: "ai", pulse: true },
  idle: { label: "Idle", tone: "neutral", pulse: false },
  paused: { label: "Paused", tone: "warning", pulse: false },
  error: { label: "Error", tone: "bear", pulse: false },
  offline: { label: "Offline", tone: "neutral", pulse: false },
}

type AgentStatusProps = Omit<React.ComponentProps<"span">, "children"> & {
  state: AgentState
  /** Rendu en badge plutôt qu’en pastille + libellé. */
  variant?: "indicator" | "badge"
  /** Détail affiché après le statut. Ex. le modèle utilisé. */
  detail?: string
}

function AgentStatus({ className, state, variant = "indicator", detail, ...props }: AgentStatusProps) {
  const { label, tone, pulse } = STATE_META[state]

  if (variant === "badge") {
    return (
      <Badge tone={tone} className={className} {...props}>
        {label}
      </Badge>
    )
  }

  return (
    <span
      data-slot="agent-status"
      className={cn("inline-flex items-center gap-2", className)}
      {...props}
    >
      <StatusIndicator tone={tone} size="s" pulse={pulse} />
      <span className="type-label-s whitespace-nowrap text-ink">{label}</span>
      {detail ? <span className="type-body-s whitespace-nowrap text-ink-tertiary">{detail}</span> : null}
    </span>
  )
}

export { AgentStatus, STATE_META }
