import Link from "next/link"
import { notFound } from "next/navigation"
import { Construction } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { PageHeader } from "@/components/shared/page-header"
import { NAV_ITEMS, findNavGroup, findNavItem } from "@/config/navigation"

/**
 * Écrans annoncés par la navigation mais pas encore implémentés.
 *
 * La liste des routes vient de la configuration de navigation : elles sont
 * pré-rendues statiquement. Toute autre URL est rendue à la demande et tombe
 * sur le `notFound()` ci-dessous. (`dynamicParams` n’existe pas avec Cache
 * Components : c’est la garde qui fait le 404.)
 */
export function generateStaticParams() {
  return NAV_ITEMS.filter((item) => !item.implemented).map((item) => ({
    slug: item.href.replace(/^\//, "").split("/"),
  }))
}

export default async function UpcomingScreenPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params
  const pathname = `/${slug.join("/")}`
  const item = findNavItem(pathname)

  if (!item || item.implemented) notFound()

  const group = findNavGroup(pathname)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={item.label}
        description={group ? `${group.label} — screen not implemented yet.` : undefined}
      />
      <EmptyState
        icon={Construction}
        title="This screen is not built yet"
        description="The navigation, the design system and the data layer are in place. Only the dashboard is implemented for now."
        action={
          <Link href="/dashboard" className={buttonVariants({ variant: "secondary", size: "s" })}>
            Back to dashboard
          </Link>
        }
        className="py-16"
      />
    </div>
  )
}
