import { cn } from "@/lib/utils"
import { StatusIndicator } from "@/components/ui/status-indicator"
import type { MarketSession } from "@/types/market"

/**
 * État d’une place de marché.
 *
 * Purement présentationnel : la session est fournie par les données, elle
 * n’est pas recalculée ici à partir de l’horloge.
 */
const SESSION_META: Record<MarketSession, { label: string; tone: "bull" | "warning" | "neutral"; pulse: boolean }> = {
  open: { label: "Open", tone: "bull", pulse: true },
  closed: { label: "Closed", tone: "neutral", pulse: false },
  "pre-market": { label: "Pre-market", tone: "warning", pulse: false },
  "after-hours": { label: "After hours", tone: "warning", pulse: false },
}

type MarketStatusProps = Omit<React.ComponentProps<"span">, "children"> & {
  session: MarketSession
  /** Place concernée. Ex. `NYSE`. */
  exchange?: string
  /** Sans le nom de la place : pour la barre supérieure. */
  compact?: boolean
}

function MarketStatus({ className, session, exchange, compact = false, ...props }: MarketStatusProps) {
  const { label, tone, pulse } = SESSION_META[session]

  return (
    <span
      data-slot="market-status"
      className={cn("inline-flex items-center gap-2", className)}
      {...props}
    >
      <StatusIndicator tone={tone} size="s" pulse={pulse} />
      <span className="type-label-s whitespace-nowrap text-ink-secondary">
        {exchange && !compact ? `${exchange} · ${label}` : label}
      </span>
    </span>
  )
}

export { MarketStatus, SESSION_META }
