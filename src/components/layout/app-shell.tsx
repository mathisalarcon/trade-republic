import { AppNavbar, type NavbarNotification } from "@/components/layout/app-navbar"
import { AppSidebar } from "@/components/layout/app-sidebar"
import { TooltipProvider } from "@/components/ui/tooltip"
import { SidebarInitScript, SidebarProvider } from "@/hooks/use-sidebar"
import { DEMO_ACTIVITY, DEMO_AGENT, DEMO_AS_OF, DEMO_MARKETS } from "@/lib/mocks"
import { cn } from "@/lib/utils"

/**
 * App Shell — sidebar, barre supérieure, zone principale.
 *
 * Toutes les pages de l’application passent par ce composant : il porte les
 * contraintes de largeur, les espacements et le comportement responsive, de
 * sorte qu’une nouvelle page n’ait plus qu’à rendre son contenu.
 *
 * Le défilement est celui de la page : seules la sidebar (zone interne) et
 * la barre supérieure (collante) s’en affranchissent.
 */

/** L’état affiché dans la barre viendra d’une API ; la forme ne changera pas. */
const NOTIFICATIONS: NavbarNotification[] = DEMO_ACTIVITY.slice(0, 4).map((event) => ({
  id: event.id,
  title: event.label,
  detail: event.detail,
  at: event.at,
}))

const PRIMARY_EXCHANGE = DEMO_MARKETS.indices[0]

type AppShellProps = {
  children: React.ReactNode
  /** Désactive la largeur maximale pour les écrans pleine largeur. */
  fluid?: boolean
}

function AppShell({ children, fluid = false }: AppShellProps) {
  return (
    <SidebarProvider>
      <SidebarInitScript />
      <TooltipProvider delay={300}>
        <div className="min-h-dvh bg-canvas">
          <AppSidebar />

          <div
            className={cn(
              "flex min-h-dvh flex-col lg:pl-[var(--sidebar-width)]",
              "transition-[padding] duration-(--duration-panel) ease-charte"
            )}
          >
            <AppNavbar
              agentState={DEMO_AGENT.state}
              agentModel={DEMO_AGENT.model}
              marketSession={PRIMARY_EXCHANGE.session}
              marketExchange={PRIMARY_EXCHANGE.exchange}
              notifications={NOTIFICATIONS}
              asOf={DEMO_AS_OF}
            />

            <main
              id="main"
              className={cn(
                "w-full flex-1 px-4 py-5 md:px-6 md:py-6",
                fluid ? "" : "mx-auto max-w-[1440px]"
              )}
            >
              {children}
            </main>
          </div>
        </div>
      </TooltipProvider>
    </SidebarProvider>
  )
}

export { AppShell }
