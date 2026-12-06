"use client"

import { X } from "lucide-react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { IconButton } from "@/components/ui/icon-button"
import { DialogBackdrop } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

/**
 * Sheet — panneau latéral (navigation mobile, détail d’une position).
 * Même sémantique que `Dialog`, ancré sur un bord. Transition 320 ms
 * (panneau), conforme à la charte.
 */
const Sheet = DialogPrimitive.Root
const SheetTrigger = DialogPrimitive.Trigger
const SheetClose = DialogPrimitive.Close

const sideStyles = {
  left: "inset-y-0 left-0 h-dvh w-[min(20rem,85vw)] border-r data-starting-style:-translate-x-full data-ending-style:-translate-x-full",
  right:
    "inset-y-0 right-0 h-dvh w-[min(24rem,85vw)] border-l data-starting-style:translate-x-full data-ending-style:translate-x-full",
  bottom:
    "inset-x-0 bottom-0 max-h-[85dvh] w-full border-t data-starting-style:translate-y-full data-ending-style:translate-y-full",
} as const

type SheetContentProps = DialogPrimitive.Popup.Props & {
  title: string
  description?: string
  side?: keyof typeof sideStyles
  /** Titre visuellement masqué (panneau de navigation). */
  hideTitle?: boolean
}

function SheetContent({
  className,
  title,
  description,
  side = "left",
  hideTitle = false,
  children,
  ...props
}: SheetContentProps) {
  return (
    <DialogPrimitive.Portal>
      <DialogBackdrop />
      <DialogPrimitive.Popup
        data-slot="sheet-content"
        className={cn(
          "fixed z-50 flex flex-col border-line bg-surface shadow-e3 outline-none",
          "transition-transform duration-(--duration-panel) ease-charte",
          sideStyles[side],
          className
        )}
        {...props}
      >
        <div
          className={cn(
            "flex items-start justify-between gap-4 px-5 pt-5",
            hideTitle && "sr-only absolute"
          )}
        >
          <div className="flex flex-col gap-1">
            <DialogPrimitive.Title className="type-h3 text-ink">{title}</DialogPrimitive.Title>
            {description ? (
              <DialogPrimitive.Description className="type-body-s text-ink-tertiary">
                {description}
              </DialogPrimitive.Description>
            ) : null}
          </div>
          {hideTitle ? null : (
            <SheetClose render={<IconButton aria-label="Close" size="s" variant="ghost" />}>
              <X aria-hidden />
            </SheetClose>
          )}
        </div>
        {children}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  )
}

export { Sheet, SheetTrigger, SheetClose, SheetContent }
