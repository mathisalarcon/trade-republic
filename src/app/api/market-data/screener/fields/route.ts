import { handle } from "@/app/api/market-data/_lib/http"
import { marketData } from "@/lib/market-data"

/**
 * `GET /api/market-data/screener/fields`
 *
 * Champs utilisables par le screener, avec leur type, leur unité, leur
 * libellé et le jeu de données d'origine.
 *
 * L'unité est la partie importante : les ratios sont en décimal (`0.0432`
 * pour 4,32 %) et les capitalisations en millions. Sans cette indication, un
 * filtre « marge nette supérieure à 20 » ne renvoie rien.
 */
export async function GET(): Promise<Response> {
  return handle(async () => ({ fields: marketData.screener.fields() }))
}
