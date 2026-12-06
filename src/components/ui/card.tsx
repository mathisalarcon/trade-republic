import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

/**
 * 05 — Composants · Card
 *
 * Surface de base des panneaux et des cartes (radius/xl, padding 20).
 * En dark la profondeur vient des surfaces et des halos, pas des ombres —
 * d’où les accents `ai` / `brand` qui portent un halo plutôt qu’une ombre.
 */
const cardVariants = cva("flex flex-col gap-4 rounded-xl border bg-surface p-5", {
  variants: {
    accent: {
      none: "border-line",
      ai: "border-line-ai",
      brand: "border-line-focus",
    },
    /** Élévation — thème clair. */
    elevation: {
      none: "",
      e1: "shadow-e1",
      e2: "shadow-e2",
      e3: "shadow-e3",
    },
    /** Halo — thème sombre, où la profondeur ne vient pas des ombres. */
    glow: {
      none: "",
      brand: "shadow-glow-brand",
      ai: "shadow-glow-ai",
    },
  },
  defaultVariants: {
    accent: "none",
    elevation: "none",
    glow: "none",
  },
})

type CardProps = React.ComponentProps<"div"> & VariantProps<typeof cardVariants>

function Card({ className, accent, elevation, glow, ...props }: CardProps) {
  return (
    <div
      data-slot="card"
      className={cn(cardVariants({ accent, elevation, glow, className }))}
      {...props}
    />
  )
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn("flex items-center justify-between gap-3", className)}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<"h3">) {
  return <h3 data-slot="card-title" className={cn("type-h3 text-ink", className)} {...props} />
}

function CardDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="card-description"
      className={cn("type-body-s text-ink-tertiary", className)}
      {...props}
    />
  )
}

function CardOverline({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="card-overline"
      className={cn("type-overline text-ink-tertiary", className)}
      {...props}
    />
  )
}

export { Card, CardHeader, CardTitle, CardDescription, CardOverline, cardVariants }
