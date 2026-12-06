"use client"

import * as React from "react"
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRoot,
  TableRow,
} from "@/components/ui/table"
import { EmptyState } from "@/components/ui/empty-state"
import { cn } from "@/lib/utils"

/**
 * Tableau de données générique et triable.
 *
 * Les colonnes décrivent la donnée (comment l’extraire, comment la trier,
 * comment la rendre) ; le composant ne connaît rien du métier. C’est ce qui
 * permet de l’utiliser pour les positions comme pour les transactions.
 */

export type DataTableColumn<T> = {
  id: string
  header: string
  /** Colonne numérique : alignée à droite, en monospace. */
  numeric?: boolean
  /** Clé de tri. Son absence rend la colonne non triable. */
  sortValue?: (row: T) => number | string
  cell: (row: T) => React.ReactNode
  /**
   * Palier en dessous duquel la colonne disparaît. Exprimé sur la largeur du
   * tableau (requête de conteneur) : une colonne de grille étroite retire ses
   * colonnes secondaires même sur un grand écran.
   */
  hideBelow?: "sm" | "md" | "lg" | "xl"
  className?: string
  width?: string
}

export type SortState = { columnId: string; direction: "asc" | "desc" }

const HIDE_BELOW_CLASS = {
  sm: "hidden @lg:table-cell",
  md: "hidden @2xl:table-cell",
  lg: "hidden @3xl:table-cell",
  xl: "hidden @4xl:table-cell",
} as const

type DataTableProps<T> = {
  columns: DataTableColumn<T>[]
  rows: T[]
  rowKey: (row: T) => string
  defaultSort?: SortState
  /** Libellé accessible du tableau. */
  caption: string
  /** Masque la légende visible (le titre est déjà porté par la section). */
  hideCaption?: boolean
  emptyTitle?: string
  emptyDescription?: string
  className?: string
}

function DataTable<T>({
  columns,
  rows,
  rowKey,
  defaultSort,
  caption,
  hideCaption = true,
  emptyTitle = "No data",
  emptyDescription,
  className,
}: DataTableProps<T>) {
  const [sort, setSort] = React.useState<SortState | undefined>(defaultSort)

  const sortedRows = React.useMemo(() => {
    if (!sort) return rows
    const column = columns.find((candidate) => candidate.id === sort.columnId)
    if (!column?.sortValue) return rows

    const factor = sort.direction === "asc" ? 1 : -1
    return rows.slice().sort((a, b) => {
      const left = column.sortValue!(a)
      const right = column.sortValue!(b)
      if (typeof left === "number" && typeof right === "number") return (left - right) * factor
      return String(left).localeCompare(String(right)) * factor
    })
  }, [rows, columns, sort])

  const toggleSort = (columnId: string) => {
    setSort((current) =>
      current?.columnId === columnId
        ? { columnId, direction: current.direction === "asc" ? "desc" : "asc" }
        : // Les colonnes numériques s’ouvrent sur la plus grande valeur.
          { columnId, direction: "desc" }
    )
  }

  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />
  }

  return (
    <TableRoot className={className}>
      <Table>
        <caption className={cn("type-body-s pt-3 text-left text-ink-tertiary", hideCaption && "sr-only")}>
          {caption}
        </caption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {columns.map((column) => {
              const sortable = Boolean(column.sortValue)
              const active = sort?.columnId === column.id
              const ariaSort = active ? (sort!.direction === "asc" ? "ascending" : "descending") : "none"

              return (
                <TableHead
                  key={column.id}
                  numeric={column.numeric}
                  aria-sort={sortable ? ariaSort : undefined}
                  style={column.width ? { width: column.width } : undefined}
                  className={cn(column.hideBelow && HIDE_BELOW_CLASS[column.hideBelow], column.className)}
                >
                  {sortable ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(column.id)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-xs text-inherit",
                        "transition-colors duration-(--duration-micro) ease-charte hover:text-ink-secondary",
                        column.numeric && "flex-row-reverse",
                        active && "text-ink-secondary"
                      )}
                    >
                      {column.header}
                      {active ? (
                        sort!.direction === "asc" ? (
                          <ArrowUp className="size-3" aria-hidden />
                        ) : (
                          <ArrowDown className="size-3" aria-hidden />
                        )
                      ) : (
                        <ChevronsUpDown className="size-3 opacity-40" aria-hidden />
                      )}
                    </button>
                  ) : (
                    column.header
                  )}
                </TableHead>
              )
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedRows.map((row) => (
            <TableRow key={rowKey(row)}>
              {columns.map((column) => (
                <TableCell
                  key={column.id}
                  numeric={column.numeric}
                  className={cn(column.hideBelow && HIDE_BELOW_CLASS[column.hideBelow], column.className)}
                >
                  {column.cell(row)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableRoot>
  )
}

export { DataTable }
