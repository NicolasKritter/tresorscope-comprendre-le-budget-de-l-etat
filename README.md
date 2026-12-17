# TrésorScope — cockpit du budget de l'État

TrésorScope est une application interactive pour comprendre le budget de l'État : recettes, dépenses et comptes de la protection sociale. On y explore les chiffres, et un simulateur permet de modifier le budget pour voir l'effet sur le déficit. L'interface est en français.

Lien de l'application live : [TrésorScope Cockpit du budget de l'État](https://nicolaskritter.github.io/tresorscope-comprendre-le-budget-de-l-etat/cockpit)

## Sources des données

Les données utilisées proviennent uniquement de données publiques officielles, comme celles publiées sur [budget.gouv.fr](https://www.budget.gouv.fr) et [data.gouv.fr](https://www.data.gouv.fr). Aucune donnée de tiers n'est utilisée.

Il s'agit d'une version 1 du projet : les données et les fonctionnalités sont susceptibles d'évoluer.

## Lancer l'application

Il faut Node.js et [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev          # serveur de dev sur http://localhost:3000 (DISABLE_HMR=1 désactive le rechargement à chaud)
pnpm test         # Vitest ; un seul fichier : pnpm test --include src/app/shared/ui/formatters.spec.ts
pnpm lint
pnpm build        # build de production (SSR)
pnpm serve:ssr:app
```

Puis ouvrir [http://localhost:3000](http://localhost:3000) dans un navigateur.

`GEMINI_API_KEY` dans `.env.example` vient du squelette AI Studio ; rien dans le code n'appelle Gemini pour l'instant.

## Organisation du code

Angular 21, composants standalone, signals, `OnPush`, Tailwind 4. Le routeur Angular sert quatre routes chargées à la demande : cockpit, explorer, challenges (qui héberge le simulateur) et sources.

| Couche | Emplacement | Règle |
|---|---|---|
| Infrastructure | `src/app/core/` — `layout/top-bar`, `storage/` (`idb-storage`, `local-json-storage`, `storage-notices`) | Coquille globale de l'application et persistance navigateur uniquement. |
| Domaine partagé | `src/app/shared/domain/` — `models/`, `budget.store`, `budget-summaries/`, `pib-input`, `social-financing` | Entités transverses et calculs purs. Pas d'Angular, de signals ni de DOM dans les `budget-summaries`. Tableaux simples en entrée, résultats en sortie. Testé unitairement. |
| UI partagée | `src/app/shared/ui/` — `chart-geometry/`, `formatters`, `social-financing-panel` | Primitives d'interface réutilisables, géométrie SVG/canvas et formatage des nombres. |
| Tranches verticales | `src/app/domains/` — `cockpit/`, `explorer/`, `challenges/` (dont `gamification.store` et le `logic/` du simulateur), `sources-import/` (dont le `logic/` des CSV) | Un `*.page.ts` par tranche, avec des composants `ui/` et un `logic/` pur ; templates, état d'interface (sélection, survol, dépliage) et gestionnaires légers. |

Données : trois CSV embarqués dans `public/assets/aistudio/` (recettes PLF25, dépenses PLF25 par destination, comptes de la protection sociale). L'utilisateur peut importer d'autres années depuis l'interface.

## Persistance

Tout se passe dans le navigateur et est protégé pour le rendu côté serveur (SSR).

- Jeux de données importés par année : IndexedDB (`tresorscope_budget_db`).
- PIB par année : localStorage `tresorscope_pib_by_year_v1`. Gamification : `tresorscope_gamification_v1`. Incrémenter le suffixe de version quand la forme des données stockées change.
- La persistance est best-effort : en cas d'échec d'écriture (quota, navigation privée), l'application continue de fonctionner en mémoire et affiche un bandeau d'avertissement.

## Formats de nombres

Utiliser `src/app/shared/ui/formatters.ts` pour tout affichage et toute lecture de montants et de pourcentages. `parseFlexibleDecimal` accepte `2973.4`, `2 973,4`, `1.234,56` et `1,234.56`.
