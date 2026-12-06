import { Badge } from "@/components/ui/badge"
import type { OrderStatus } from "@/types/finance"

/**
 * Statut d’un ordre transmis au broker interne.
 */
const STATUS_META: Record<OrderStatus, { label: string; tone: "bull" | "warning" | "neutral" | "bear" }> = {
  filled: { label: "Filled", tone: "bull" },
  partial: { label: "Partial", tone: "warning" },
  pending: { label: "Pending", tone: "warning" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  rejected: { label: "Rejected", tone: "bear" },
}

type OrderStatusBadgeProps = Omit<React.ComponentProps<typeof Badge>, "tone" | "children"> & {
  status: OrderStatus
}

function OrderStatusBadge({ status, ...props }: OrderStatusBadgeProps) {
  const { label, tone } = STATUS_META[status]
  return (
    <Badge tone={tone} {...props}>
      {label}
    </Badge>
  )
}

export { OrderStatusBadge, STATUS_META }
