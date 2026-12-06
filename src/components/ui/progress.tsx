import { Progress as ProgressPrimitive } from "@base-ui/react/progress"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

/**
 * Progress — jauge linéaire (quota, exposition, consommation).
 * La piste reprend `bg/subtle`, l’indicateur un ton sémantique.
 */
const indicatorVariants = cva("h-full rounded-full transition-[width] duration-(--duration-transition) ease-charte", {
  variants: {
    tone: {
      brand: "bg-brand",
      ai: "gradient-ai",
      bull: "bg-bull",
      bear: "bg-bear",
      warning: "bg-warning",
      neutral: "bg-muted",
    },
  },
  defaultVariants: { tone: "brand" },
})

type ProgressProps = ProgressPrimitive.Root.Props &
  VariantProps<typeof indicatorVariants> & {
    label?: React.ReactNode
    /** Valeur affichée à droite du libellé. Déjà formatée. */
    valueLabel?: React.ReactNode
    /** Épaisseur de la piste. */
    thickness?: "s" | "m"
  }

function Progress({
  className,
  tone = "brand",
  label,
  valueLabel,
  thickness = "s",
  ...props
}: ProgressProps) {
  return (
    <ProgressPrimitive.Root data-slot="progress" className={cn("flex w-full flex-col gap-2", className)} {...props}>
      {label || valueLabel ? (
        <div className="flex items-baseline justify-between gap-3">
          {label ? (
            <ProgressPrimitive.Label className="type-label-s text-ink-secondary">{label}</ProgressPrimitive.Label>
          ) : (
            <span />
          )}
          {valueLabel ? <span className="type-data-s text-ink">{valueLabel}</span> : null}
        </div>
      ) : null}
      <ProgressPrimitive.Track
        className={cn("w-full overflow-hidden rounded-full bg-subtle", thickness === "s" ? "h-1.5" : "h-2.5")}
      >
        <ProgressPrimitive.Indicator className={cn(indicatorVariants({ tone }))} />
      </ProgressPrimitive.Track>
    </ProgressPrimitive.Root>
  )
}

export { Progress }
