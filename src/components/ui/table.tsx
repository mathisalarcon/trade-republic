import { cn } from "@/lib/utils"

/**
 * Table — densité « terminal financier » : en-tête en overline, lignes de
 * 48 px, chiffres alignés à droite en monospace tabulaire.
 *
 * `TableRoot` gère le débordement horizontal : le tableau défile dans son
 * conteneur, jamais la page.
 */
function TableRoot({ className, children, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="table-root"
      // `@container` : les colonnes secondaires se retirent selon la largeur
      // réellement disponible, qui dépend de la colonne de grille autant que
      // de la fenêtre.
      className={cn("@container w-full overflow-x-auto overscroll-x-contain", className)}
      {...props}
    >
      {children}
    </div>
  )
}

function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <table
      data-slot="table"
      className={cn("w-full caption-bottom border-collapse text-left", className)}
      {...props}
    />
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return <thead data-slot="table-header" className={cn("border-b border-line", className)} {...props} />
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return <tbody data-slot="table-body" className={cn("divide-y divide-line", className)} {...props} />
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "transition-colors duration-(--duration-micro) ease-charte hover:bg-subtle/60",
        "data-[selected]:bg-subtle",
        className
      )}
      {...props}
    />
  )
}

type TableHeadProps = React.ComponentProps<"th"> & {
  /** Colonnes numériques : alignées à droite. */
  numeric?: boolean
}

function TableHead({ className, numeric = false, ...props }: TableHeadProps) {
  return (
    <th
      data-slot="table-head"
      scope="col"
      className={cn(
        "type-overline whitespace-nowrap px-3 py-2.5 text-ink-tertiary first:pl-0 last:pr-0",
        numeric && "text-right",
        className
      )}
      {...props}
    />
  )
}

type TableCellProps = React.ComponentProps<"td"> & {
  numeric?: boolean
}

function TableCell({ className, numeric = false, ...props }: TableCellProps) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "whitespace-nowrap px-3 py-3 align-middle text-ink first:pl-0 last:pr-0",
        numeric ? "type-data-m text-right" : "type-body-m",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({ className, ...props }: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("type-body-s pt-3 text-left text-ink-tertiary", className)}
      {...props}
    />
  )
}

export { TableRoot, Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableCaption }
