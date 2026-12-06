"use client"

import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area"
import { cn } from "@/lib/utils"

/**
 * Scroll area — conteneur défilant à barre discrète (flux d’activité,
 * navigation réduite). La barre n’apparaît qu’au survol ou au défilement.
 */
type ScrollAreaProps = ScrollAreaPrimitive.Root.Props & {
  viewportClassName?: string
}

function ScrollArea({ className, viewportClassName, children, ...props }: ScrollAreaProps) {
  return (
    <ScrollAreaPrimitive.Root data-slot="scroll-area" className={cn("relative", className)} {...props}>
      {/* `max-h-[inherit]` : la hauteur maximale posée sur la racine devient
          celle du conteneur défilant — sans elle, `h-full` se résout en `auto`
          et le contenu déborde au lieu de défiler. */}
      <ScrollAreaPrimitive.Viewport
        className={cn("h-full max-h-[inherit] w-full overscroll-contain rounded-[inherit]", viewportClassName)}
      >
        {children}
      </ScrollAreaPrimitive.Viewport>
      <ScrollAreaPrimitive.Scrollbar
        className={cn(
          "m-0.5 flex w-1.5 justify-center rounded-full opacity-0",
          "transition-opacity duration-(--duration-transition) ease-charte",
          "data-hovering:opacity-100 data-scrolling:opacity-100 data-scrolling:duration-0"
        )}
      >
        <ScrollAreaPrimitive.Thumb className="w-full rounded-full bg-muted" />
      </ScrollAreaPrimitive.Scrollbar>
    </ScrollAreaPrimitive.Root>
  )
}

export { ScrollArea }
