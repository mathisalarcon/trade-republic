import { cn } from "@/lib/utils"

/**
 * Skeleton — placeholder de chargement. Pulse discret sur `bg/subtle`,
 * neutralisé par `prefers-reduced-motion` (cf. globals.css).
 */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden
      className={cn("animate-pulse rounded-sm bg-subtle", className)}
      {...props}
    />
  )
}

export { Skeleton }
