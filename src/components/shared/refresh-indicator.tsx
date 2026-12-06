import { RefreshCw } from "lucide-react"
import { formatRelativeTime } from "@/lib/formatters"
import { cn } from "@/lib/utils"

/**
 * Fraîcheur d’un bloc de données.
 *
 * Statique tant qu’aucune API n’alimente la page : l’icône ne tourne que
 * lorsqu’un rafraîchissement est réellement en cours (`refreshing`).
 */
type RefreshIndicatorProps = Omit<React.ComponentProps<"span">, "children"> & {
  /** Horodatage de la dernière mise à jour (ISO). */
  updatedAt: string
  /** Instant de référence pour la durée relative. */
  asOf: string
  refreshing?: boolean
}

function RefreshIndicator({ className, updatedAt, asOf, refreshing = false, ...props }: RefreshIndicatorProps) {
  return (
    <span
      data-slot="refresh-indicator"
      className={cn("type-body-s inline-flex items-center gap-1.5 text-ink-tertiary", className)}
      {...props}
    >
      <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} aria-hidden />
      Updated {formatRelativeTime(updatedAt, asOf)}
    </span>
  )
}

export { RefreshIndicator }
