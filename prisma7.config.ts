import "dotenv/config"
import { defineConfig } from "prisma/config"

/**
 * Configuration de la CLI Prisma.
 *
 * Prisma 7 ne lit plus `.env` de lui-même et ne prend plus l'URL dans le bloc
 * `datasource` : l'import `dotenv/config` ci-dessus et cette configuration
 * sont les deux conditions pour que `prisma migrate` et `prisma studio`
 * trouvent la base. Le runtime, lui, passe par l'adaptateur MariaDB
 * (`src/lib/db/client.ts`).
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env.DATABASE_URL,
  },
})
