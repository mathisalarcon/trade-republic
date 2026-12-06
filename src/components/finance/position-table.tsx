"use client"

import * as React from "react"
import { Layers } from "lucide-react"
import { DataTable, type DataTableColumn } from "@/components/shared/data-table"
import { AssetIcon } from "@/components/finance/asset-icon"
import { PercentageChange } from "@/components/finance/percentage-change"
import { ProfitLoss } from "@/components/finance/profit-loss"
import { EmptyState } from "@/components/ui/empty-state"
import { formatCurrency, formatPercent, formatPrice, formatQuantity } from "@/lib/formatters"
import type { Position } from "@/types/portfolio"

/**
 * Tableau des positions ouvertes.
 *
 * Toutes les colonnes chiffrées sont triables ; le tri est purement
 * présentationnel (`DataTable`), les valeurs viennent déjà calculées du
 * modèle. Les colonnes secondaires se retirent sous les paliers étroits
 * plutôt que de forcer un défilement horizontal dès la tablette.
 */
type PositionTableProps = {
  positions: Position[]
  className?: string
}

function PositionTable({ positions, className }: PositionTableProps) {
  const columns = React.useMemo<DataTableColumn<Position>[]>(
    () => [
      {
        id: "asset",
        header: "Asset",
        sortValue: (position) => position.symbol,
        cell: (position) => (
          <div className="flex min-w-0 items-center gap-2.5">
            <AssetIcon symbol={position.symbol} color={position.accentColor} size="s" />
            <div className="flex min-w-0 flex-col">
              <span className="type-label-m truncate text-ink">{position.symbol}</span>
              <span className="type-body-s truncate text-ink-tertiary">{position.name}</span>
            </div>
          </div>
        ),
      },
      {
        id: "quantity",
        header: "Qty",
        numeric: true,
        hideBelow: "md",
        sortValue: (position) => position.quantity,
        cell: (position) => formatQuantity(position.quantity),
      },
      {
        id: "entry",
        header: "Avg entry",
        numeric: true,
        hideBelow: "lg",
        sortValue: (position) => position.averageEntryPrice,
        cell: (position) => (
          <span className="text-ink-secondary">{formatPrice(position.averageEntryPrice)}</span>
        ),
      },
      {
        id: "price",
        header: "Price",
        numeric: true,
        hideBelow: "sm",
        sortValue: (position) => position.currentPrice,
        cell: (position) => (
          <div className="flex flex-col items-end gap-0.5">
            <span>{formatPrice(position.currentPrice)}</span>
            <PercentageChange value={position.dailyChange} plain className="type-data-s" />
          </div>
        ),
      },
      {
        id: "marketValue",
        header: "Market value",
        numeric: true,
        sortValue: (position) => position.marketValue,
        cell: (position) => formatCurrency(position.marketValue),
      },
      {
        id: "unrealized",
        header: "Unrealized P&L",
        numeric: true,
        sortValue: (position) => position.unrealizedPnl,
        cell: (position) => (
          <ProfitLoss amount={position.unrealizedPnl} percent={position.totalReturn} stacked />
        ),
      },
      {
        id: "weight",
        header: "Weight",
        numeric: true,
        hideBelow: "xl",
        sortValue: (position) => position.weight,
        cell: (position) => (
          <div className="flex items-center justify-end gap-2">
            <span className="block h-1 w-10 overflow-hidden rounded-full bg-subtle" aria-hidden>
              <span
                className="block h-full rounded-full bg-brand"
                // Rapporté à la plus grosse ligne : la barre reste lisible.
                style={{ width: `${Math.min(100, position.weight * 500)}%` }}
              />
            </span>
            <span className="text-ink-secondary">{formatPercent(position.weight, { digits: 1 })}</span>
          </div>
        ),
      },
    ],
    []
  )

  if (positions.length === 0) {
    return (
      <EmptyState
        icon={Layers}
        title="No open positions"
        description="The agent has not opened any position yet."
      />
    )
  }

  return (
    <DataTable
      columns={columns}
      rows={positions}
      rowKey={(position) => position.symbol}
      defaultSort={{ columnId: "marketValue", direction: "desc" }}
      caption="Open positions, sortable by column"
      className={className}
    />
  )
}

export { PositionTable }
