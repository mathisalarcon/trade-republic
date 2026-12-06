import { AppShell } from "@/components/layout/app-shell"

/**
 * Layout applicatif.
 *
 * Toutes les pages du groupe `(app)` héritent de la sidebar, de la barre
 * supérieure et des contraintes de largeur : aucune page n’a à les redéclarer.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>
}
