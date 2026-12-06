import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * Empty state — absence de données. Volontairement sobre : pas d’illustration,
 * pas de texte marketing, une action facultative.
 */
type EmptyStateProps = React.ComponentProps<"div"> & {
  icon?: LucideIcon
  title: string
  description?: string
  action?: React.ReactNode
}

function EmptyState({ className, icon: Icon, title, description, action, ...props }: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-line px-6 py-10 text-center",
        className
      )}
      {...props}
    >
      {Icon ? (
        <span className="flex size-9 items-center justify-center rounded-full bg-subtle text-ink-tertiary">
          <Icon className="size-4.5" aria-hidden />
        </span>
      ) : null}
      <div className="flex flex-col gap-1">
        <p className="type-label-m text-ink">{title}</p>
        {description ? <p className="type-body-s text-ink-tertiary">{description}</p> : null}
      </div>
      {action}
    </div>
  )
}

export { EmptyState }
