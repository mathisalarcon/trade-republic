import { fileURLToPath } from "node:url"
import { defineConfig } from "vitest/config"

/**
 * Tests unitaires du service `market-data`.
 *
 * La suite ne touche pas la base de données : le client Prisma est instancié
 * paresseusement, ce qui permet d'importer un service pour en tester les
 * fonctions pures sans MariaDB ni `DATABASE_URL`. Ce qui est couvert ici est
 * ce qui peut casser silencieusement : conversions d'unités, datation des
 * séances, traduction des requêtes de screening, qualification de la
 * fraîcheur.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    globals: false,
  },
})
