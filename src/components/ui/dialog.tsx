"use client"

import { X } from "lucide-react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { IconButton } from "@/components/ui/icon-button"
import { cn } from "@/lib/utils"

/**
 * Dialog — confirmation d’une action sensible (ordre, arrêt d’urgence).
 * Surface `raised`, élévation e3, apparition 200 ms.
 */
const Dialog = DialogPrimitive.Root
const DialogTrigger = DialogPrimitive.Trigger
const DialogClose = DialogPrimitive.Close

function DialogBackdrop({ className, ...props }: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-backdrop"
      className={cn(
        "fixed inset-0 z-40 min-h-dvh bg-neutral-1000/70 backdrop-blur-[2px]",
        "transition-opacity duration-(--duration-transition) ease-charte",
        "data-starting-style:opacity-0 data-ending-style:opacity-0",
        className
      )}
      {...props}
    />
  )
}

type DialogContentProps = DialogPrimitive.Popup.Props & {
  title: string
  description?: string
  /** Masque la croix de fermeture (confirmation obligatoire). */
  hideClose?: boolean
  footer?: React.ReactNode
}

function DialogContent({
  className,
  title,
  description,
  hideClose = false,
  footer,
  children,
  ...props
}: DialogContentProps) {
  return (
    <DialogPrimitive.Portal>
      <DialogBackdrop />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          "fixed left-1/2 top-1/2 z-50 flex w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col gap-5",
          "rounded-xl border border-line bg-raised p-6 shadow-e3 outline-none",
          "transition-[transform,opacity] duration-(--duration-transition) ease-charte",
          "data-starting-style:scale-[0.98] data-starting-style:opacity-0",
          "data-ending-style:scale-[0.98] data-ending-style:opacity-0",
          className
        )}
        {...props}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <DialogPrimitive.Title className="type-h3 text-ink">{title}</DialogPrimitive.Title>
            {description ? (
              <DialogPrimitive.Description className="type-body-m text-ink-secondary">
                {description}
              </DialogPrimitive.Description>
            ) : null}
          </div>
          {hideClose ? null : (
            <DialogClose
              render={<IconButton aria-label="Close" size="s" variant="ghost" />}
            >
              <X aria-hidden />
            </DialogClose>
          )}
        </div>
        {children}
        {footer ? <div className="flex justify-end gap-2">{footer}</div> : null}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  )
}

export { Dialog, DialogTrigger, DialogClose, DialogContent, DialogBackdrop }
