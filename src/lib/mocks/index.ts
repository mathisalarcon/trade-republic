/**
 * Données de démonstration.
 *
 * Point d’entrée unique : les composants n’importent jamais un fichier de
 * mock directement. Le jour où un backend existera, c’est ce module qui sera
 * remplacé par de véritables appels de données — les composants, eux, ne
 * bougeront pas.
 */
export { DEMO_AS_OF, DEMO_DATA_NOTICE } from "@/lib/mocks/constants"
export {
  DEMO_ALLOCATIONS,
  DEMO_CASH_FLOWS,
  DEMO_ORDERS,
  DEMO_PERFORMANCE,
  DEMO_PORTFOLIO,
  DEMO_POSITIONS,
  DEMO_RISK,
} from "@/lib/mocks/portfolio"
export { DEMO_MARKETS, DEMO_TICKER } from "@/lib/mocks/market"
export { DEMO_ACTIVITY, DEMO_AGENT, DEMO_DECISIONS, DEMO_TOOLS } from "@/lib/mocks/agent"
