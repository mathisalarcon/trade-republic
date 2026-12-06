/**
 * Charte graphique — données de référence des sections documentaires.
 * Les valeurs vivent dans `globals.css` ; ce fichier ne sert qu’à afficher
 * la charte dans la page de référence (`/`).
 */

export type Ramp = {
  key: string
  name: string
  usage: string
  steps: { step: string; hex: string }[]
}

export const RAMPS: Ramp[] = [
  {
    key: "neutral",
    name: "Ink",
    usage: "Fonds, surfaces, texte",
    steps: [
      { step: "0", hex: "#FFFFFF" },
      { step: "25", hex: "#F7F8FA" },
      { step: "50", hex: "#F1F3F7" },
      { step: "100", hex: "#E6E9F0" },
      { step: "200", hex: "#D2D7E2" },
      { step: "300", hex: "#AEB5C5" },
      { step: "400", hex: "#858DA1" },
      { step: "500", hex: "#636B80" },
      { step: "600", hex: "#474E61" },
      { step: "700", hex: "#2E3444" },
      { step: "800", hex: "#1D2230" },
      { step: "850", hex: "#151924" },
      { step: "900", hex: "#10131C" },
      { step: "950", hex: "#0A0C12" },
      { step: "1000", hex: "#06070B" },
    ],
  },
  {
    key: "violet",
    name: "Violet Aurion",
    usage: "Marque, actions primaires",
    steps: [
      { step: "50", hex: "#F2EFFF" },
      { step: "100", hex: "#E4DEFF" },
      { step: "200", hex: "#C9BCFF" },
      { step: "300", hex: "#A994FF" },
      { step: "400", hex: "#8C6EFF" },
      { step: "500", hex: "#7352FF" },
      { step: "600", hex: "#5E3AF0" },
      { step: "700", hex: "#4B2BC7" },
      { step: "800", hex: "#3A2296" },
      { step: "900", hex: "#1E1450" },
    ],
  },
  {
    key: "cyan",
    name: "Cyan Neural",
    usage: "Intelligence artificielle",
    steps: [
      { step: "50", hex: "#E8FCFF" },
      { step: "100", hex: "#C6F6FD" },
      { step: "200", hex: "#8DEBFA" },
      { step: "300", hex: "#4FDDF4" },
      { step: "400", hex: "#22CCE8" },
      { step: "500", hex: "#06B0D0" },
      { step: "600", hex: "#058EAB" },
      { step: "700", hex: "#0A6F86" },
      { step: "800", hex: "#0E566A" },
      { step: "900", hex: "#0A2E3A" },
    ],
  },
  {
    key: "green",
    name: "Bull",
    usage: "Hausse, achat, profit",
    steps: [
      { step: "50", hex: "#E7FBF2" },
      { step: "100", hex: "#C3F4DD" },
      { step: "200", hex: "#86E8BC" },
      { step: "300", hex: "#45D899" },
      { step: "400", hex: "#16C784" },
      { step: "500", hex: "#0EA86E" },
      { step: "600", hex: "#0B8A5B" },
      { step: "700", hex: "#0B6C49" },
      { step: "800", hex: "#0A5038" },
      { step: "900", hex: "#08291D" },
    ],
  },
  {
    key: "red",
    name: "Bear",
    usage: "Baisse, vente, perte",
    steps: [
      { step: "50", hex: "#FFEDEE" },
      { step: "100", hex: "#FFD3D6" },
      { step: "200", hex: "#FFA6AD" },
      { step: "300", hex: "#FF7380" },
      { step: "400", hex: "#F6465D" },
      { step: "500", hex: "#E02F48" },
      { step: "600", hex: "#BD2139" },
      { step: "700", hex: "#951A2E" },
      { step: "800", hex: "#6E1523" },
      { step: "900", hex: "#3A0E15" },
    ],
  },
  {
    key: "amber",
    name: "Signal",
    usage: "Alertes, risque modéré",
    steps: [
      { step: "50", hex: "#FFF7E6" },
      { step: "100", hex: "#FFEAC0" },
      { step: "200", hex: "#FFD588" },
      { step: "300", hex: "#FFBE4D" },
      { step: "400", hex: "#F5A524" },
      { step: "500", hex: "#DB8B0B" },
      { step: "600", hex: "#B36F07" },
      { step: "700", hex: "#8A5409" },
      { step: "800", hex: "#633D0B" },
      { step: "900", hex: "#33210A" },
    ],
  },
]

/** Tokens sémantiques, groupés comme dans la section 02 du fichier Figma. */
export const SEMANTIC_GROUPS: { title: string; tokens: { token: string; dark: string; light: string }[] }[] = [
  {
    title: "Fonds",
    tokens: [
      { token: "bg/canvas", dark: "neutral/950", light: "neutral/25" },
      { token: "bg/surface", dark: "neutral/900", light: "neutral/0" },
      { token: "bg/surface-raised", dark: "neutral/850", light: "neutral/0" },
      { token: "bg/surface-sunken", dark: "neutral/1000", light: "neutral/50" },
      { token: "bg/subtle", dark: "neutral/800", light: "neutral/100" },
      { token: "bg/muted", dark: "neutral/700", light: "neutral/200" },
      { token: "bg/inverse", dark: "neutral/0", light: "neutral/950" },
      { token: "bg/brand", dark: "violet/500", light: "violet/600" },
      { token: "bg/brand-hover", dark: "violet/400", light: "violet/700" },
      { token: "bg/brand-subtle", dark: "violet/900", light: "violet/50" },
      { token: "bg/ai", dark: "cyan/400", light: "cyan/500" },
      { token: "bg/ai-subtle", dark: "cyan/900", light: "cyan/50" },
      { token: "bg/bull", dark: "green/400", light: "green/500" },
      { token: "bg/bull-subtle", dark: "green/900", light: "green/50" },
      { token: "bg/bear", dark: "red/400", light: "red/500" },
      { token: "bg/bear-subtle", dark: "red/900", light: "red/50" },
      { token: "bg/warning", dark: "amber/400", light: "amber/400" },
      { token: "bg/warning-subtle", dark: "amber/900", light: "amber/50" },
    ],
  },
  {
    title: "Texte",
    tokens: [
      { token: "text/primary", dark: "neutral/25", light: "neutral/950" },
      { token: "text/secondary", dark: "neutral/300", light: "neutral/600" },
      { token: "text/tertiary", dark: "neutral/500", light: "neutral/400" },
      { token: "text/disabled", dark: "neutral/600", light: "neutral/300" },
      { token: "text/on-brand", dark: "neutral/0", light: "neutral/0" },
      { token: "text/inverse", dark: "neutral/950", light: "neutral/0" },
      { token: "text/brand", dark: "violet/300", light: "violet/600" },
      { token: "text/ai", dark: "cyan/300", light: "cyan/700" },
      { token: "text/bull", dark: "green/400", light: "green/600" },
      { token: "text/bear", dark: "red/400", light: "red/600" },
      { token: "text/warning", dark: "amber/400", light: "amber/700" },
    ],
  },
  {
    title: "Bordures",
    tokens: [
      { token: "border/default", dark: "neutral/800", light: "neutral/100" },
      { token: "border/strong", dark: "neutral/700", light: "neutral/200" },
      { token: "border/focus", dark: "violet/400", light: "violet/500" },
      { token: "border/ai", dark: "cyan/400", light: "cyan/500" },
      { token: "border/bull", dark: "green/400", light: "green/500" },
      { token: "border/bear", dark: "red/400", light: "red/500" },
    ],
  },
  {
    title: "Icônes & graphiques",
    tokens: [
      { token: "icon/primary", dark: "neutral/25", light: "neutral/950" },
      { token: "icon/secondary", dark: "neutral/400", light: "neutral/500" },
      { token: "icon/brand", dark: "violet/400", light: "violet/600" },
      { token: "icon/ai", dark: "cyan/400", light: "cyan/600" },
      { token: "icon/bull", dark: "green/400", light: "green/500" },
      { token: "icon/bear", dark: "red/400", light: "red/500" },
      { token: "chart/grid", dark: "neutral/850", light: "neutral/100" },
      { token: "chart/crosshair", dark: "neutral/600", light: "neutral/300" },
    ],
  },
]

export const GRADIENTS = [
  {
    token: "gradient/ai",
    title: "IA — violet 500 → cyan 400",
    usage: "Réservé aux éléments générés par l’IA : signaux, badges, CTA « Lancer le bot ».",
    className: "gradient-ai",
  },
  {
    token: "gradient/brand",
    title: "Marque — violet 600 → violet 400",
    usage: "Logo, illustrations, en-têtes marketing.",
    className: "gradient-brand",
  },
  {
    token: "gradient/bull-area",
    title: "Bull area — green 400 → 0 %",
    usage: "Remplissage sous la courbe d’un graphique haussier.",
    className: "gradient-bull-area",
  },
  {
    token: "gradient/bear-area",
    title: "Bear area — red 400 → 0 %",
    usage: "Remplissage sous la courbe d’un graphique baissier.",
    className: "gradient-bear-area",
  },
]

export const TYPE_SCALE = [
  { token: "Display/XL", sample: "+24,8 % ce mois", spec: "Space Grotesk Bold · 64/68 · −2,5 %", className: "type-display-xl" },
  { token: "Display/L", sample: "Votre bot travaille.", spec: "Space Grotesk Bold · 48/52 · −2 %", className: "type-display-l" },
  { token: "Heading/H1", sample: "Portefeuille", spec: "Space Grotesk Medium · 32/40 · −1 %", className: "type-h1" },
  { token: "Heading/H2", sample: "Signaux IA du jour", spec: "Space Grotesk Medium · 24/32 · −0,5 %", className: "type-h2" },
  { token: "Heading/H3", sample: "Stratégie Momentum v2", spec: "Inter Semi Bold · 18/26 · −0,5 %", className: "type-h3" },
  { token: "Body/L", sample: "Le modèle a détecté une cassure haussière sur BTC/USDT.", spec: "Inter Regular · 16/24", className: "type-body-l" },
  { token: "Body/M", sample: "Prochain rééquilibrage automatique dans 2 h 14 min.", spec: "Inter Regular · 14/20", className: "type-body-m" },
  { token: "Body/S", sample: "Les performances passées ne préjugent pas des performances futures.", spec: "Inter Regular · 12/16", className: "type-body-s" },
  { token: "Label/L", sample: "Lancer le bot", spec: "Inter Semi Bold · 16/24", className: "type-label-l" },
  { token: "Label/M", sample: "Acheter BTC", spec: "Inter Medium · 14/20", className: "type-label-m" },
  { token: "Label/S", sample: "Stop-loss", spec: "Inter Medium · 12/16", className: "type-label-s" },
  { token: "Overline", sample: "Confiance du modèle", spec: "Inter Semi Bold · 11/16 · +8 % · CAPS", className: "type-overline" },
  { token: "Data/XL", sample: "$128 450,32", spec: "JetBrains Mono Medium · 36/40 · −3 %", className: "type-data-xl" },
  { token: "Data/L", sample: "67 412,50", spec: "JetBrains Mono Medium · 22/28 · −2 %", className: "type-data-l" },
  { token: "Data/M", sample: "+2,34 %", spec: "JetBrains Mono Medium · 14/20 · −1 %", className: "type-data-m" },
  { token: "Data/S", sample: "0,004210 BTC", spec: "JetBrains Mono Regular · 12/16", className: "type-data-s" },
]

export const SPACES = [2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80]

export const RADII = [
  { token: "radius/xs", usage: "Tags, checkbox", className: "rounded-xs" },
  { token: "radius/sm", usage: "Badges, inputs S", className: "rounded-sm" },
  { token: "radius/md", usage: "Boutons, inputs", className: "rounded-md" },
  { token: "radius/lg", usage: "Cartes, menus", className: "rounded-lg" },
  { token: "radius/xl", usage: "Panneaux, modales", className: "rounded-xl" },
  { token: "radius/2xl", usage: "Bottom sheets", className: "rounded-2xl" },
  { token: "radius/full", usage: "Pills, avatars", className: "rounded-full" },
]

export const ELEVATIONS = [
  { token: "Elevation/1", usage: "Cartes, rangées", className: "shadow-e1" },
  { token: "Elevation/2", usage: "Dropdowns, tooltips", className: "shadow-e2" },
  { token: "Elevation/3", usage: "Modales, sheets", className: "shadow-e3" },
]

export const GLOWS = [
  { token: "Glow/Brand", usage: "CTA principal actif", className: "border-line-focus shadow-glow-brand" },
  { token: "Glow/AI", usage: "Élément piloté par l’IA", className: "border-line-ai shadow-glow-ai" },
  { token: "Focus/Ring", usage: "Focus clavier", className: "border-line-focus shadow-focus" },
]

export const BREAKPOINTS = [
  { name: "Mobile · 375 px", spec: "4 col · marge 16 · gouttière 12", columns: 4 },
  { name: "Tablette · 768 px", spec: "8 col · marge 24 · gouttière 16", columns: 8 },
  { name: "Desktop · 1440 px", spec: "12 col · marge 32 · gouttière 24", columns: 12 },
]

/** Séries de démonstration pour les courbes. */
export const BTC_HISTORY = [
  62, 61, 63, 66, 64, 67, 65, 69, 72, 70, 74, 78, 76, 80, 84, 82, 87, 91, 89, 95,
]
export const ETH_HISTORY = [
  88, 90, 86, 84, 87, 82, 79, 81, 76, 74, 77, 71, 68, 70, 64, 61, 63, 58, 55, 52,
]
export const EQUITY_HISTORY = [
  40, 42, 41, 46, 44, 50, 54, 51, 58, 62, 59, 66, 70, 68, 75, 79, 77, 84, 88, 92,
]
export const PORTFOLIO_HISTORY = [
  30, 34, 32, 38, 41, 37, 45, 49, 46, 53, 58, 55, 62, 60, 68, 72, 70, 78, 83, 88,
]
