import type { RiskLevel } from "@/types/finance"

/**
 * Agent IA — état opérationnel, décisions, activité et outils.
 *
 * Rien ici ne décrit une exécution réelle : la plateforme est en paper
 * trading et l’agent n’est pas encore branché.
 */

export type AgentState = "running" | "idle" | "analyzing" | "paused" | "error" | "offline"

/** Commandes exposées par le panneau de contrôle. */
export type AgentCommand = "start" | "pause" | "resume" | "stop" | "emergency-stop"

export type AgentRuntime = {
  state: AgentState
  /** Identifiant du modèle. Ex. `claude-opus-5`. */
  model: string
  /** Tâche en cours, en une phrase. `null` si l’agent est au repos. */
  currentTask: string | null
  lastAnalysisAt: string
  nextRunAt: string
  startedAt: string
  /** Durée de fonctionnement, en millisecondes. */
  uptimeMs: number
  decisionsCount: number
  toolCallsCount: number
  /** Coût cumulé des appels au modèle, devise de base. */
  cost: number
  tokensIn: number
  tokensOut: number
}

export type DecisionAction = "BUY" | "SELL" | "HOLD" | "WATCH"

export type DecisionExecution = "executed" | "pending" | "skipped" | "rejected"

export type AgentDecision = {
  id: string
  symbol: string
  assetName: string
  action: DecisionAction
  /** Justification synthétique produite par l’agent. */
  rationale: string
  /**
   * Confiance déclarée par l’agent, de 0 à 1.
   * Ce n’est pas une probabilité validée statistiquement.
   */
  confidence: number
  risk: RiskLevel
  createdAt: string
  execution: DecisionExecution
  /** Nombre de sources consultées pour cette décision. */
  sourcesCount: number
}

export type ActivityKind =
  | "analysis"
  | "news"
  | "screener"
  | "sentiment"
  | "opportunity"
  | "risk"
  | "order"
  | "execution"
  | "rebalance"
  | "memory"

export type ActivityStatus = "success" | "pending" | "failed" | "info"

export type AgentActivityEvent = {
  id: string
  kind: ActivityKind
  label: string
  /** Détail court : symbole, nombre de résultats, montant… */
  detail?: string
  /** Outil ou service à l’origine de l’évènement. */
  source: string
  at: string
  status: ActivityStatus
}

export type ToolAvailability = "operational" | "degraded" | "down" | "idle"

export type AgentTool = {
  id: string
  name: string
  description: string
  availability: ToolAvailability
  lastUsedAt: string
  callsCount: number
  /** Temps de réponse moyen, en millisecondes. */
  latencyMs: number
  errorsCount: number
}
