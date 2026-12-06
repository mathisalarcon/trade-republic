"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { PanelLeft, Sparkle, X } from "lucide-react"
import { IconButton } from "@/components/ui/icon-button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent } from "@/components/ui/sheet"
import { StatusIndicator } from "@/components/ui/status-indicator"
import { TooltipContent, TooltipRoot, TooltipTrigger } from "@/components/ui/tooltip"
import { ThemeToggle } from "@/components/theme-toggle"
import { NAV_GROUPS, isNavItemActive, type NavItem } from "@/config/navigation"
import { useSidebar } from "@/hooks/use-sidebar"
import { cn } from "@/lib/utils"

/**
 * Sidebar principale.
 *
 * Un seul arbre de navigation (`SidebarNav`), rendu dans un `aside` fixe sur
 * desktop et dans un `Sheet` sur mobile. Le mode réduit est porté par le CSS
 * (`html[data-sidebar="collapsed"]`), pas par un rendu conditionnel : les
 * libellés restent dans le DOM, donc annoncés aux lecteurs d’écran.
 */

function SidebarBrand({ onClose }: { onClose?: () => void }) {
  const { toggleCollapsed } = useSidebar()

  return (
    <div className="flex h-[var(--navbar-height)] shrink-0 items-center gap-2.5 px-3">
      <Link
        href="/dashboard"
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-sm outline-none"
        data-sidebar-rail
      >
        <span
          className="gradient-brand flex size-9 shrink-0 items-center justify-center rounded-md text-on-brand"
          aria-hidden
        >
          <Sparkle className="size-4.5" />
        </span>
        <span className="flex min-w-0 flex-col" data-sidebar-label>
          <span className="font-display truncate text-[15px] font-bold leading-5 text-ink">Aurion AI</span>
          <span className="type-body-s truncate text-ink-tertiary">Autonomous trading</span>
        </span>
      </Link>
      {onClose ? (
        <IconButton aria-label="Close navigation" size="s" variant="ghost" onClick={onClose}>
          <X aria-hidden />
        </IconButton>
      ) : (
        <IconButton
          aria-label="Collapse sidebar"
          size="s"
          variant="ghost"
          onClick={toggleCollapsed}
          data-sidebar-label
        >
          <PanelLeft aria-hidden />
        </IconButton>
      )}
    </div>
  )
}

function SidebarLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const pathname = usePathname()
  const { collapsed } = useSidebar()
  const [open, setOpen] = React.useState(false)
  const active = isNavItemActive(item, pathname)
  const Icon = item.icon

  return (
    <TooltipRoot open={collapsed && open} onOpenChange={setOpen}>
      <TooltipTrigger
        render={
          <Link
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            data-sidebar-rail
            className={cn(
              "type-label-m flex h-9 items-center gap-3 rounded-md px-3 text-ink-secondary",
              "transition-colors duration-(--duration-micro) ease-charte",
              "hover:bg-subtle hover:text-ink",
              active && "bg-brand-subtle text-ink-brand hover:bg-brand-subtle hover:text-ink-brand"
            )}
          >
            <Icon
              className={cn("size-4.5 shrink-0", active ? "text-icon-brand" : "text-ink-tertiary")}
              aria-hidden
            />
            <span className="truncate" data-sidebar-label>
              {item.label}
            </span>
          </Link>
        }
      />
      <TooltipContent side="right" sideOffset={10}>
        {item.label}
      </TooltipContent>
    </TooltipRoot>
  )
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-5 px-3 pb-4">
      {NAV_GROUPS.map((group) => (
        <div key={group.id} className="flex flex-col gap-1">
          <h2 className="type-overline px-3 pb-1 text-ink-tertiary" data-sidebar-label>
            {group.label}
          </h2>
          {group.items.map((item) => (
            <SidebarLink key={item.href} item={item} onNavigate={onNavigate} />
          ))}
        </div>
      ))}
    </nav>
  )
}

function SidebarFooter() {
  return (
    <div className="flex shrink-0 flex-col gap-3 border-t border-line px-3 py-3">
      <div
        className="flex items-center gap-2.5 rounded-md bg-subtle px-3 py-2"
        data-sidebar-rail
        title="Paper trading — no real money is involved"
      >
        <StatusIndicator tone="warning" size="s" />
        <span className="flex min-w-0 flex-col" data-sidebar-label>
          <span className="type-label-s truncate text-ink">Paper trading</span>
          <span className="type-body-s truncate text-ink-tertiary">Simulated funds only</span>
        </span>
      </div>
      <div className="flex justify-center" data-sidebar-rail>
        <ThemeToggle className="w-full" />
      </div>
    </div>
  )
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <>
      <SidebarBrand onClose={onNavigate} />
      <Separator />
      <ScrollArea className="min-h-0 flex-1" viewportClassName="pt-4">
        <SidebarNav onNavigate={onNavigate} />
      </ScrollArea>
      <SidebarFooter />
    </>
  )
}

function AppSidebar() {
  const { mobileOpen, setMobileOpen } = useSidebar()

  return (
    <>
      {/* Desktop — colonne fixe, largeur pilotée par le CSS. */}
      <aside
        data-sidebar-dock
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden w-[var(--sidebar-width)] flex-col border-r border-line bg-surface lg:flex",
          "transition-[width] duration-(--duration-panel) ease-charte"
        )}
      >
        <SidebarBody />
      </aside>

      {/* Mobile & tablette — panneau latéral. */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          title="Navigation"
          hideTitle
          className="w-[min(17rem,85vw)] p-0"
        >
          <div className="flex h-full min-h-0 flex-col">
            <SidebarBody onNavigate={() => setMobileOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}

export { AppSidebar }
