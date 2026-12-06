import {
  Activity,
  ArrowLeftRight,
  Bot,
  Brain,
  ChartColumn,
  ChartLine,
  Filter,
  GitBranch,
  LayoutDashboard,
  Layers,
  Newspaper,
  ScrollText,
  Settings,
  Star,
  Target,
  Wallet,
  Wrench,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"

/**
 * Navigation de l’application — source unique.
 *
 * La sidebar, le fil d’Ariane et la page de remplacement des routes à venir
 * lisent tous cette configuration : un écran ajouté ici apparaît partout.
 */

export type NavItem = {
  label: string
  href: string
  icon: LucideIcon
  /** Libellé affiché dans le fil d’Ariane si différent. */
  breadcrumb?: string
  /** `false` tant que l’écran n’est pas implémenté. */
  implemented?: boolean
}

export type NavGroup = {
  id: string
  label: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, implemented: true },
      { label: "Portfolio", href: "/portfolio", icon: Wallet },
      { label: "Positions", href: "/positions", icon: Layers },
      { label: "Orders", href: "/orders", icon: ScrollText },
      { label: "Transactions", href: "/transactions", icon: ArrowLeftRight },
    ],
  },
  {
    id: "market-intelligence",
    label: "Market Intelligence",
    items: [
      { label: "Markets", href: "/markets", icon: ChartLine },
      { label: "Screener", href: "/screener", icon: Filter },
      { label: "Watchlist", href: "/watchlist", icon: Star },
      { label: "News", href: "/news", icon: Newspaper },
    ],
  },
  {
    id: "artificial-intelligence",
    label: "Artificial Intelligence",
    items: [
      { label: "AI Agent", href: "/agent", icon: Bot },
      { label: "Activity", href: "/activity", icon: Activity },
      { label: "Decisions", href: "/decisions", icon: GitBranch },
      { label: "Strategies", href: "/strategies", icon: Target },
      { label: "Tools", href: "/tools", icon: Wrench },
      { label: "Memory", href: "/memory", icon: Brain },
    ],
  },
  {
    id: "system",
    label: "System",
    items: [
      { label: "Analytics", href: "/analytics", icon: ChartColumn },
      { label: "Logs", href: "/logs", icon: ScrollText },
      { label: "Settings", href: "/settings", icon: Settings },
    ],
  },
]

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items)

/** Entrée correspondant à une route, pour le fil d’Ariane et le titre. */
export function findNavItem(pathname: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => item.href === pathname)
}

/** Groupe auquel appartient une route. */
export function findNavGroup(pathname: string): NavGroup | undefined {
  return NAV_GROUPS.find((group) => group.items.some((item) => item.href === pathname))
}

/**
 * Entrée active : correspondance exacte, ou préfixe pour les sous-routes
 * (`/positions/NVDA` active `Positions`).
 */
export function isNavItemActive(item: NavItem, pathname: string): boolean {
  return pathname === item.href || pathname.startsWith(`${item.href}/`)
}
