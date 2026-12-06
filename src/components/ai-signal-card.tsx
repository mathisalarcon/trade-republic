import { Sparkle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardOverline } from "@/components/ui/card"
import { cn } from "@/lib/utils"

/**
 * 05 — Composants · AI Signal card
 *
 * Carte de signal généré par l’IA : direction, confiance, niveaux
 * d’entrée / objectif / stop et actions.
 */
type AiSignalCardProps = Omit<React.ComponentProps<typeof Card>, "accent"> & {
  pair: string
  direction: "long" | "short"
  /** Horodatage relatif déjà formaté. Ex. `il y a 2 min`. */
  timestamp: string
  rationale: string
  /** Confiance du modèle, de 0 à 100. */
  confidence: number
  entry: string
  target: string
  stop: string
}

function Level({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-md bg-sunken px-3 py-2.5">
      <span className="type-body-s truncate text-ink-tertiary">{label}</span>
      <span className={cn("type-data-m truncate", className)}>{value}</span>
    </div>
  )
}

function AiSignalCard({
  className,
  pair,
  direction,
  timestamp,
  rationale,
  confidence,
  entry,
  target,
  stop,
  ...props
}: AiSignalCardProps) {
  return (
    <Card accent="ai" className={cn("w-90", className)} {...props}>
      <CardHeader>
        <Badge tone="ai">Signal IA</Badge>
        <span className="type-body-s text-ink-tertiary">{timestamp}</span>
      </CardHeader>

      <div className="flex items-center gap-2.5">
        <h3 className="type-h2 text-ink">{pair}</h3>
        <Badge tone={direction === "long" ? "bull" : "bear"}>
          {direction === "long" ? "Long" : "Short"}
        </Badge>
      </div>

      <p className="type-body-m text-ink-secondary">{rationale}</p>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <CardOverline>Confiance du modèle</CardOverline>
          <span className="type-data-m text-ink-ai">{confidence} %</span>
        </div>
        <div
          role="meter"
          aria-valuenow={confidence}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Confiance du modèle"
          className="h-1.5 w-full overflow-hidden rounded-[3px] bg-subtle"
        >
          {/* Dégradé IA : réservé aux éléments générés par l’IA. */}
          <div className="gradient-ai h-full rounded-[3px]" style={{ width: `${confidence}%` }} />
        </div>
      </div>

      <div className="flex gap-2">
        <Level label="Entrée" value={entry} className="text-ink" />
        <Level label="Objectif" value={target} className="text-ink-bull" />
        <Level label="Stop" value={stop} className="text-ink-bear" />
      </div>

      <div className="flex gap-2">
        <Button variant="ai" size="m" className="flex-1">
          <Sparkle />
          Exécuter le signal
        </Button>
        <Button variant="secondary" size="m">
          Ignorer
        </Button>
      </div>
    </Card>
  )
}

export { AiSignalCard }
