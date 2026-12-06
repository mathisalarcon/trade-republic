import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

/**
 * Status indicator — pastille d’état opérationnel.
 *
 * La couleur ne porte jamais seule l’information : un libellé l’accompagne
 * (`label`) ou, à défaut, un `aria-label` est exigé par le type.
 */
const dotVariants = cva("relative inline-flex shrink-0 rounded-full", {
  variants: {
    tone: {
      bull: "bg-bull",
      bear: "bg-bear",
      warning: "bg-warning",
      ai: "bg-ai",
      brand: "bg-brand",
      neutral: "bg-muted",
    },
    size: {
      s: "size-1.5",
      m: "size-2",
    },
  },
  defaultVariants: { tone: "neutral", size: "m" },
})

type StatusIndicatorProps = Omit<React.ComponentProps<"span">, "children"> &
  VariantProps<typeof dotVariants> & {
    /** Libellé visible. Omis, un `aria-label` doit être fourni. */
    label?: string
    /** Halo pulsé — réservé aux états réellement « en cours ». */
    pulse?: boolean
  }

function StatusIndicator({
  className,
  tone = "neutral",
  size = "m",
  label,
  pulse = false,
  ...props
}: StatusIndicatorProps) {
  return (
    <span
      data-slot="status-indicator"
      className={cn("inline-flex items-center gap-2", className)}
      {...props}
    >
      <span className={cn(dotVariants({ tone, size }))}>
        {pulse ? (
          <span
            className={cn("absolute inset-0 animate-ping rounded-full opacity-60", dotVariants({ tone }))}
            aria-hidden
          />
        ) : null}
      </span>
      {label ? <span className="type-label-s text-ink-secondary">{label}</span> : null}
    </span>
  )
}

export { StatusIndicator }
