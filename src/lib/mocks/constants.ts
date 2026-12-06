/**
 * Instant de référence des données de démonstration.
 *
 * Tout le dashboard est daté par rapport à cette constante plutôt qu’à
 * l’horloge : les durées relatives (« 12m ago ») restent déterministes,
 * donc identiques entre le rendu serveur et le navigateur.
 *
 * Vendredi 4 décembre 2026, 17:32 UTC — séance américaine ouverte,
 * places européennes closes.
 */
export const DEMO_AS_OF = "2026-12-04T17:32:00.000Z"

/** Toutes les données de cette application sont fictives. */
export const DEMO_DATA_NOTICE = "Demo data — paper trading only"
