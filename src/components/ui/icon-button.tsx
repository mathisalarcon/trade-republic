import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * Icon button — même relief que `Button`, surface carrée.
 * Un `aria-label` est obligatoire : le bouton n’a pas de texte.
 */
const iconButtonSizes = cva("px-0", {
  variants: {
    size: {
      l: "size-12 [&_svg:not([class*='size-'])]:size-5",
      m: "size-10 [&_svg:not([class*='size-'])]:size-4.5",
      s: "size-8 [&_svg:not([class*='size-'])]:size-4",
    },
  },
  defaultVariants: { size: "m" },
})

type IconButtonProps = ButtonPrimitive.Props &
  Pick<VariantProps<typeof buttonVariants>, "variant"> &
  VariantProps<typeof iconButtonSizes> & {
    "aria-label": string
  }

function IconButton({ className, variant = "ghost", size = "m", ...props }: IconButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="icon-button"
      className={cn(buttonVariants({ variant, size }), iconButtonSizes({ size }), className)}
      {...props}
    />
  )
}

export { IconButton }
