# Service `market-data`

Couche de données de marché d'Aurion AI. Elle alimente l'interface et, surtout,
l'agent de trading autonome : découvrir des opportunités, analyser une
entreprise, récupérer une information boursière à la demande.

Fournisseur unique pour l'instant : **Finnhub, offre gratuite**. Tout ce qui
suit — le périmètre, les durées de validité, la stratégie de synchronisation —
découle des limites réelles de cette offre, mesurées et non supposées.

---

## 1. Principes

Quatre règles traversent le service. Elles expliquent la plupart des choix de
conception et méritent d'être lues avant le code.

**Aucune donnée ne sort sans sa provenance.** Chaque lecture renvoie un
`Sourced<T>` : la donnée, sa source, sa date de récupération, la date à
laquelle elle se rapporte, son âge, son TTL et sa fraîcheur. Un consommateur
peut toujours savoir s'il regarde un cours de clôture de vendredi soir ou une
cotation de la minute.

**Une donnée différée n'est jamais présentée comme instantanée.** Le service ne
suit pas les cours en continu. Chaque cotation porte sa séance
d'appartenance (`tradingDate`) et l'état du marché au moment de
l'observation (`marketOpenAtObservation`).

**Rien n'est inventé.** Pas d'interpolation, pas de séance reconstituée, pas de
valeur par défaut déguisée en mesure. Une séance sans cotation enregistrée est
absente de l'historique, et le reste.

**Trois absences, trois significations.** Une valeur `null` dans un jeu de
données obtenu, un jeu vide chez le fournisseur, et un endpoint réservé aux
offres payantes sont trois situations distinctes, et le service ne les confond
jamais — un agent qui prendrait une limitation d'abonnement pour un signal de
marché en tirerait des conclusions fausses.

---

## 2. Mise en route

### Prérequis

- Node.js 22 ou plus
- MariaDB 10.6 ou plus (fonctions de fenêtrage requises par le classement du
  screener, disponibles depuis 10.2)
- Une clé d'API Finnhub

### Variables d'environnement

```bash
# Obligatoires
DATABASE_URL="mysql://aurion:motdepasse@localhost:3306/aurion"
FINNHUB_API_KEY="…"

# Optionnelle : protège les routes qui consomment du quota ou modifient l'état
# (POST /refresh, POST /tools). Sans elle, aucune vérification n'a lieu.
MARKET_DATA_API_TOKEN="…"
```

Toutes les autres options ont une valeur par défaut raisonnée
(cf. [§ 7](#7-configuration)).

### Installation

```bash
npm install
npx prisma generate          # client Prisma (exécuté aussi par postinstall si configuré)
npm run db:deploy            # applique prisma/migrations (27 tables)
npm run market-data:sync -- --job=catalog   # initialise le catalogue : 1 appel, ~31 000 symboles
npm run market-data -- health                # vérifie l'état du service
```

Le worker peut ensuite tourner en continu :

```bash
npm run market-data:sync                 # au premier plan
pm2 start ecosystem.config.cjs           # sous supervision, avec l'application web
```

---

## 3. Ce que l'offre gratuite permet — et ne permet pas

Carte établie en appelant **60 endpoints avec la clé du projet le 6 décembre
2026**. Ni la documentation publique ni le fichier Swagger de Finnhub ne
distinguent les endpoints payants : seule la réponse réelle le fait.

Cette carte est aussi du code : `src/lib/market-data/providers/finnhub/capabilities.ts`.
Le client HTTP la consulte avant chaque appel et refuse sur place une capacité
payante, sans dépenser de quota pour un 403 connu d'avance.

### Accessible

| Capacité | Endpoint | Remarques |
|---|---|---|
| Catalogue de symboles | `/stock/symbol` | **31 154** symboles américains en un seul appel (7,4 Mo, via redirection). Place `US` uniquement. |
| Recherche | `/search` | |
| Profil d'entreprise | `/stock/profile2` | Capitalisation et nombre de titres **en millions**. Objet vide pour les ETF. |
| Pairs sectoriels | `/stock/peers` | |
| Cotation | `/quote` | Cours, variation, extrêmes, ouverture, clôture précédente, horodatage. **Aucun volume.** `t = 0` signale un symbole inconnu. |
| Fondamentaux | `/stock/metric` | **133 métriques** + séries annuelles et trimestrielles. |
| Comptes publiés | `/stock/financials-reported` | Format XBRL brut. À la demande seulement. |
| Recommandations | `/stock/recommendation` | Répartition des avis par période. Aucun nom de maison. |
| Surprises de résultats | `/stock/earnings` | Publié contre consensus, périodes passées. |
| Transactions d'initiés | `/stock/insider-transactions` | |
| Sentiment d'initiés | `/stock/insider-sentiment` | MSPR mensuel, -100 à 100. |
| Dépôts SEC | `/stock/filings` | |
| Actualités générales | `/news` | |
| Actualités d'entreprise | `/company-news` | Un an d'historique. |
| Calendrier de résultats | `/calendar/earnings` | Un appel couvre **toutes** les sociétés d'une plage. |
| Calendrier d'introductions | `/calendar/ipo` | |
| État de séance | `/stock/market-status` | Place `US` uniquement. |
| Jours fériés | `/stock/market-holiday` | Séances écourtées incluses. |

### Inaccessible — 403 vérifié

| Capacité | Endpoint | Conséquence pour le service |
|---|---|---|
| **Historique de cours** | `/stock/candle` | **Aucun historique récupérable.** Le service constitue le sien par accumulation de clôtures. Voir [§ 5](#5-historique-de-cours). |
| Indicateurs techniques | `/indicator`, `/scan/*` | Non calculables non plus, faute d'historique profond. |
| États financiers normalisés | `/stock/financials` | `/stock/metric` et `/stock/financials-reported` compensent partiellement. |
| Objectifs de cours | `/stock/price-target` | — |
| Relèvements et abaissements | `/stock/upgrade-downgrade` | — |
| Estimations d'analystes | `/stock/eps-estimate` et toute la famille `*-estimate` | **Aucune estimation prospective.** Seuls les résultats passés et les tendances de recommandation sont disponibles. |
| Dividendes datés | `/stock/dividend`, `/stock/dividend2` | Rendement, dividende par action, taux de distribution et croissance 5 ans restent lisibles dans `/stock/metric`. |
| Divisions d'actions | `/stock/split` | — |
| Calendrier macroéconomique | `/calendar/economic` | Le calendrier se limite aux résultats et aux introductions. |
| Composition des indices | `/index/constituents` | Impossible de filtrer « les titres du S&P 500 ». |
| Métriques sectorielles | `/sector/metrics` | Les comparaisons sectorielles sont calculées sur notre propre base. |
| Analyse de sentiment | `/news-sentiment`, `/press-releases`, `/stock/social-sentiment` | — |
| Carnet d'ordres, tick | `/stock/bidask`, `/stock/tick` | — |
| Capitalisation historique | `/stock/historical-market-cap` | Capitalisation instantanée uniquement. |
| Taux de change | `/forex/rates` | Sans conséquence : l'univers accessible est entièrement en dollars. |
| ESG, dirigeants, chaîne d'approvisionnement, lobbying… | divers | — |

### Hors États-Unis : rien

`/stock/symbol?exchange=PA` répond **401**, `/quote?symbol=AIR.PA` et
`/quote?symbol=SAP.DE` répondent **403**. L'offre gratuite ne couvre que les
places américaines. Le service le déclare dans `US_EXCHANGES` plutôt que de
laisser découvrir le mur.

### Quotas

**60 appels par minute**, 30 par seconde, 429 au-delà. Le fournisseur renvoie
`x-ratelimit-limit`, `x-ratelimit-remaining` et `x-ratelimit-reset` : le service
s'y recale après chaque appel.

---

## 4. L'univers réellement exploitable

Le catalogue complet est stocké — 31 154 symboles — mais l'enrichissement est
sélectif, parce que tous les symboles ne sont pas des entreprises.

| Nature | Hors gré à gré | Fondamentaux disponibles |
|---|---:|---|
| ETP (ETF, ETN) | 5 867 | ❌ `profile2` renvoie `{}`, `metric` ne donne que 19 champs de prix |
| Actions ordinaires | 4 961 | ✅ de 19 à 97 métriques selon la taille |
| Type absent ou `PUBLIC` | 941 | ⚠️ inégal — promotion automatique, voir ci-dessous |
| Warrants, droits, units | 807 | ❌ aucune entreprise derrière |
| ADR, REIT, closed-end funds, MLP… | 963 | ✅ partiel |
| **Total hors gré à gré** | **13 539** | |
| Gré à gré (OOTC) | 17 615 | données très lacunaires, exclu par défaut |

Trois niveaux d'enrichissement en découlent :

- **`FULL`** — neuf jeux de données : profil, fondamentaux, cotation,
  recommandations, surprises de résultats, initiés (transactions et
  sentiment), dépôts SEC, pairs. Actions, ADR, REIT, partnerships, closed-end
  funds.
- **`PRICE_ONLY`** — cotation et métriques de prix. ETF et instruments de type
  inconnu. Dépenser neuf appels par ETF pour huit réponses vides serait du
  gaspillage.
- **`EXCLUDED`** — warrants, droits, units, et tout le gré à gré.

**Promotion automatique.** Un titre classé `PRICE_ONLY` dont `/stock/metric`
renvoie plus de 24 métriques est, en pratique, une société : il passe en `FULL`
et ses lignes de couverture sont créées. C'est ainsi que les 941 symboles sans
type exploitable rejoignent l'enrichissement complet sans liste manuelle.

### Coût en quota

À 50 appels par minute (plafond que le service s'impose) :

| Opération | Appels | Durée |
|---|---:|---|
| Catalogue complet | 1 | quelques secondes |
| Jeux globaux (jours fériés, séance, calendriers, actualités) | 5/jour | — |
| Relevé de clôture, univers entier | 13 539 | ~4,5 h |
| Relevé de clôture, actions seules | ~5 560 | ~1,9 h |
| Enrichissement fondamental complet (9 jeux × 5 560 titres) | ~50 000 | **~17 h** |
| Rafraîchissement d'un titre (tous jeux) | 9 | ~11 s |

L'enrichissement initial prend donc moins d'une journée de fonctionnement
continu, puis se réduit au renouvellement des TTL.

---

## 5. Historique de cours

`/stock/candle` étant réservé aux offres payantes, **aucun historique antérieur
à la mise en service n'est récupérable**. Le service en constitue un :

- une ligne par titre et par séance dans `daily_closes` ;
- la séance (`trading_date`) est déduite de l'**horodatage du cours** dans le
  fuseau de la place, jamais de la date du jour. Un cours lu le samedi matin à
  Paris appartient à la séance du vendredi à New York ;
- `price_at` conserve l'horodatage du fournisseur, `fetched_at` celui de notre
  appel : les deux ne sont jamais confondus ;
- en cours de séance, la ligne porte le dernier cours connu et converge vers la
  clôture ; après la fermeture, elle **est** la clôture ;
- une séance sans cotation ne produit aucune ligne. Aucun trou n'est comblé.

**En attendant que l'historique se remplisse**, les variations multi-périodes
viennent de `/stock/metric` et sont immédiatement disponibles : 5 jours,
13 semaines, 26 semaines, 52 semaines, mois en cours, année en cours, plus les
extrêmes à 52 semaines et le beta. Ce sont des mesures du fournisseur, pas des
calculs maison.

---

## 6. Synchronisation

### Trois familles de tâches, par rentabilité décroissante

1. **Jeux globaux** — un appel couvre tout l'univers. Catalogue, jours fériés,
   état de séance, calendrier de résultats, calendrier d'introductions, flux
   général d'actualités. Toujours traités en premier.
2. **Relevé de clôture** — un appel par titre, **une fois par séance**, vingt
   minutes après la fermeture. C'est ce qui construit l'historique.
3. **Enrichissement fondamental** — un appel par titre et par jeu, ordonné par
   échéance. Le gros du travail, et celui qui cède la place dès qu'une demande
   prioritaire arrive.

**Pas de scrutation permanente des cours.** Le relevé de clôture est
événementiel, pas périodique : les cours sont exclus de la file
d'enrichissement, sans quoi leur TTL de quinze minutes en ferait une boucle de
scrutation sur 13 539 titres. Entre deux clôtures, un cours ne se rafraîchit
que si quelqu'un le demande.

### Ordre de la file d'enrichissement

1. `priority_boost` décroissant — un titre demandé par l'agent en mode différé
   passe devant les dizaines de milliers de lignes en attente ;
2. les jeux **jamais** récupérés avant ceux à rafraîchir — une première
   couverture large vaut mieux qu'une poignée de titres parfaitement à jour
   pendant que le reste est vide ;
3. `expires_at` croissant — le plus périmé d'abord.

### Durées de validité

Chacune est surchargeable par `MARKET_DATA_TTL_<JEU>`, en secondes.

| Jeu de données | TTL | Pourquoi |
|---|---|---|
| `QUOTE` | 15 min | Fenêtre de cache pour des consultations rapprochées, pas un cycle de synchronisation. |
| `PROFILE` | 30 jours | Capitalisation et flottant bougent lentement, le reste est quasi immuable. |
| `FUNDAMENTALS` | 7 jours | Rythme des publications trimestrielles. |
| `RECOMMENDATIONS` | 7 jours | Révisions mensuelles chez le fournisseur. |
| `EARNINGS_SURPRISES` | 1 jour | Une publication peut tomber n'importe quel jour. |
| `INSIDER_TRANSACTIONS` | 1 jour | Déclarations continues. |
| `INSIDER_SENTIMENT` | 7 jours | Agrégat mensuel. |
| `FILINGS` | 1 jour | Dépôts continus. |
| `PEERS` | 30 jours | Quasi statique. |
| `COMPANY_NEWS` | 15 min | Cache de consultation, récupération à la demande. |
| `CATALOG` | 7 jours | |
| `GENERAL_NEWS` | 2 h | |
| `EARNINGS_CALENDAR` | 12 h | |
| `IPO_CALENDAR` | 1 jour | |
| `MARKET_HOLIDAYS` | 30 jours | |
| `MARKET_STATUS` | 5 min | |

### Reports après échec

Le report dépend de la nature de l'échec, et c'est tout l'intérêt :

| Échec | Report | Raison |
|---|---|---|
| `premium`, `unsupported` | 30 jours | Le résultat est acquis jusqu'à un changement d'offre. Le jeu passe en statut `PREMIUM` et sort de la file. |
| `rate_limited`, `quota_exhausted` | aucun | La limite se desserre à la minute suivante. |
| Autres (réseau, 5xx, réponse invalide) | 6 h | Avec abandon après 4 tentatives. |

### Actualités

Récupération **à la demande**, cache de quinze minutes. Les stocker pour les
5 560 sociétés coûterait 5 560 appels par passage, pour des articles que
personne ne lirait. Un appel au fournisseur n'a lieu que si le cache a expiré,
si l'appelant force, ou **si la plage demandée est plus ancienne que le plus
vieil article déjà stocké** — seul moyen honnête de répondre à « les
actualités de mars » quand la base n'a que décembre.

---

## 7. Configuration

| Variable | Défaut | Rôle |
|---|---|---|
| `DATABASE_URL` | — | Connexion MariaDB. Obligatoire. |
| `FINNHUB_API_KEY` | — | Clé d'API. Obligatoire. |
| `MARKET_DATA_PROVIDER` | `finnhub` | Fournisseur actif. |
| `MARKET_DATA_API_TOKEN` | — | Si définie, exigée sur les routes `POST`. |
| `MARKET_DATA_QUOTA_LIMIT` | `60` | Limite annoncée par le fournisseur. |
| `MARKET_DATA_QUOTA_SAFETY_CAP` | `55` | Plafond que le service s'impose. |
| `MARKET_DATA_QUOTA_PRIORITY_HEADROOM` | `12` | Créneaux réservés aux demandes prioritaires. |
| `MARKET_DATA_SYNC_PAUSE_MS` | `2000` | Durée de la pause posée par une demande prioritaire. |
| `MARKET_DATA_QUOTA_WAIT_TIMEOUT_MS` | `15000` | Attente maximale d'un créneau. |
| `MARKET_DATA_REQUEST_TIMEOUT_MS` | `20000` | Délai d'un appel unitaire. |
| `MARKET_DATA_MAX_RETRIES` | `2` | Tentatives supplémentaires sur erreur réessayable. |
| `MARKET_DATA_SYNC_BATCH_SIZE` | `25` | Titres par lot entre deux points de reprise. |
| `MARKET_DATA_SYNC_IDLE_DELAY_MS` | `30000` | Pause quand il n'y a rien à faire. |
| `MARKET_DATA_SYNC_MAX_ATTEMPTS` | `4` | Tentatives avant mise à l'écart. |
| `MARKET_DATA_INCLUDE_OTC` | `false` | Enrichir aussi le gré à gré. |
| `MARKET_DATA_TTL_<JEU>` | cf. § 6 | TTL par jeu de données, en secondes. |
| `MARKET_DATA_NEWS_LOOKBACK_DAYS` | `14` | Profondeur par défaut des actualités. |
| `MARKET_DATA_RETENTION_API_CALL_DAYS` | `14` | Conservation du journal d'appels. |
| `MARKET_DATA_RETENTION_NEWS_DAYS` | `180` | Conservation des articles. |
| `MARKET_DATA_SCREENER_DEFAULT_LIMIT` | `50` | Taille de page du screener. |
| `MARKET_DATA_SCREENER_MAX_LIMIT` | `500` | Plafond de pagination. |

---

## 8. Gouverneur de quota

Aurion fait tourner **au moins deux processus** qui partagent le même quota :
l'application Next et le worker. Un compteur en mémoire par processus ne peut
donc pas tenir la promesse de respecter les 60 appels par minute — deux
compteurs à 55 font 110 appels.

La réservation passe par une ligne de `quota_windows` (une par minute) et un
`UPDATE` conditionnel :

```sql
UPDATE quota_windows SET used = used + 1 WHERE window_start = ? AND used < ?
```

MariaDB garantit l'atomicité ; le nombre de lignes affectées dit si le créneau
est obtenu. C'est le seul point de vérité, partagé par tous les processus.

Trois règles de partage :

1. **L'agent et l'interface** peuvent consommer jusqu'au plafond de sécurité
   (55 par défaut).
2. **La synchronisation de fond** s'arrête plus tôt, en laissant intacte une
   réserve de 12 créneaux. Elle exploite donc tout le quota inutilisé, sans
   jamais pouvoir affamer une demande prioritaire.
3. **Toute demande prioritaire pose une pause** de deux secondes, relevée à
   chaque nouvelle demande. Le worker la constate avant son appel suivant et
   rend la main en moins d'une seconde, sans signal ni redémarrage.

Les en-têtes `x-ratelimit-*` recalent le compteur après chaque appel : si notre
vision diverge de celle du fournisseur, la sienne fait foi — elle compte aussi
les appels passés par d'autres moyens.

---

## 9. Contrat de fraîcheur

Toute lecture renvoie :

```ts
type Sourced<T> = { data: T; meta: SourceMeta }

type SourceMeta = {
  source: string            // "finnhub"
  endpoint: string | null   // "/stock/metric"
  origin: "database" | "provider" | "none"
  availability: "available" | "empty" | "premium" | "not_found" | "error" | "pending"
  fetchedAt: Date | null    // date de l'appel — jamais celle de la donnée
  dataAt: Date | null       // date de la donnée, quand elle diffère
  ageSeconds: number | null
  ttlSeconds: number
  expiresAt: Date | null
  freshness: "fresh" | "stale" | "missing"
  stale: boolean
  notes: string[]           // explications lisibles telles quelles
}
```

### Les trois absences

| `availability` | Signification | Exemple |
|---|---|---|
| `available` + valeur `null` | La donnée existe, la valeur est absente pour ce titre | Une société sans dette n'a pas de ratio d'endettement |
| `empty` | Le fournisseur n'a rien pour ce titre sur ce jeu | Un ETF n'a pas de profil d'entreprise |
| `premium` | L'endpoint existe, l'offre n'y donne pas accès | Objectif de cours d'analyste |

`resolveFieldState(valeur, availability)` applique cette distinction au niveau
du champ. Dans le screener, les champs `fundamentalsStatus`, `quoteStatus`,
`profileStatus` et `recommendationsStatus` permettent de filtrer dessus.

### Politiques de lecture

| Politique | Effet |
|---|---|
| `cache-first` (défaut) | Sert la base si la donnée n'est pas périmée, sinon appelle le fournisseur. |
| `cache-only` | Ne consomme jamais de quota. Sert ce qui existe. |
| `force-refresh` | Court-circuite le TTL. C'est ce que l'agent utilise avant une décision. |

**Un échec ne fait pas disparaître la donnée.** Quota saturé ou fournisseur en
panne : la donnée précédemment stockée est servie, marquée `stale`, avec la
raison dans `meta.notes`. Une erreur opaque obligerait l'agent à décider sans
rien ; une donnée datée et annoncée comme telle lui laisse le choix.

---

## 10. Screener

Moteur multicritère exécuté **exclusivement sur la base locale** : aucun appel
au fournisseur, aucun quota consommé, l'univers entier peut être balayé.

### Champs

Une soixantaine de champs typés et indexés, décrits par
`GET /api/market-data/screener/fields` : identité, profil (secteur,
capitalisation, pays), cotation, valorisation (PER, PEG, price/book,
price/sales, VE/EBITDA…), rentabilité (marges, ROE, ROA, ROI), croissance (CA
et BPA sur 1, 3 et 5 ans, TCAM EBITDA et free cash flow), endettement et
liquidité, dividendes, données par action, prix et volatilité (beta, extrêmes
52 semaines, performances 5 jours à 52 semaines, volumes moyens), consensus
d'analystes, surprises de résultats, sentiment d'initiés, et enfin **fraîcheur,
complétude et disponibilité**.

Chaque champ déclare son **unité** : les ratios sont en décimal (`0.0432` pour
4,32 %), les capitalisations et volumes en millions. Sans cette indication, un
filtre « marge nette supérieure à 20 » ne renvoie rien.

### Opérateurs

`eq`, `ne`, `lt`, `lte`, `gt`, `gte`, `between`, `in`, `notIn`, `isNull`,
`isNotNull`, `contains`, `startsWith`.

Les conditions se combinent en ET/OU **imbriqués à profondeur arbitraire**, le
tri est multi-colonnes avec placement explicite des valeurs nulles, la
pagination est par curseur opaque.

### Deux comportements à connaître

- **Un filtre sur une métrique exclut les titres qui ne la publient pas.**
  `peTtm < 15` ne renvoie pas les sociétés sans PER connu : c'est la sémantique
  SQL, et c'est le plus souvent ce qu'on veut. `includeNulls: true` les
  réintègre.
- **Le classement pondéré note les valeurs manquantes à zéro.** Un titre sans
  ROE ne peut pas être premier d'un classement qui valorise le ROE.

### Classement pondéré

Chaque critère devient un centile calculé sur l'ensemble filtré
(`PERCENT_RANK()`), puis les centiles sont combinés selon les poids, normalisés.
Le classement est donc **relatif à la sélection** : « les 10 % les mieux
valorisés du secteur bancaire » n'a de sens que par rapport au secteur bancaire.

### Exemple

```json
{
  "conditions": [
    { "field": "marketCapMillions", "operator": "gte", "value": 2000 },
    { "field": "peTtm", "operator": "between", "value": [5, 20] },
    { "field": "totalDebtToEquityQuarterly", "operator": "lt", "value": 1.5 },
    { "match": "any", "conditions": [
      { "field": "industry", "operator": "eq", "value": "Technology" },
      { "field": "industry", "operator": "eq", "value": "Healthcare" }
    ]}
  ],
  "rank": [
    { "field": "roeTtm", "weight": 3 },
    { "field": "revenueGrowthTtmYoy", "weight": 2 },
    { "field": "peTtm", "weight": 1, "direction": "asc" }
  ],
  "maxAge": { "fundamentals": 604800 },
  "minMetricCount": 40,
  "limit": 25
}
```

### Sûreté

La sécurité ne repose pas sur l'échappement mais sur la **fermeture du
vocabulaire** : seuls les champs déclarés dans le registre peuvent devenir une
colonne, et toutes les valeurs passent par des paramètres liés. Aucune chaîne
venue de l'appelant n'entre dans la requête. Un champ inconnu produit une
erreur `bad_request`.

---

## 11. API interne

`import { marketData } from "@/lib/market-data"` — point d'entrée unique, dont
dépendent l'interface, les routes HTTP, les outils de l'agent et la ligne de
commande.

```ts
marketData.catalog      // search, identity, stats, sync
marketData.prices       // quote, quotes, history
marketData.company      // overview, profile, fundamentals, analysts, earnings, insiders, filings, peers
marketData.news         // company, general
marketData.calendar     // earnings, ipo, marketStatus, holidays, isTradingDay, capabilities
marketData.screener     // run, fields
marketData.refresh      // symbol, symbols
marketData.monitoring   // health, capabilities, progress, globalDatasets, endpoints, universe, jobs, quota
marketData.providers    // active, registered
```

```ts
const quote = await marketData.prices.quote("AAPL", {
  policy: "force-refresh",
  priority: "agent",
})

if (quote.meta.stale) console.warn(quote.meta.notes.join(" "))
if (quote.data?.marketOpenAtObservation === false) {
  // cours de clôture : ne pas le présenter comme instantané
}
```

---

## 12. Routes HTTP

| Méthode et route | Rôle |
|---|---|
| `GET /api/market-data/health` | État complet : quotas, progression, couverture, erreurs, avertissements |
| `GET /api/market-data/capabilities` | Carte des capacités mesurée |
| `GET /api/market-data/quota` | Consommation de la minute en cours |
| `GET /api/market-data/symbols?q=` | Recherche au catalogue. Sans `q` : statistiques du catalogue |
| `GET /api/market-data/symbols/{sym}` | Dossier complet |
| `GET /api/market-data/symbols/{sym}/{section}` | `quote`, `fundamentals`, `profile`, `analysts`, `earnings`, `insiders`, `filings`, `peers`, `news`, `history` |
| `POST /api/market-data/symbols/{sym}/refresh` | Rafraîchissement prioritaire. Corps : `{ mode, datasets }` |
| `POST /api/market-data/screener` | Requête de screening |
| `GET /api/market-data/screener/fields` | Champs disponibles et leurs unités |
| `GET /api/market-data/calendar/{kind}` | `earnings`, `ipo`, `holidays`, `capabilities` |
| `GET /api/market-data/market-status` | État de la séance américaine |
| `GET /api/market-data/news` | Flux général |
| `GET /api/market-data/tools` | Définitions des outils de l'agent |
| `POST /api/market-data/tools` | Exécute un outil : `{ name, input }` |

Paramètres communs aux lectures : `?refresh=1` (force), `?cacheOnly=1`
(interdit tout appel), `?priority=agent` (passe devant la synchronisation).

### Codes de statut

| Statut | Signification |
|---|---|
| `400` | Requête invalide (champ de screener inconnu, opérateur mal formé) |
| `401` | Jeton `MARKET_DATA_API_TOKEN` manquant ou invalide |
| `402` | Donnée réservée aux offres payantes du fournisseur |
| `404` | Symbole inconnu du catalogue |
| `429` | Quota saturé ou limite de débit atteinte (`Retry-After: 60`) |
| `501` | Capacité non publiée par le fournisseur |
| `502` | Panne du fournisseur ou réponse non conforme |
| `504` | Délai dépassé |

Le corps d'erreur conserve toujours le code de domaine :

```json
{ "error": { "code": "premium", "message": "…", "endpoint": "/stock/candle", "retryable": false } }
```

---

## 13. Outils de l'agent

`src/lib/market-data/agent/tools.ts` fournit quatorze définitions au format de
l'API Claude (`name`, `description`, `input_schema`) et leur exécution :

| Outil | Rôle |
|---|---|
| `market_data_search_symbols` | Résoudre un nom d'entreprise en ticker |
| `market_data_get_quote` | Dernier cours connu, avec séance et état du marché |
| `market_data_get_company_overview` | Dossier complet en un appel |
| `market_data_get_fundamentals` | Ratios détaillés et séries |
| `market_data_screen_stocks` | Screening multicritère |
| `market_data_list_screener_fields` | Champs et unités du screener |
| `market_data_get_news` | Actualités d'entreprise ou flux général |
| `market_data_get_price_history` | Historique de clôtures accumulé |
| `market_data_get_analyst_view` | Consensus et surprises de résultats |
| `market_data_get_insider_activity` | Transactions et sentiment d'initiés |
| `market_data_get_earnings_calendar` | Publications attendues ou passées |
| `market_data_get_market_status` | État de la séance |
| `market_data_refresh_symbol` | Forcer une mise à jour (`await` ou `background`) |
| `market_data_service_health` | État du service |
| `market_data_capabilities` | Ce qui est accessible et ce qui ne l'est pas |

Les descriptions sont rédigées **pour l'agent** : elles énoncent ce que l'outil
renvoie, mais aussi ce qu'il ne peut pas renvoyer. Un agent qui ignore que les
objectifs de cours sont inaccessibles conclurait qu'aucun analyste n'en publie.

L'agent d'Aurion tournera dans le même processus et importera ces outils
directement ; `POST /api/market-data/tools` existe pour un agent hébergé
ailleurs.

---

## 14. Monitoring

`GET /api/market-data/health` ou `npm run market-data -- health` répond à cinq
questions :

1. **Quota** — consommation de la minute, ventilée par priorité ; créneaux
   restants pour une demande prioritaire et pour la synchronisation ; valeur
   annoncée par le fournisseur ; état de la pause.
2. **Progression** — par jeu de données : titres éligibles, couverts, vides,
   payants, en échec, en attente, périmés ; pourcentage d'avancement ;
   prochaine échéance.
3. **Couverture** — catalogue, titres cotés, répartition par niveau
   d'enrichissement, nombre de profils, de jeux de fondamentaux et de cours
   obtenus, étendue de l'historique.
4. **Jeux globaux** — statut, âge, nombre d'éléments, échéance.
5. **Erreurs par endpoint** — appels, taux d'échec, durée moyenne, ventilation
   par classe d'erreur sur 24 heures. « 400 refus `premium` » est un état
   stable ; « 400 erreurs réseau » est une panne.

Les **avertissements** signalent les situations où la base peut induire en
erreur : catalogue jamais synchronisé, jours fériés inconnus (donc planification
des clôtures à l'aveugle), synchronisation en pause, jeu de données bloqué.

---

## 15. Ligne de commande

```bash
npm run market-data -- health                  # état complet
npm run market-data -- quota                   # quota de la minute
npm run market-data -- capabilities            # carte des capacités
npm run market-data -- capabilities --probe    # teste réellement les endpoints (~16 appels)
npm run market-data -- sync-state              # avancement des tâches
npm run market-data -- refresh AAPL            # rafraîchit un titre
npm run market-data -- refresh AAPL --background
npm run market-data -- screener '{"conditions":[{"field":"peTtm","operator":"lt","value":15}]}'
npm run market-data -- purge --confirm         # supprime toutes les données du fournisseur

npm run market-data:sync                       # boucle de synchronisation
npm run market-data:sync -- --once             # un seul passage
npm run market-data:sync -- --job=catalog      # catalogue seul
npm run market-data:sync -- --job=enrichment   # enrichissement seul
```

`capabilities --probe` sert à détecter deux situations : une capacité déclarée
accessible qui ne l'est plus, et une capacité déclarée payante devenue
accessible après un changement d'offre.

---

## 16. Modèle de données

27 tables, migration initiale dans `prisma/migrations`.

**Catalogue** — `exchanges`, `symbols`, `symbol_peers`.

**Données de marché** — `company_profiles`, `fundamentals` (colonnes typées pour
le screener + réponse brute et séries en JSON), `latest_quotes`,
`daily_closes` (historique constitué).

**Analystes et initiés** — `recommendation_trends`, `recommendation_summaries`,
`earnings_surprises`, `earnings_summaries`, `insider_transactions`,
`insider_sentiments`, `insider_summaries`, `sec_filings`.

**Actualités** — `news_articles`, `news_links` (un article peut concerner
plusieurs titres).

**Calendriers** — `earnings_events`, `ipo_events`, `market_holidays`,
`market_session_states`.

**Exploitation** — `data_coverage` (fraîcheur et complétude par titre et par
jeu : à la fois ordonnanceur du worker, source des métadonnées de fraîcheur et
support des filtres du screener), `dataset_states`, `quota_windows`,
`api_calls`, `sync_jobs`, `service_control`.

Conventions : ratios en décimal, unités portées par les noms
(`marketCapMillions`, `changeRatio`), prix en `Decimal` (aucun arrondi binaire
sur une valeur monétaire), `fetched_at` toujours distinct de la date de la
donnée, colonne `source` sur les tables principales pour préparer l'arrivée
d'autres fournisseurs.

Les agrégats (consensus, moyenne des surprises, sentiment d'initiés sur trois
mois) sont **dérivés à l'écriture** depuis les lignes de détail : un agrégat ne
peut donc jamais contredire ses propres composants.

---

## 17. Extensibilité

Le service ne connaît que l'interface `MarketDataProvider`
(`src/lib/market-data/providers/types.ts`). Ajouter un fournisseur :

1. implémenter l'interface, en normalisant les unités à la frontière (ratios en
   décimal, dates en `Date`, `null` pour les absences) ;
2. déclarer sa carte de capacités (`available`, `premium`, `unsupported`) ;
3. l'enregistrer dans `src/lib/market-data/providers/index.ts` ;
4. renseigner `MARKET_DATA_PROVIDER`.

Aucun service métier, aucun dépôt, aucune route n'a à changer. C'est par là que
passera, le jour venu, la récupération d'un historique de cours profond — le
seul vrai manque de l'offre gratuite.

---

## 18. Tests

```bash
npm test          # 128 tests
npm run typecheck
npm run lint
```

La suite ne touche pas la base de données : le client Prisma est instancié
paresseusement. Ce qui est couvert est ce qui peut casser **silencieusement** :

- conversions d'unités — une erreur ne lève aucune exception, elle produit des
  chiffres plausibles mais faux d'un facteur cent ;
- datation des séances — un cours rattaché à la mauvaise séance entre
  définitivement dans un historique qu'aucun appel ne permettra de
  reconstituer ;
- traduction des requêtes de screening, y compris le refus des champs inconnus ;
- qualification de la fraîcheur et des trois types d'absence ;
- classement de l'univers (nature d'instrument, niveau d'enrichissement) ;
- contrat des outils de l'agent, descriptions comprises.

Les valeurs de test sont celles réellement renvoyées par Finnhub le 6 décembre
2026. Tester sur des valeurs inventées n'aurait pas détecté que les marges sont
des pourcentages et les ratios d'endettement non.

---

## 19. Conditions d'utilisation

Les [conditions de Finnhub](https://finnhub.io/terms-of-service) encadrent
l'usage de ces données. Trois points structurent l'exploitation :

- **Usage personnel.** Les offres personnelles sont « strictement réservées à
  un usage personnel ». Elles ne couvrent ni un usage professionnel, ni une
  entreprise, ni un professionnel des marchés. Aurion est une application
  personnelle, non commerciale, destinée au paper trading.
- **Aucune redistribution.** Interdiction de redistribuer ou de partager
  l'accès aux données, « ou aux résultats dérivés de ces données », avec un
  tiers sans accord écrit. Concrètement : pas d'exposition publique des routes
  du service, pas d'export de la base.
- **Suppression à la fin de l'accès.** « Toutes les données doivent être
  supprimées si votre abonnement à ces données prend fin. » D'où la commande
  `npm run market-data -- purge --confirm`, qui vide le catalogue, les
  profils, les fondamentaux, les cours, l'historique, les analystes, les
  initiés, les actualités et les calendriers.

Le stockage local pendant la durée de l'accès n'est pas restreint par ces
conditions, et c'est ce qui rend le service possible : construire la base est
le seul moyen de faire tourner un screener exhaustif sous un quota de 60 appels
par minute. Les fenêtres de conservation (`MARKET_DATA_RETENTION_*`) bornent
néanmoins l'accumulation.

Mention à afficher dès que ces données apparaissent dans l'interface :
**« Data provided by Finnhub »**.

---

## 20. Limitations connues, en un coup d'œil

- Aucun historique de cours antérieur à la mise en service, et aucun indicateur
  technique.
- Aucune estimation prospective d'analystes, aucun objectif de cours, aucun
  relèvement ni abaissement de recommandation.
- Aucun volume de séance (seules les moyennes 10 jours et 3 mois).
- Aucune donnée hors États-Unis, aucune conversion de devise.
- Aucun calendrier macroéconomique, aucun dividende ni division en tant
  qu'événement daté.
- Aucune composition d'indice, donc pas de filtre « titres du S&P 500 ».
- Aucune moyenne sectorielle de référence : les comparaisons sectorielles sont
  calculées sur notre propre base.
- Secteurs selon la nomenclature Finnhub, qui n'est pas du GICS, et obtenus au
  prix d'un appel par titre.
- Complétude des fondamentaux très inégale : 19 métriques pour une
  micro-capitalisation ou un ETF, jusqu'à 97 pour une mid-cap. `metricCount` et
  `minMetricCount` servent à en tenir compte.
- Les ETF n'ont pas de profil d'entreprise : `profile2` renvoie un objet vide.
