import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

/**
 * 05 — Composants · Button
 *
 * Bouton d’action en relief : dégradé de lumière + reflet haut + arête basse
 * + ombre colorée. Primary = action principale, Buy/Sell = ordres (avec
 * confirmation), AI = actions IA (dégradé réservé), Ghost = action tertiaire
 * volontairement plate.
 *
 * États (120 ms, ease charte) :
 * — hover   : le bouton décolle de 1 px, l’ombre s’ouvre, la surface s’éclaire ;
 * — active  : il s’enfonce de 1 px, l’ombre portée devient interne ;
 * — focus   : anneau de 3 px à la couleur de l’action (clavier uniquement) ;
 * — disabled: plat, sans relief, à 50 % d’opacité.
 */
const buttonVariants = cva(
  [
    "relative isolate inline-flex shrink-0 items-center justify-center gap-2",
    "border border-transparent whitespace-nowrap select-none",
    "transition-[transform,box-shadow,background-color,border-color,color,filter]",
    "duration-(--duration-micro) ease-charte",
    // L’anneau de focus passe au-dessus des boutons voisins d’un groupe.
    "outline-none focus-visible:z-10",
    "disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none",
    "disabled:translate-y-0 disabled:brightness-100 disabled:after:shadow-none",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0",
    // Reflet haut + arête basse, posés par-dessus la surface.
    "after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit]",
    "after:transition-shadow after:duration-(--duration-micro) after:ease-charte",
  ],
  {
    variants: {
      variant: {
        primary: [
          "bg-[var(--color-action-primary)] bg-[image:var(--gradient-button-sheen)] text-on-brand",
          "shadow-button-primary",
          "after:shadow-[inset_0_1px_0_0_rgb(255_255_255/0.16),inset_0_-1px_0_0_rgb(5_8_15/0.12)]",
          "hover:-translate-y-px hover:brightness-110 hover:shadow-button-primary-hover",
          "focus-visible:ring-[3px] focus-visible:ring-ring/50",
          "active:translate-y-px active:brightness-95 active:shadow-button-pressed",
          "active:after:shadow-none",
        ],
        secondary: [
          "border-line-strong bg-[var(--color-action-secondary)] bg-[image:var(--gradient-button-sheen-subtle)] text-ink",
          "shadow-button-secondary",
          "after:shadow-[inset_0_1px_0_0_rgb(255_255_255/0.06),inset_0_-1px_0_0_rgb(5_8_15/0.08)]",
          "hover:-translate-y-px hover:bg-subtle hover:shadow-button-secondary-hover",
          "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-line-focus",
          "active:translate-y-px active:bg-muted active:shadow-button-pressed-subtle",
          "active:after:shadow-none",
        ],
        ghost: [
          // Volontairement plate : le retour se joue sur la surface, pas le relief.
          "text-ink after:shadow-none",
          "hover:bg-subtle",
          "focus-visible:ring-[3px] focus-visible:ring-ring/50",
          "active:scale-[0.97] active:bg-muted",
        ],
        buy: [
          "bg-[var(--color-action-buy)] bg-[image:var(--gradient-button-sheen)] text-on-brand",
          "shadow-button-buy",
          "after:shadow-[inset_0_1px_0_0_rgb(255_255_255/0.16),inset_0_-1px_0_0_rgb(5_8_15/0.12)]",
          "hover:-translate-y-px hover:brightness-110 hover:shadow-button-buy-hover",
          "focus-visible:ring-[3px] focus-visible:ring-bull/50",
          "active:translate-y-px active:brightness-95 active:shadow-button-pressed",
          "active:after:shadow-none",
        ],
        sell: [
          "bg-[var(--color-action-sell)] bg-[image:var(--gradient-button-sheen)] text-on-brand",
          "shadow-button-sell",
          "after:shadow-[inset_0_1px_0_0_rgb(255_255_255/0.16),inset_0_-1px_0_0_rgb(5_8_15/0.12)]",
          "hover:-translate-y-px hover:brightness-110 hover:shadow-button-sell-hover",
          "focus-visible:ring-[3px] focus-visible:ring-bear/50",
          "active:translate-y-px active:brightness-95 active:shadow-button-pressed",
          "active:after:shadow-none",
        ],
        // Dégradé IA réservé aux actions pilotées par l’IA.
        ai: [
          "bg-[image:var(--gradient-button-sheen),linear-gradient(90deg,var(--color-action-ai-from)_0%,var(--color-action-ai-to)_100%)] text-on-brand",
          "shadow-button-ai",
          "after:shadow-[inset_0_1px_0_0_rgb(255_255_255/0.16),inset_0_-1px_0_0_rgb(5_8_15/0.12)]",
          "hover:-translate-y-px hover:brightness-110 hover:shadow-button-ai-hover",
          "focus-visible:ring-[3px] focus-visible:ring-ring/50",
          "active:translate-y-px active:brightness-95 active:shadow-button-pressed",
          "active:after:shadow-none",
        ],
      },
      size: {
        l: "type-label-l h-12 rounded-md px-5 [&_svg:not([class*='size-'])]:size-[18px]",
        m: "type-label-m h-10 rounded-md px-4 [&_svg:not([class*='size-'])]:size-4",
        s: "type-label-s h-8 rounded-sm px-3 [&_svg:not([class*='size-'])]:size-3.5",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "m",
    },
  }
)

function Button({
  className,
  variant,
  size,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
