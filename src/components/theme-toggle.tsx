"use client"

import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/**
 * Bascule light / dark. Les deux icônes sont montées en permanence et
 * permutent par transform : pas de saut de layout, pas de mismatch
 * d’hydratation (le thème résolu n’est connu qu’au montage).
 */
function ThemeToggle({ className, ...props }: React.ComponentProps<typeof Button>) {
  const { resolvedTheme, setTheme } = useTheme()

  return (
    <Button
      variant="secondary"
      size="m"
      aria-label="Changer de thème"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      className={cn("w-10 px-0", className)}
      {...props}
    >
      <span className="relative inline-flex size-4 items-center justify-center">
        <Sun
          className="absolute transition-all duration-(--duration-transition) ease-charte rotate-0 scale-100 dark:-rotate-90 dark:scale-0"
          aria-hidden
        />
        <Moon
          className="absolute transition-all duration-(--duration-transition) ease-charte rotate-90 scale-0 dark:rotate-0 dark:scale-100"
          aria-hidden
        />
      </span>
    </Button>
  )
}

export { ThemeToggle }
