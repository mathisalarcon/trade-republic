"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Bell, ChevronRight, Menu, RefreshCw, Search, Zap } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownSeparator,
  DropdownTrigger,
} from "@/components/ui/dropdown"
import { IconButton } from "@/components/ui/icon-button"
import { SearchInput } from "@/components/ui/search-input"
import { Separator } from "@/components/ui/separator"
import { AgentStatus } from "@/components/agent/agent-status"
import { MarketStatus } from "@/components/finance/market-status"
import { findNavGroup, findNavItem } from "@/config/navigation"
import { useSidebar } from "@/hooks/use-sidebar"
import { formatRelativeTime } from "@/lib/formatters"
import { cn } from "@/lib/utils"
import type { AgentState } from "@/types/agent"
import type { MarketSession } from "@/types/market"

/**
 * Barre supérieure.
 *
 * Aucun compte, aucun avatar, aucune session : l’application est personnelle.
 * Elle porte le contexte (fil d’Ariane), la recherche globale et l’état
 * opérationnel — marchés, agent, mode paper trading.
 */

export type NavbarNotification = {
  id: string
  title: string
  detail?: string
  at: string
}

type AppNavbarProps = {
  agentState: AgentState
  agentModel: string
  marketSession: MarketSession
  marketExchange: string
  notifications: NavbarNotification[]
  /** Instant de référence des durées relatives. */
  asOf: string
}

function Breadcrumbs() {
  const pathname = usePathname()
  const item = findNavItem(pathname)
  const group = findNavGroup(pathname)

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5">
        <li className="hidden shrink-0 md:block">
          <Link
            href="/dashboard"
            className="type-body-s rounded-xs text-ink-tertiary transition-colors duration-(--duration-micro) hover:text-ink-secondary"
          >
            Aurion
          </Link>
        </li>
        {group ? (
          <>
            <ChevronRight className="hidden size-3.5 shrink-0 text-ink-disabled md:block" aria-hidden />
            <li className="type-body-s hidden shrink-0 text-ink-tertiary md:block">{group.label}</li>
          </>
        ) : null}
        <ChevronRight className="hidden size-3.5 shrink-0 text-ink-disabled md:block" aria-hidden />
        <li className="min-w-0">
          <h1 className="type-label-l truncate text-ink" aria-current="page">
            {item?.breadcrumb ?? item?.label ?? "Aurion AI"}
          </h1>
        </li>
      </ol>
    </nav>
  )
}

function NotificationsMenu({
  notifications,
  asOf,
}: {
  notifications: NavbarNotification[]
  asOf: string
}) {
  return (
    <Dropdown>
      <DropdownTrigger
        render={
          <IconButton aria-label={`Notifications (${notifications.length})`} size="m" variant="ghost">
            <span className="relative inline-flex">
              <Bell aria-hidden />
              {notifications.length > 0 ? (
                <span
                  className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-brand ring-2 ring-[var(--color-bg-canvas)]"
                  aria-hidden
                />
              ) : null}
            </span>
          </IconButton>
        }
      />
      <DropdownContent className="w-80">
        <DropdownLabel>Latest agent activity</DropdownLabel>
        {notifications.map((notification) => (
          <DropdownItem key={notification.id} className="flex-col items-start gap-0.5 py-2">
            <span className="type-label-s w-full truncate text-ink">{notification.title}</span>
            <span className="type-body-s w-full truncate text-ink-tertiary">
              {notification.detail ? `${notification.detail} · ` : ""}
              {formatRelativeTime(notification.at, asOf)}
            </span>
          </DropdownItem>
        ))}
        <DropdownSeparator />
        <DropdownItem render={<Link href="/activity" />}>View all activity</DropdownItem>
      </DropdownContent>
    </Dropdown>
  )
}

function QuickActionsMenu() {
  return (
    <Dropdown>
      <DropdownTrigger
        render={
          <IconButton aria-label="Quick actions" size="m" variant="ghost">
            <Zap aria-hidden />
          </IconButton>
        }
      />
      <DropdownContent className="w-64">
        {/* Rien n’est branché : ces entrées décrivent les actions à venir. */}
        <DropdownLabel>Quick actions — not connected</DropdownLabel>
        <DropdownItem disabled>
          <RefreshCw aria-hidden />
          Run analysis now
        </DropdownItem>
        <DropdownItem disabled>
          <Zap aria-hidden />
          Rebalance portfolio
        </DropdownItem>
        <DropdownItem disabled>
          <Search aria-hidden />
          Run screener
        </DropdownItem>
      </DropdownContent>
    </Dropdown>
  )
}

function AppNavbar({
  agentState,
  agentModel,
  marketSession,
  marketExchange,
  notifications,
  asOf,
}: AppNavbarProps) {
  const { setMobileOpen } = useSidebar()

  return (
    <header
      className={cn(
        "sticky top-0 z-20 flex h-[var(--navbar-height)] shrink-0 items-center gap-3",
        "border-b border-line bg-canvas/85 px-4 backdrop-blur-md md:px-6"
      )}
    >
      <IconButton
        aria-label="Open navigation"
        size="s"
        variant="ghost"
        className="lg:hidden"
        onClick={() => setMobileOpen(true)}
      >
        <Menu aria-hidden />
      </IconButton>

      <Breadcrumbs />

      <div className="ml-auto flex shrink-0 items-center gap-2">
        <SearchInput
          aria-label="Search markets, assets and decisions"
          placeholder="Search…"
          shortcut="⌘K"
          inputSize="s"
          containerClassName="hidden w-64 xl:flex"
        />

        <div className="hidden items-center gap-3 lg:flex">
          <MarketStatus session={marketSession} exchange={marketExchange} />
          <Separator orientation="vertical" className="h-4" />
          <AgentStatus state={agentState} detail={agentModel} />
          <Separator orientation="vertical" className="h-4" />
        </div>

        <Badge tone="warning" className="hidden sm:inline-flex">
          Paper
        </Badge>

        <QuickActionsMenu />
        <NotificationsMenu notifications={notifications} asOf={asOf} />
      </div>
    </header>
  )
}

export { AppNavbar }
