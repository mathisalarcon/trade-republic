"use client"

import { Menu } from "@base-ui/react/menu"
import { cn } from "@/lib/utils"

/**
 * Dropdown — menu d’actions (actions rapides, menu contextuel d’une ligne).
 * Construit sur `Menu` : navigation clavier et typeahead inclus.
 */
const Dropdown = Menu.Root
const DropdownTrigger = Menu.Trigger
const DropdownGroup = Menu.Group

function DropdownContent({
  className,
  children,
  align = "end",
  sideOffset = 6,
  ...props
}: Menu.Popup.Props & Pick<Menu.Positioner.Props, "align" | "sideOffset" | "side">) {
  return (
    <Menu.Portal>
      <Menu.Positioner className="z-50 outline-none" align={align} sideOffset={sideOffset}>
        <Menu.Popup
          data-slot="dropdown-content"
          className={cn(
            "min-w-48 rounded-md border border-line bg-raised p-1 shadow-e3 outline-none",
            "origin-(--transform-origin) transition-[transform,opacity] duration-(--duration-micro) ease-charte",
            "data-starting-style:scale-[0.98] data-starting-style:opacity-0",
            "data-ending-style:scale-[0.98] data-ending-style:opacity-0",
            className
          )}
          {...props}
        >
          {children}
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  )
}

function DropdownItem({ className, ...props }: Menu.Item.Props) {
  return (
    <Menu.Item
      data-slot="dropdown-item"
      className={cn(
        "type-label-m flex cursor-default items-center gap-2.5 rounded-sm px-2 py-1.5 text-ink-secondary outline-none",
        "data-highlighted:bg-subtle data-highlighted:text-ink",
        "data-disabled:pointer-events-none data-disabled:opacity-50",
        "[&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-ink-tertiary",
        className
      )}
      {...props}
    />
  )
}

function DropdownLabel({ className, ...props }: Menu.GroupLabel.Props) {
  return (
    <Menu.GroupLabel
      data-slot="dropdown-label"
      className={cn("type-overline px-2 pb-1 pt-2 text-ink-tertiary", className)}
      {...props}
    />
  )
}

function DropdownSeparator({ className, ...props }: Menu.Separator.Props) {
  return <Menu.Separator data-slot="dropdown-separator" className={cn("my-1 h-px bg-line", className)} {...props} />
}

export { Dropdown, DropdownTrigger, DropdownContent, DropdownItem, DropdownLabel, DropdownGroup, DropdownSeparator }
