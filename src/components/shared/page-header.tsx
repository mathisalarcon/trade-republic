import { cn } from "@/lib/utils"

/**
 * En-tête de page — titre, contexte et actions.
 *
 * Le titre reste en `type-h2` : dans un terminal financier, la place va aux
 * données, pas aux titres.
 */
type PageHeaderProps = React.ComponentProps<"header"> & {
  title: string
  description?: string
  /** Ligne de contexte à gauche, au-dessus du titre. */
  eyebrow?: React.ReactNode
  actions?: React.ReactNode
}

function PageHeader({ className, title, description, eyebrow, actions, ...props }: PageHeaderProps) {
  return (
    <header
      data-slot="page-header"
      className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-3", className)}
      {...props}
    >
      <div className="flex min-w-0 flex-col gap-1">
        {eyebrow ? <div className="flex items-center gap-2">{eyebrow}</div> : null}
        <h2 className="type-h2 text-ink">{title}</h2>
        {description ? <p className="type-body-m text-ink-secondary">{description}</p> : null}
      </div>
      {actions ? <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}

export { PageHeader }
