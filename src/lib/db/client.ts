/**
 * Client Prisma partagé — MariaDB.
 *
 * Prisma 7 n'embarque plus de moteur de requêtes natif : la connexion passe
 * par un adaptateur de pilote, ici le connecteur officiel MariaDB. L'URL
 * reste dans `DATABASE_URL`, lue par Next pour l'application et par `dotenv`
 * pour le worker et la ligne de commande.
 *
 * Deux détails d'implémentation qui ont leur raison :
 *
 *   * **Instanciation paresseuse.** Le client n'est construit qu'au premier
 *     accès, pas à l'import du module. Importer un service pour en tester une
 *     fonction pure n'exige donc ni base de données ni `DATABASE_URL`.
 *   * **Cache sur l'objet global en développement.** Sans cela, chaque
 *     rechargement à chaud de Next ouvrirait un nouveau pool de connexions,
 *     jusqu'à saturer le serveur MariaDB.
 */

import { PrismaMariaDb } from "@prisma/adapter-mariadb"
import { PrismaClient } from "@/generated/prisma/client"

function createPrismaClient(): PrismaClient {
  const url = process.env.DATABASE_URL

  if (!url) {
    throw new Error(
      "DATABASE_URL est absente. Renseignez-la dans `.env` " +
        "(exemple : mysql://aurion:motdepasse@localhost:3306/aurion)."
    )
  }

  return new PrismaClient({
    adapter: new PrismaMariaDb(url),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  })
}

const globalForPrisma = globalThis as unknown as { aurionPrisma?: PrismaClient }

function client(): PrismaClient {
  globalForPrisma.aurionPrisma ??= createPrismaClient()
  return globalForPrisma.aurionPrisma
}

/**
 * Client Prisma, résolu au premier accès.
 *
 * Le mandataire relaie chaque propriété au client réel ; les méthodes sont
 * liées à leur instance, sans quoi `prisma.$executeRaw` perdrait son `this`.
 */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, property) {
    const resolved = client() as unknown as Record<string | symbol, unknown>
    const value = resolved[property]
    return typeof value === "function" ? value.bind(resolved) : value
  },
})

/**
 * Ferme le pool de connexions.
 *
 * Appelée à l'arrêt du worker : PM2 envoie `SIGINT` puis `SIGTERM`, et un
 * pool laissé ouvert retarde la sortie du processus. Sans client instancié,
 * la fonction ne fait rien — il n'y a alors rien à fermer.
 */
export async function disconnectPrisma(): Promise<void> {
  if (!globalForPrisma.aurionPrisma) return
  await globalForPrisma.aurionPrisma.$disconnect()
  globalForPrisma.aurionPrisma = undefined
}
