import { Sparkline } from "@/components/ui/sparkline"
import { MarketStatus } from "@/components/finance/market-status"
import { PercentageChange } from "@/components/finance/percentage-change"
import { formatIndexValue } from "@/lib/formatters"
import { cn } from "@/lib/utils"
import type { MarketIndex } from "@/types/market"

/**
 * Ligne d’indice — valeur, variation, sparkline et état de la place.
 *
 * Pour le VIX, `invertedSentiment` inverse la couleur : une hausse de la
 * volatilité n’est pas une bonne nouvelle.
 */
type MarketTickerProps = Omit<React.ComponentProps<"div">, "children"> & {
  index: MarketIndex
  /** Masque l’état de la place (grille déjà horodatée). */
  hideSession?: boolean
}

function MarketTicker({ className, index, hideSession = false, ...props }: MarketTickerProps) {
  const sentiment = index.invertedSentiment
    ? index.direction === "up"
      ? "down"
      : "up"
    : index.direction === "down"
      ? "down"
      : "up"

  return (
    <div
      data-slot="market-ticker"
      className={cn("flex min-w-0 flex-col gap-2.5", className)}
      {...props}
    >
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="type-label-m truncate text-ink">{index.name}</span>
          {hideSession ? (
            <span className="type-body-s truncate text-ink-tertiary">{index.exchange}</span>
          ) : (
            <MarketStatus session={index.session} compact />
          )}
        </div>
        <PercentageChange
          value={index.changePercent}
          inverted={index.invertedSentiment}
          className="shrink-0"
        />
      </div>

      <div className="flex items-end justify-between gap-3">
        <span className="type-data-l truncate text-ink">{formatIndexValue(index.value)}</span>
        <Sparkline points={index.history} trend={sentiment} width={88} height={32} className="shrink-0" />
      </div>
    </div>
  )
}

export { MarketTicker }
