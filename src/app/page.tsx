import { ComponentShowcase } from "@/components/charte/component-showcase"
import {
  BREAKPOINTS,
  ELEVATIONS,
  GLOWS,
  GRADIENTS,
  RADII,
  RAMPS,
  SEMANTIC_GROUPS,
  SPACES,
  TYPE_SCALE,
} from "@/lib/charte"
import { cn } from "@/lib/utils"

const FAMILIES = [
  {
    role: "Display & titres",
    token: "font-display",
    sample: "Aa",
    name: "Space Grotesk",
    weights: "Regular · Medium · Bold",
    className: "font-display",
  },
  {
    role: "Interface & texte courant",
    token: "font-sans",
    sample: "Aa",
    name: "Inter",
    weights: "Regular · Medium · Semi Bold",
    className: "font-sans",
  },
  {
    role: "Prix, quantités, données",
    token: "font-mono",
    sample: "0.42",
    name: "JetBrains Mono",
    weights: "Regular · Medium · Bold — tabular nums",
    className: "font-mono",
  },
]

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789 $€%+−.,"

function Section({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string
  title: string
  intro: string
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-8 border-t border-line pt-16">
      <header className="flex max-w-3xl flex-col gap-3">
        <p className="type-overline text-ink-brand">{eyebrow}</p>
        <h2 className="type-h1 text-ink">{title}</h2>
        <p className="type-body-m text-ink-secondary">{intro}</p>
      </header>
      {children}
    </section>
  )
}

function Panel({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-5 rounded-xl border border-line bg-surface p-7", className)}>
      <h3 className="type-h3 text-ink">{title}</h3>
      {children}
    </div>
  )
}

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-16 px-8 py-20">
      <header className="flex max-w-3xl flex-col gap-4">
        <p className="type-overline text-ink-brand">Charte graphique</p>
        <h1 className="type-display-l text-ink">
          <span className="text-gradient-ai">Trade Republic</span> — système de design
        </h1>
        <p className="type-body-l text-ink-secondary">
          Tous les tokens de la charte vivent dans <code className="type-data-s">globals.css</code> et
          tous les composants dans <code className="type-data-s">src/components</code>. Dark est le
          thème par défaut.
        </p>
      </header>

      {/* ---------------------------------------------------------------- 01 */}
      <Section
        eyebrow="01 — Couleurs"
        title="Palette primitive"
        intro="Les valeurs brutes. Elles ne sont jamais utilisées directement dans les écrans : on passe toujours par les tokens sémantiques (section 02), qui changent selon le thème."
      >
        <div className="flex flex-col gap-8">
          {RAMPS.map((ramp) => (
            <div key={ramp.key} className="flex flex-col gap-3 md:flex-row md:gap-8">
              <div className="flex w-44 shrink-0 flex-col gap-1">
                <span className="type-h3 text-ink">{ramp.name}</span>
                <span className="type-body-s text-ink-tertiary">{ramp.usage}</span>
              </div>
              <div className="flex min-w-0 flex-1 gap-1.5">
                {ramp.steps.map(({ step, hex }) => (
                  <div key={step} className="flex min-w-0 flex-1 flex-col gap-2">
                    <div
                      className="h-18 w-full rounded-sm border border-line"
                      style={{ backgroundColor: hex }}
                    />
                    <span className="type-data-s truncate text-ink">{step}</span>
                    <span className="type-data-s truncate text-ink-tertiary">{hex}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* ---------------------------------------------------------------- 02 */}
      <Section
        eyebrow="02 — Tokens"
        title="Couleurs sémantiques"
        intro="Chaque token porte une intention (fond, texte, bordure, signal de marché). Il pointe vers une primitive différente en Dark et en Light : les composants ne changent jamais, seul le mode bascule."
      >
        <div className="grid gap-5 lg:grid-cols-2">
          {(["dark", "light"] as const).map((mode) => (
            <div
              key={mode}
              className={cn(
                "flex flex-col gap-6 rounded-xl border border-line bg-canvas p-7",
                mode
              )}
            >
              <div className="flex flex-col gap-1">
                <span className="type-h2 text-ink">{mode === "dark" ? "Dark" : "Light"}</span>
                <span className="type-body-s text-ink-tertiary">
                  {mode === "dark"
                    ? "Thème par défaut — sessions longues, salles de marché"
                    : "Thème clair — usage diurne & mobile en extérieur"}
                </span>
              </div>
              {SEMANTIC_GROUPS.map((group) => (
                <div key={group.title} className="flex flex-col gap-3">
                  <h4 className="type-label-m text-ink-secondary">{group.title}</h4>
                  <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
                    {group.tokens.map(({ token, dark, light }) => {
                      const [ramp, step] = (mode === "dark" ? dark : light).split("/")
                      return (
                        <div key={token} className="flex items-center gap-2.5">
                          <span
                            className="size-8 shrink-0 rounded-sm border border-line"
                            style={{ backgroundColor: `var(--color-${ramp}-${step})` }}
                          />
                          <span className="flex min-w-0 flex-col">
                            <span className="type-data-s truncate text-ink">{token}</span>
                            <span className="type-data-s truncate text-ink-tertiary">
                              → {mode === "dark" ? dark : light}
                            </span>
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-4">
          <h3 className="type-h2 text-ink">Dégradés</h3>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            {GRADIENTS.map(({ token, title, usage, className }) => (
              <div
                key={token}
                className="flex flex-col gap-3 rounded-lg border border-line bg-surface px-3 pb-5 pt-3"
              >
                <div className={cn("h-30 w-full rounded-[10px]", className)} />
                <div className="flex flex-col gap-1 px-1">
                  <span className="type-data-s text-ink">{token}</span>
                  <span className="type-label-s text-ink-secondary">{title}</span>
                  <span className="type-body-s text-ink-tertiary">{usage}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Section>

      {/* ---------------------------------------------------------------- 03 */}
      <Section
        eyebrow="03 — Typographie"
        title="Trois familles, trois rôles"
        intro="Space Grotesk donne le caractère tech, Inter assure la lisibilité de l’interface, JetBrains Mono aligne chaque chiffre au pixel près (chiffres tabulaires) pour des cours qui ne « dansent » pas en temps réel."
      >
        <div className="grid gap-5 lg:grid-cols-3">
          {FAMILIES.map((family) => (
            <div
              key={family.name}
              className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-7"
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="type-label-m text-ink-secondary">{family.role}</span>
                <span className="type-data-s text-ink-tertiary">{family.token}</span>
              </div>
              <span className={cn("text-6xl leading-none text-ink", family.className)}>
                {family.sample}
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="type-h3 text-ink">{family.name}</span>
                <span className="type-body-s text-ink-tertiary">{family.weights}</span>
              </div>
              <p className={cn("type-body-s text-ink-tertiary", family.className)}>{ALPHABET}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
          {TYPE_SCALE.map(({ token, sample, spec, className }) => (
            <div
              key={token}
              className="flex flex-col gap-2 p-6 lg:flex-row lg:items-baseline lg:gap-8"
            >
              <span className="type-data-s w-28 shrink-0 text-ink-tertiary">{token}</span>
              <p className={cn("min-w-0 flex-1 text-ink", className)}>{sample}</p>
              <span className="type-body-s shrink-0 text-ink-tertiary lg:w-72 lg:text-right">
                {spec}
              </span>
            </div>
          ))}
        </div>
      </Section>

      {/* ---------------------------------------------------------------- 04 */}
      <Section
        eyebrow="04 — Layout"
        title="Espacements, rayons & élévation"
        intro="Une grille de 4 px pour tout aligner. Des rayons doux mais précis, et une élévation discrète : en dark, la profondeur vient surtout des surfaces et des halos, pas des ombres."
      >
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="Espacements — base 4 px">
            <div className="flex flex-col gap-3.5">
              {SPACES.map((space) => (
                <div key={space} className="flex items-center gap-4">
                  <span className="type-data-s w-21 shrink-0 text-ink-secondary">space/{space}</span>
                  <span
                    className="h-3 shrink-0 rounded-[3px] bg-brand"
                    style={{ width: space * 4 }}
                  />
                  <span className="type-data-s shrink-0 text-ink-tertiary">{space} px</span>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Rayons">
            <div className="flex flex-wrap gap-x-4 gap-y-5">
              {RADII.map(({ token, usage, className }) => (
                <div key={token} className="flex flex-col gap-2">
                  <div
                    className={cn(
                      "h-20 w-28 border-[1.5px] border-line-focus bg-brand-subtle",
                      className
                    )}
                  />
                  <span className="type-data-s text-ink">{token}</span>
                  <span className="type-body-s text-ink-tertiary">{usage}</span>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Élévation" className="light bg-canvas">
            <div className="flex gap-5 pb-3">
              {ELEVATIONS.map(({ token, usage, className }) => (
                <div
                  key={token}
                  className={cn("flex flex-1 flex-col gap-1 rounded-lg bg-surface p-5", className)}
                >
                  <span className="type-data-s text-ink">{token}</span>
                  <span className="type-body-s text-ink-tertiary">{usage}</span>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Halos & focus">
            <div className="flex gap-5 pb-3">
              {GLOWS.map(({ token, usage, className }) => (
                <div
                  key={token}
                  className={cn("flex flex-1 flex-col gap-1 rounded-lg border bg-raised p-5", className)}
                >
                  <span className="type-data-s text-ink">{token}</span>
                  <span className="type-body-s text-ink-tertiary">{usage}</span>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <Panel title="Grilles & breakpoints">
          <div className="grid gap-5 md:grid-cols-3">
            {BREAKPOINTS.map(({ name, spec, columns }) => (
              <div key={name} className="flex flex-col gap-3">
                <div className="flex h-24 gap-1 rounded-md bg-sunken p-3">
                  {Array.from({ length: columns }).map((_, index) => (
                    <span key={index} className="flex-1 rounded-xs bg-brand-subtle" />
                  ))}
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="type-label-m text-ink">{name}</span>
                  <span className="type-body-s text-ink-tertiary">{spec}</span>
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="Iconographie">
            <p className="type-body-m text-ink-secondary">
              Lucide Icons, trait 1,5 px, coins arrondis. Tailles : 16 (inline), 20 (UI), 24
              (navigation). Couleur via <code className="type-data-s">icon/*</code> uniquement.
              L’icône « sparkle » à 4 branches est la signature de l’IA.
            </p>
          </Panel>
          <Panel title="Motion">
            <p className="type-body-m text-ink-secondary">
              Micro-interactions 120 ms, transitions 200 ms, panneaux 320 ms — courbe
              cubic-bezier(0.2, 0, 0, 1). Flash de prix : fond bull/bear-subtle 400 ms puis fondu.
              Respecter prefers-reduced-motion.
            </p>
          </Panel>
        </div>
      </Section>

      {/* ---------------------------------------------------------------- 05 */}
      <Section
        eyebrow="05 — Composants"
        title="Composants clés"
        intro="Les mêmes instances, liées aux mêmes tokens, rendues en Dark puis en Light."
      >
        <div className="flex flex-col gap-10 rounded-2xl border border-line bg-canvas p-10">
          <div className="flex items-baseline gap-3">
            <span className="type-h2 text-ink">Dark</span>
            <span className="type-body-s text-ink-tertiary">Thème par défaut</span>
          </div>
          <ComponentShowcase idPrefix="dark" />
        </div>

        <div className="light flex flex-col gap-10 rounded-2xl border border-line bg-canvas p-10">
          <div className="flex items-baseline gap-3">
            <span className="type-h2 text-ink">Light</span>
            <span className="type-body-s text-ink-tertiary">Mêmes composants, mode Light</span>
          </div>
          <ComponentShowcase idPrefix="light" />
        </div>
      </Section>
    </main>
  )
}
