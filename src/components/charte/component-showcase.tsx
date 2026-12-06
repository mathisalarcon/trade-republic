import { Sparkle } from "lucide-react"
import { AiSignalCard } from "@/components/ai-signal-card"
import { BotCard } from "@/components/bot-card"
import { PortfolioCard } from "@/components/portfolio-card"
import { AssetRow } from "@/components/ui/asset-row"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Delta } from "@/components/ui/delta"
import { Input } from "@/components/ui/input"
import {
  SegmentedControl,
  SegmentedControlItem,
  SegmentedControlList,
} from "@/components/ui/segmented-control"
import { Toast } from "@/components/ui/toast"
import { Toggle } from "@/components/ui/toggle"
import { BTC_HISTORY, EQUITY_HISTORY, ETH_HISTORY, PORTFOLIO_HISTORY } from "@/lib/charte"
import { cn } from "@/lib/utils"

const SIZES = ["l", "m", "s"] as const

function Group({
  title,
  children,
  className,
}: {
  title: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className="flex flex-col gap-4">
      <h3 className="type-overline text-ink-tertiary">{title}</h3>
      <div className={cn("flex flex-wrap items-center gap-4", className)}>{children}</div>
    </section>
  )
}

/**
 * 05 — Composants
 *
 * Les mêmes instances, liées aux mêmes tokens, rendues en Dark puis en Light.
 */
function ComponentShowcase({ idPrefix }: { idPrefix: string }) {
  return (
    <div className="flex flex-col gap-10">
      <Group title="Boutons — Primary · Secondary · Ghost · Buy · Sell · AI">
        {SIZES.map((size) => (
          <div key={size} className="flex w-full flex-wrap items-center gap-4">
            <Button size={size} variant="primary">
              Lancer le bot
            </Button>
            <Button size={size} variant="secondary">
              Backtester
            </Button>
            <Button size={size} variant="ghost">
              Annuler
            </Button>
            <Button size={size} variant="buy">
              Acheter
            </Button>
            <Button size={size} variant="sell">
              Vendre
            </Button>
            <Button size={size} variant="ai">
              <Sparkle />
              Demander à l’IA
            </Button>
          </div>
        ))}
      </Group>

      <Group title="Badges · Variations · Toggles · Sélecteur de période" className="gap-3">
        <Badge tone="neutral">En pause</Badge>
        <Badge tone="brand">Pro</Badge>
        <Badge tone="ai">Signal IA</Badge>
        <Badge tone="bull">Actif</Badge>
        <Badge tone="bear">Stoppé</Badge>
        <Badge tone="warning">Risque élevé</Badge>
        <Delta direction="up" value="2,34 %" />
        <Delta direction="down" value="1,08 %" />
        <Delta direction="flat" value="0,00 %" />
        <Toggle defaultChecked aria-label="Bot actif" />
        <Toggle aria-label="Bot en pause" />
        <SegmentedControl defaultValue="1J">
          <SegmentedControlList>
            {["1H", "1J", "1S", "1M", "1A", "Tout"].map((period) => (
              <SegmentedControlItem key={period} value={period}>
                {period}
              </SegmentedControlItem>
            ))}
          </SegmentedControlList>
        </SegmentedControl>
      </Group>

      <Group title="Champs de saisie — Default · Focus · Error" className="items-start gap-6">
        <Input
          id={`${idPrefix}-amount`}
          label="Montant"
          defaultValue="0,25"
          suffix="BTC"
          hint="Solde disponible : 1,8420 BTC"
        />
        <Input
          id={`${idPrefix}-amount-focus`}
          label="Montant"
          defaultValue="0,25"
          suffix="BTC"
          hint="Solde disponible : 1,8420 BTC"
          autoFocus={false}
        />
        <Input
          id={`${idPrefix}-amount-error`}
          label="Montant"
          defaultValue="8,25"
          suffix="BTC"
          error="Montant supérieur au solde disponible"
        />
      </Group>

      <Group title="Lignes d’actifs & notifications" className="items-start gap-6">
        <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-2">
          <AssetRow
            symbol="BTC"
            name="Bitcoin"
            avatarSymbol="₿"
            price="67 412,50"
            change="2,34 %"
            trend="up"
            history={BTC_HISTORY}
          />
          <AssetRow
            symbol="ETH"
            name="Ethereum"
            avatarSymbol="Ξ"
            avatarColor="var(--color-violet-400)"
            price="3 284,17"
            change="1,08 %"
            trend="down"
            history={ETH_HISTORY}
          />
        </div>
        <div className="flex flex-col gap-3">
          <Toast tone="success" title="Ordre exécuté" description="Achat 0,25 BTC à 67 412,50 USDT" />
          <Toast tone="error" title="Ordre rejeté" description="Solde insuffisant sur le compte Binance" />
          <Toast tone="ai" title="Nouveau signal IA" description="ETH/USDT · Short · confiance 74 %" />
        </div>
      </Group>

      <Group title="Cartes — Signal IA · Bot automatisé · Portefeuille" className="items-start gap-6">
        <AiSignalCard
          pair="BTC/USDT"
          direction="long"
          timestamp="il y a 2 min"
          rationale="Cassure du range 66 800 avec volume +38 %. RSI 4H et momentum alignés à la hausse."
          confidence={87}
          entry="67 412,50"
          target="70 150,00"
          stop="65 980,00"
        />
        <BotCard
          name="Momentum Pro"
          strategy="BTC · ETH · SOL — Suivi de tendance"
          risk="modéré"
          equity={EQUITY_HISTORY}
          pnl="+12,4 %"
          winRate="68,2 %"
          trades="214"
        />
        <PortfolioCard
          value="$128 450,32"
          change="3,12 %"
          changeAbsolute="+3 884,10 $ aujourd’hui"
          history={PORTFOLIO_HISTORY}
          managedByAi
        />
      </Group>
    </div>
  )
}

export { ComponentShowcase }
