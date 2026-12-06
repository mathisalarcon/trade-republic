import { cn } from "@/lib/utils"

/**
 * En-tête de section — titre, sous-titre et actions.
 *
 * Volontairement discret : dans un terminal financier, la hiérarchie se
 * joue à l’échelle du `type-h3`, pas des gros titres.
 */
type SectionHeaderProps = React.ComponentProps<"div"> & {
  title: string
  description?: string
  /** Pastille, horodatage ou statut, juste après le titre. */
  meta?: React.ReactNode
  actions?: React.ReactNode
  as?: "h2" | "h3"
}

function SectionHeader({
  className,
  title,
  description,
  meta,
  actions,
  as: Heading = "h3",
  ...props
}: SectionHeaderProps) {
  return (
    <div
      data-slot="section-header"
      className={cn("flex flex-wrap items-start justify-between gap-x-4 gap-y-2", className)}
      {...props}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <Heading className="type-h3 text-ink">{title}</Heading>
          {meta}
        </div>
        {description ? <p className="type-body-s text-ink-tertiary">{description}</p> : null}
      </div>
      {actions ? <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}

export { SectionHeader }
