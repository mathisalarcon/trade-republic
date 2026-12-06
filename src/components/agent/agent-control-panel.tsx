"use client"

import * as React from "react"
import { OctagonAlert, Pause, Play, Square } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import type { AgentCommand, AgentState } from "@/types/agent"

/**
 * Panneau de contrôle de l’agent.
 *
 * Aucune commande n’est branchée : le backend n’existe pas encore. Les
 * boutons décrivent les actions à venir et sont désactivés, à l’exception de
 * l’arrêt d’urgence qui ouvre sa boîte de confirmation — pour montrer le
 * parcours, pas pour simuler une exécution.
 */
type Control = {
  command: AgentCommand
  label: string
  icon: typeof Play
  /** États depuis lesquels la commande aurait du sens. */
  enabledFrom: AgentState[]
  variant: "primary" | "secondary" | "sell"
}

const CONTROLS: Control[] = [
  { command: "start", label: "Start", icon: Play, enabledFrom: ["idle", "offline"], variant: "primary" },
  { command: "pause", label: "Pause", icon: Pause, enabledFrom: ["running", "analyzing"], variant: "secondary" },
  { command: "resume", label: "Resume", icon: Play, enabledFrom: ["paused"], variant: "secondary" },
  { command: "stop", label: "Stop", icon: Square, enabledFrom: ["running", "analyzing", "paused"], variant: "secondary" },
]

type AgentControlPanelProps = Omit<React.ComponentProps<"div">, "children"> & {
  state: AgentState
}

function AgentControlPanel({ className, state, ...props }: AgentControlPanelProps) {
  const [confirmOpen, setConfirmOpen] = React.useState(false)

  return (
    <div
      data-slot="agent-control-panel"
      className={cn("flex flex-col gap-2.5", className)}
      {...props}
    >
      <div className="flex flex-wrap items-center gap-2">
        {CONTROLS.map(({ command, label, icon: Icon, enabledFrom, variant }) => (
          <Button
            key={command}
            variant={variant}
            size="s"
            disabled
            // Le titre explique pourquoi le bouton est inerte.
            title={
              enabledFrom.includes(state)
                ? "Demo control — not connected to a backend"
                : `Unavailable while the agent is ${state}`
            }
          >
            <Icon aria-hidden />
            {label}
          </Button>
        ))}

        <Button variant="sell" size="s" onClick={() => setConfirmOpen(true)}>
          <OctagonAlert aria-hidden />
          Emergency stop
        </Button>
      </div>

      <p className="type-body-s text-ink-tertiary">
        Demo controls. No command is sent — the agent runtime is not connected yet.
      </p>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent
          title="Emergency stop"
          description="This would halt the agent immediately, cancel every working order and freeze new decisions."
          footer={
            <>
              <DialogClose render={<Button variant="secondary" size="m" />}>Cancel</DialogClose>
              <Button variant="sell" size="m" disabled title="Not connected to a backend">
                Halt the agent
              </Button>
            </>
          }
        >
          <p className="type-body-s rounded-md border border-line bg-sunken px-3 py-2.5 text-ink-tertiary">
            This dialog is part of the interface only. Nothing is executed: the agent runtime and the
            internal broker are not wired up yet.
          </p>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export { AgentControlPanel }
