"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { IconButton } from "@/components/ui/icon-button"
import { cn } from "@/lib/utils"

/**
 * Carousel — rail horizontal qui ne devient un carrousel que s’il déborde.
 *
 * Les éléments gardent une largeur minimale et se partagent la place
 * disponible : tant que tout tient, c’est une rangée ordinaire, sans flèches
 * ni dégradés. Dès que le contenu dépasse, le rail défile par pages alignées
 * sur les cartes et les contrôles apparaissent. Une seule mise en page pour
 * les deux cas, donc aucun saut à la frontière.
 */

type CarouselContextValue = {
  trackRef: React.RefObject<HTMLDivElement | null>
  /** Le contenu dépasse la largeur visible. */
  overflowing: boolean
  atStart: boolean
  atEnd: boolean
  scrollByPage: (direction: -1 | 1) => void
}

const CarouselContext = React.createContext<CarouselContextValue | null>(null)

function useCarousel(component: string): CarouselContextValue {
  const context = React.useContext(CarouselContext)
  if (!context) throw new Error(`${component} doit être utilisé dans <Carousel>.`)
  return context
}

/** Pas de défilement : largeur d’un élément, gouttière comprise. */
function stepOf(track: HTMLDivElement): { step: number; gap: number } {
  const first = track.firstElementChild as HTMLElement | null
  const gap = Number.parseFloat(window.getComputedStyle(track).columnGap) || 0
  return { step: first ? first.offsetWidth + gap : track.clientWidth, gap }
}

function Carousel({ className, children, ...props }: React.ComponentProps<"div">) {
  const trackRef = React.useRef<HTMLDivElement>(null)
  const [metrics, setMetrics] = React.useState({
    overflowing: false,
    atStart: true,
    atEnd: true,
  })

  React.useEffect(() => {
    const track = trackRef.current
    if (!track) return

    const measure = () => {
      const max = track.scrollWidth - track.clientWidth
      setMetrics({
        // Un pixel de tolérance : les largeurs fractionnaires ne doivent pas
        // faire apparaître des flèches sur une rangée qui tient déjà.
        overflowing: max > 1,
        atStart: track.scrollLeft <= 1,
        atEnd: track.scrollLeft >= max - 1,
      })
    }

    measure()
    track.addEventListener("scroll", measure, { passive: true })

    // Le rail change de largeur avec la fenêtre, mais aussi quand le contenu
    // des cartes grandit — d’où l’observation du rail et de ses enfants.
    const observer = new ResizeObserver(measure)
    observer.observe(track)
    for (const child of track.children) observer.observe(child)

    return () => {
      track.removeEventListener("scroll", measure)
      observer.disconnect()
    }
  }, [children])

  const scrollByPage = React.useCallback((direction: -1 | 1) => {
    const track = trackRef.current
    if (!track) return

    const { step, gap } = stepOf(track)
    const perPage = Math.max(1, Math.floor((track.clientWidth + gap) / step))
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches

    track.scrollBy({ left: direction * step * perPage, behavior: reduced ? "auto" : "smooth" })
  }, [])

  const value = React.useMemo<CarouselContextValue>(
    () => ({ trackRef, ...metrics, scrollByPage }),
    [metrics, scrollByPage]
  )

  return (
    <CarouselContext.Provider value={value}>
      <div
        data-slot="carousel"
        className={cn("flex min-w-0 flex-col gap-4", className)}
        {...props}
      >
        {children}
      </div>
    </CarouselContext.Provider>
  )
}

type CarouselTrackProps = React.ComponentProps<"div"> & {
  /** Nom du rail, annoncé quand il devient une région défilante. */
  label: string
  /** Couleur de fond des dégradés de bord. Celle de la surface portante. */
  fade?: "canvas" | "surface"
}

function CarouselTrack({ className, label, fade = "canvas", children, ...props }: CarouselTrackProps) {
  const { trackRef, overflowing, atStart, atEnd } = useCarousel("CarouselTrack")
  const edge = fade === "surface" ? "from-surface" : "from-canvas"

  return (
    <div data-slot="carousel-viewport" className="relative min-w-0">
      <div
        ref={trackRef}
        data-slot="carousel-track"
        // Région défilante : focalisable au clavier, donc nommée.
        {...(overflowing ? { role: "group", tabIndex: 0, "aria-label": label } : {})}
        className={cn(
          "flex min-w-0 snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain",
          "scroll-smooth [-ms-overflow-style:none] [scrollbar-width:none]",
          "[&::-webkit-scrollbar]:hidden",
          "rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-line-focus",
          className
        )}
        {...props}
      >
        {children}
      </div>

      {/* Les dégradés signalent le hors-champ ; ils ne doivent pas intercepter
          le pointeur ni s’afficher quand la rangée tient entière. */}
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r to-transparent",
          "transition-opacity duration-(--duration-transition) ease-charte",
          edge,
          overflowing && !atStart ? "opacity-100" : "opacity-0"
        )}
      />
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l to-transparent",
          "transition-opacity duration-(--duration-transition) ease-charte",
          edge,
          overflowing && !atEnd ? "opacity-100" : "opacity-0"
        )}
      />
    </div>
  )
}

type CarouselItemProps = React.ComponentProps<"div"> & {
  /** Largeur minimale avant que le rail ne se mette à défiler. */
  minWidth?: string
}

function CarouselItem({ className, minWidth = "13rem", style, ...props }: CarouselItemProps) {
  return (
    <div
      data-slot="carousel-item"
      // `flex-1` partage la place tant qu’elle suffit, `min-width` déclenche
      // le débordement ensuite : c’est lui qui décide du basculement.
      className={cn("flex-1 snap-start", className)}
      style={{ minWidth, ...style }}
      {...props}
    />
  )
}

/** Flèches de navigation. Rien n’est rendu tant que le rail ne déborde pas. */
function CarouselControls({ className, ...props }: Omit<React.ComponentProps<"div">, "children">) {
  const { overflowing, atStart, atEnd, scrollByPage } = useCarousel("CarouselControls")
  if (!overflowing) return null

  return (
    <div
      data-slot="carousel-controls"
      className={cn("flex items-center gap-1", className)}
      {...props}
    >
      <IconButton
        size="s"
        aria-label="Previous metrics"
        disabled={atStart}
        onClick={() => scrollByPage(-1)}
      >
        <ChevronLeft aria-hidden />
      </IconButton>
      <IconButton
        size="s"
        aria-label="Next metrics"
        disabled={atEnd}
        onClick={() => scrollByPage(1)}
      >
        <ChevronRight aria-hidden />
      </IconButton>
    </div>
  )
}

export { Carousel, CarouselTrack, CarouselItem, CarouselControls }
