import { Check, Sparkle, X } from "lucide-react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

/**
 * 05 — Composants · Toast
 *
 * Notification temps réel (exécution d’ordre, erreur, nouveau signal IA).
 */
const toastVariants = cva(
  "flex w-90 items-start gap-3 rounded-lg border border-line bg-raised p-4 shadow-e2"
)

const toneStyles = {
  success: { icon: Check, className: "bg-bull-subtle text-ink-bull" },
  error: { icon: X, className: "bg-bear-subtle text-ink-bear" },
  ai: { icon: Sparkle, className: "bg-ai-subtle text-ink-ai" },
} as const

type ToastProps = React.ComponentProps<"div"> &
  VariantProps<typeof toastVariants> & {
    tone?: keyof typeof toneStyles
    title: string
    description?: string
  }

function Toast({ className, tone = "success", title, description, ...props }: ToastProps) {
  const { icon: Icon, className: toneClassName } = toneStyles[tone]

  return (
    <div
      data-slot="toast"
      role="status"
      aria-live="polite"
      className={cn(toastVariants(), className)}
      {...props}
    >
      <span
        className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", toneClassName)}
        aria-hidden
      >
        <Icon className="size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="type-label-m text-ink">{title}</p>
        {description ? <p className="type-body-s text-ink-secondary">{description}</p> : null}
      </div>
    </div>
  )
}

export { Toast }
