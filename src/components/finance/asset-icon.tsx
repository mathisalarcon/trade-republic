import { cn } from "@/lib/utils"

/**
 * Pastille d’actif — initiales du symbole sur la couleur de l’actif.
 * Reprise du traitement de `AssetRow` (charte, 05 — Composants).
 */
const SIZE_CLASS = {
  l: "size-10 text-[15px]",
  m: "size-9 text-[14px]",
  s: "size-7 text-[11px]",
} as const

type AssetIconProps = Omit<React.ComponentProps<"span">, "children"> & {
  symbol: string
  /** Couleur de fond. Token de la charte de préférence. */
  color?: string
  size?: keyof typeof SIZE_CLASS
}

function AssetIcon({
  className,
  symbol,
  color = "var(--color-violet-400)",
  size = "m",
  ...props
}: AssetIconProps) {
  return (
    <span
      data-slot="asset-icon"
      aria-hidden
      style={{ backgroundColor: color }}
      className={cn(
        "font-display flex shrink-0 items-center justify-center rounded-full font-bold text-neutral-950",
        SIZE_CLASS[size],
        className
      )}
      {...props}
    >
      {symbol.slice(0, 2)}
    </span>
  )
}

export { AssetIcon }
