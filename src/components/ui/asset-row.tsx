import { Delta } from "@/components/ui/delta"
import { Sparkline } from "@/components/ui/sparkline"
import { cn } from "@/lib/utils"

/**
 * 05 — Composants · Asset row
 *
 * Ligne d’actif (watchlist, marchés). Sparkline 24 h, prix en monospace,
 * variation colorée.
 */
type AssetRowProps = React.ComponentProps<"div"> & {
  symbol: string
  name: string
  /** Prix déjà formaté. Ex. `67 412,50`. */
  price: string
  /** Variation déjà formatée, sans flèche. Ex. `2,34 %`. */
  change: string
  trend?: "up" | "down"
  history: number[]
  /** Couleur de la pastille de l’actif. */
  avatarColor?: string
  avatarSymbol?: string
}

function AssetRow({
  className,
  symbol,
  name,
  price,
  change,
  trend = "up",
  history,
  avatarColor = "var(--color-amber-400)",
  avatarSymbol,
  ...props
}: AssetRowProps) {
  return (
    <div
      data-slot="asset-row"
      className={cn(
        "flex h-16 items-center gap-3 rounded-lg bg-surface px-4 py-3",
        "transition-colors duration-(--duration-micro) ease-charte hover:bg-subtle",
        className
      )}
      {...props}
    >
      <span
        className="font-display flex size-9 shrink-0 items-center justify-center rounded-full text-[17px] font-bold text-neutral-950"
        style={{ backgroundColor: avatarColor }}
        aria-hidden
      >
        {avatarSymbol ?? symbol.slice(0, 1)}
      </span>

      <div className="flex min-w-0 flex-1 flex-col">
        <span className="type-label-m truncate text-ink">{symbol}</span>
        <span className="type-body-s truncate text-ink-tertiary">{name}</span>
      </div>

      <Sparkline points={history} trend={trend} />

      <div className="flex shrink-0 flex-col items-end gap-0.5">
        <span className="type-data-m text-ink">{price}</span>
        <Delta direction={trend} value={change} />
      </div>
    </div>
  )
}

export { AssetRow }
