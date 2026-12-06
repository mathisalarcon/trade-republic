import { StatusIndicator } from "@/components/ui/status-indicator"
import { cn } from "@/lib/utils"

/**
 * État d’une liaison (flux de cotation, broker, agent).
 */
type Connection = "live" | "delayed" | "disconnected"

const META: Record<Connection, { label: string; tone: "bull" | "warning" | "bear"; pulse: boolean }> = {
  live: { label: "Live", tone: "bull", pulse: true },
  delayed: { label: "Delayed", tone: "warning", pulse: false },
  disconnected: { label: "Disconnected", tone: "bear", pulse: false },
}

type ConnectionStatusProps = Omit<React.ComponentProps<"span">, "children"> & {
  state: Connection
  /** Nom de la liaison. Ex. `Market data`. */
  label?: string
}

function ConnectionStatus({ className, state, label, ...props }: ConnectionStatusProps) {
  const { label: stateLabel, tone, pulse } = META[state]

  return (
    <span
      data-slot="connection-status"
      className={cn("inline-flex items-center gap-2", className)}
      {...props}
    >
      <StatusIndicator tone={tone} size="s" pulse={pulse} />
      <span className="type-body-s whitespace-nowrap text-ink-tertiary">
        {label ? `${label} · ${stateLabel}` : stateLabel}
      </span>
    </span>
  )
}

export { ConnectionStatus }
export type { Connection }
