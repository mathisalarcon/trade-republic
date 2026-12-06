import { cn } from "@/lib/utils"

/**
 * 05 — Composants · Sparkline / Chart · Area
 *
 * Courbe de prix. Le tracé et le remplissage utilisent les tokens bull / bear,
 * le dégradé d’aire reprend `gradient/bull-area` et `gradient/bear-area`
 * (couleur 400 → 0 %).
 */
type SparklineProps = Omit<React.ComponentProps<"svg">, "points"> & {
  /** Série de valeurs brutes, dans l’ordre chronologique. */
  points: number[]
  trend?: "up" | "down"
  width?: number
  height?: number
  /** Remplit la zone sous la courbe (cartes, graphiques pleine largeur). */
  area?: boolean
}

function Sparkline({
  points,
  trend = "up",
  width = 72,
  height = 28,
  area = false,
  className,
  ...props
}: SparklineProps) {
  const id = `sparkline-${trend}`
  const stroke = trend === "up" ? "var(--color-text-bull)" : "var(--color-text-bear)"
  // gradient/bull-area · gradient/bear-area — couleur 400 → 0 %.
  const [fillFrom, fillTo] =
    trend === "up"
      ? ["rgb(22 199 132 / 0.45)", "rgb(22 199 132 / 0)"]
      : ["rgb(246 70 93 / 0.45)", "rgb(246 70 93 / 0)"]

  const min = Math.min(...points)
  const max = Math.max(...points)
  const span = max - min || 1
  const step = points.length > 1 ? width / (points.length - 1) : 0
  // 1,5 px de trait : on garde une marge d’un demi-trait en haut et en bas.
  const inset = 1.5

  const coords = points.map((value, index) => {
    const x = index * step
    const y = inset + (1 - (value - min) / span) * (height - inset * 2)
    return `${x.toFixed(2)},${y.toFixed(2)}`
  })

  const line = `M${coords.join(" L")}`
  const closed = `${line} L${width},${height} L0,${height} Z`

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      fill="none"
      // Le tracé s’étire avec le conteneur ; le trait reste à 1,5 px.
      preserveAspectRatio="none"
      role="presentation"
      className={cn("shrink-0", className)}
      {...props}
    >
      {area ? (
        <>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={fillFrom} />
              <stop offset="100%" stopColor={fillTo} />
            </linearGradient>
          </defs>
          <path d={closed} fill={`url(#${id})`} />
        </>
      ) : null}
      <path
        d={line}
        stroke={stroke}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

export { Sparkline }
