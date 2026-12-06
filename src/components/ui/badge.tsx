import { Sparkle } from "lucide-react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

/**
 * 05 — Composants · Badge
 *
 * Statut court (bot, ordre, signal). Toujours un point ou une icône en plus
 * de la couleur — la couleur seule ne porte jamais l’information.
 */
const badgeVariants = cva(
  "type-label-s inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5",
  {
    variants: {
      tone: {
        neutral: "bg-subtle text-ink-secondary",
        brand: "bg-brand-subtle text-ink-brand",
        ai: "bg-ai-subtle text-ink-ai",
        bull: "bg-bull-subtle text-ink-bull",
        bear: "bg-bear-subtle text-ink-bear",
        warning: "bg-warning-subtle text-ink-warning",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  }
)

type BadgeProps = React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>

function Badge({ className, tone = "neutral", children, ...props }: BadgeProps) {
  return (
    <span data-slot="badge" className={cn(badgeVariants({ tone, className }))} {...props}>
      {/* Le sparkle à 4 branches est la signature de l’IA. */}
      {tone === "ai" ? (
        <Sparkle className="size-2.5" aria-hidden />
      ) : (
        <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden />
      )}
      {children}
    </span>
  )
}

export { Badge, badgeVariants }
