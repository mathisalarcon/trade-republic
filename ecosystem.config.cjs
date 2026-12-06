/**
 * Supervision PM2 — Aurion AI.
 *
 * Deux processus distincts, et c'est volontaire : l'application web et le
 * worker de synchronisation n'ont ni le même rythme ni les mêmes causes de
 * redémarrage. Un déploiement de l'interface ne doit pas interrompre un
 * enrichissement de plusieurs heures, et un worker qui redémarre ne doit pas
 * rendre le site indisponible.
 *
 *   pm2 start ecosystem.config.cjs             # les deux
 *   pm2 start ecosystem.config.cjs --only aurion-market-data
 *   pm2 logs aurion-market-data
 *   pm2 reload aurion-web
 *
 * Le worker persiste son avancement en base à chaque lot : un redémarrage
 * reprend au titre suivant, jamais au début.
 */

module.exports = {
  apps: [
    {
      name: "aurion-web",
      script: "node_modules/next/dist/bin/next",
      args: "start",
      cwd: __dirname,
      instances: 1,
      exec_mode: "fork",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
      max_memory_restart: "1G",
      autorestart: true,
    },
    {
      name: "aurion-market-data",
      script: "node_modules/tsx/dist/cli.mjs",
      args: "src/lib/market-data/sync/worker.ts",
      cwd: __dirname,
      instances: 1,
      // Un seul worker, impérativement : la fenêtre de quota est partagée en
      // base, mais deux workers se disputeraient les mêmes lignes et
      // doubleraient les appels sans rien accélérer.
      exec_mode: "fork",
      env: {
        NODE_ENV: "production",
      },
      // Le worker tourne indéfiniment ; un arrêt est donc anormal, sauf
      // pendant l'arrêt gracieux.
      autorestart: true,
      // Laisse le temps de terminer l'appel en cours et de fermer le pool.
      kill_timeout: 15_000,
      max_memory_restart: "512M",
      // Évite une boucle de redémarrage serrée si la base est injoignable.
      min_uptime: "30s",
      max_restarts: 10,
      restart_delay: 5_000,
    },
  ],
}
