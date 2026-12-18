# Rapport — Projet TaskTimer

- **Nom :** Damien Chabal
- **Classe :** CID3B
- **Enseignant :** Lymberis
- **Date :** 11.12.2026
- **Version :** 1.2

---

## Sommaire

1. Introduction et contexte
2. Mise en place de l’environnement
3. Analyse initiale de l’application
4. Concept de test
5. Stratégie et plan de test
6. Implémentation et exécution des tests
7. Résultats et analyse
8. Corrections et vérification
9. Conclusion et bilan
10. Annexes et fichiers remis

---

## 1. Introduction et contexte

- **Application :** TaskTimer est une application web de gestion de tâches avec un backend **Node.js / Express / Mongoose / MongoDB** et un frontend **Vue 3 / Vite** relié à l’API via `/api`.
- **Mandat :** Dans le module 450, j’évalue la version buggée `TaskTimer_Bugged` en tant qu’ingénieur QA.
- **Objectifs :** installer et vérifier l’environnement, analyser les anomalies avant correction, définir le concept/la stratégie/le plan de test, automatiser les tests, puis corriger et vérifier les bugs.
- **Règle suivie :** *comprendre avant de tester, tester avant de corriger*. Aucun fichier de code source applicatif (`backend/src/*`, `frontend/src/*`) n’a été modifié à ce stade.

---

## 2. Mise en place de l’environnement

### 2.1 Matériel, système, versions et outils

- **PC / OS :** Windows 11 `x64`, Intel Core i5-13500, 32 Go RAM
- **Node.js / npm :** `v24.18.0` / `11.16.0`
- **Backend :** Express `^4.19.2`, Mongoose `^8.6.0`, dotenv, cors, morgan
- **Frontend :** Vue `^3.4.0`, Vite `^5.0.0` (`v5.4.21`)
- **Base de données :** **MongoDB `8.0.6` via Docker Desktop** (conteneur `mongo`, port `27017->27017`, `mongosh 2.5.0`)
- **Outils :** Git Bash, PowerShell (`npm.cmd`), Chromium (DevTools), éditeur de code

### 2.2 Installation et lancement

1. **MongoDB (Docker Desktop) :** vérifier que le conteneur `mongo` tourne sur le port `27017` et tester la connexion (secrets masqués) :
   ```bash
   docker ps
   docker exec mongo mongosh "mongodb://<USER>:<PASSWORD>@127.0.0.1:27017/tasktimer_test?authSource=admin" --quiet --eval "db.runCommand({ ping: 1 })"
   ```
2. **Backend (Git Bash) :**
   ```bash
   cd backend
   cp .env.example .env
   npm i
   npm run dev                              # mode démo (charge backend/.env -> tasktimer)
   # OU pour les tests isolés :
   node --env-file=.env.test src/index.js   # mode test (charge backend/.env.test -> tasktimer_test)
   ```
3. **Frontend (2e terminal Git Bash) :**
   ```bash
   cd frontend
   npm i
   npm run dev
   ```

### 2.3 Variables d’environnement et base de test

Le conteneur Docker `mongo` demande une authentification (`authSource=admin`). Les identifiants sont masqués (`<USER>`, `<PASSWORD>`).

- **Démo (`backend/.env`, chargé par `npm run dev`) :**
  ```env
  MONGODB_URI=mongodb://<USER>:<PASSWORD>@127.0.0.1:27017/tasktimer?authSource=admin
  PORT=3000
  ```
- **Test isolé (`backend/.env.test`, modèle dans `backend/.env.test.example`) :**
  ```env
  MONGODB_URI=mongodb://<USER>:<PASSWORD>@127.0.0.1:27017/tasktimer_test?authSource=admin
  PORT=3000
  ```

**Distinction :** `tasktimer` sert uniquement à la démonstration (aucun test destructif). `tasktimer_test` est activée explicitement via `node --env-file=.env.test src/index.js` lors des tests manuels et automatisés (Node.js v24 charge `.env.test` avant `dotenv.config()`, qui ne l’écrase pas).

### 2.4 Vérification du démarrage de l’API et de l’interface

1. **Incident initial (25.11.2026 — `P-ENV-01`) :** sans authentification dans `.env`, MongoDB renvoyait `Command find requires authentication`, et le middleware buggé (`server.js:14`) répondait `HTTP 200 {"error":"Something went wrong"}`.
2. **Après ajout de l’authentification (09.12.2026 — `P-ENV-03`, `P-ENV-04`) :**
   - **Démo (`tasktimer`) :** `GET http://127.0.0.1:3000/api/tasks` → **`HTTP 200`**, corps **`[]`**.
   - **Test isolé (`tasktimer_test`) :** appel direct `:3000/api/tasks` → **`200 []`** ; via proxy Vite `:5173/api/tasks` → **`200 []`**.
   - **Navigateur (`http://localhost:5173`) :** clic sur `Create task` → `GET /api/tasks` `200 []` → affiche `No tasks yet.`.

- `P-ENV-01` (démarrage initial + erreur auth) : ![P-ENV-01](images/frontback.png)
- `P-ENV-02` (premier affichage UI) : ![P-ENV-02](images/interface.png)
- `P-ENV-03` (traces Docker, `mongosh`, démo & test) : [P-ENV-03_mongodb_et_demo.txt](preuves/P-ENV-03_mongodb_et_demo.txt)
- `P-ENV-04` (UI nominale sur `tasktimer_test`) : ![P-ENV-04](images/P-ENV-04_ui_nominal.png)

### 2.5 Difficultés et solutions

- **PowerShell bloque `npm` :** résolu avec **Git Bash** (ou `npm.cmd`).
- **`copy` non reconnu sous Git Bash :** remplacé par `cp .env.example .env`.
- **`GET /api/tasks` renvoyait `200 { error }` :** ajout de l’authentification Docker (`?authSource=admin`) dans `.env` et `.env.test`.

---

## 3. Analyse initiale de l’application

### 3.1 Composants et exploration UI / API

- **Backend (`backend/src/`) :** `index.js` et `db/mongo.js` (démarrage + MongoDB), `server.js` (Express + middleware d’erreur renvoyant `200`), `routes/tasks.js` (routes CRUD), `services/taskService.js` (requêtes Mongoose), `models/task.js` (schéma avec `priority: Number`), `utils/validation.js` (`validateTaskPayload` toujours `true`).
- **Frontend (`frontend/src/`) :** `App.vue` (formulaire, liste, édition, suppression, `#errors`), `vite.config.js` (proxy `/api` → `:3000`), `index.html`.
- **Exploration réalisée (09.12.2026 sur `tasktimer_test`) :** tests HTTP réels + vérifications MongoDB (`P-API-01`), puis parcours complet dans Chromium (création vide/remplie, édition, suppression, rechargements et charte UI — `P-UI-01` et captures `P-B05-*` à `P-B07-*`).

#### Écarts observés face à la charte UI

| Élément | Attendu  | Observé dans le navigateur (`P-ENV-04`, `P-B05-02`) |
| :--- | :--- | :--- |
| Bouton principal | `+ Ajouter une tâche`, `#007BFF` (survol `#0056b3`) | `Create`, fond vert `#2ecc71`, pas de survol `#0056b3` |
| Bouton liste | Libellé français (`Afficher les tâches`), bleu | `Create task` (trompeur, appelle `loadTasks`), vert `#2ecc71` |
| Libellés & priorités | Français (`Modifier`, `Supprimer`, `Faible`/`Moyenne`/`Élevée`) | Anglais (`Edit`, `Delete`, `Save`, `Cancel`, `No tasks yet.`), `[medium]` brut |
| Police & titre | `Arial` ou `Roboto`, `14 px` | `Times New Roman`, `12 px` ; onglet `TaskTimer (Bug)` |
| Bloc `#errors` | `#c1121f` sur `#ffeef0`, `Erreur : [msg]` sous l’action | `#333` sans fond `#ffeef0`, non alimenté sur `POST`/`PUT`/`DELETE` |
| Liste | Mise à jour uniquement après succès API | Mises à jour optimistes avant réponse API |

### 3.2 Anomalies observées avant les tests automatisés

> **Environnement :** Windows 11, Node `v24.18.0`, API `:3000`, UI `:5173`, MongoDB Docker `mongo:8.0.6` (`tasktimer_test`).
>
> **Note gravité (ANA4) :** selon le cahier des charges, **Bloquante** ne s’applique que si l’app ou les tests sont impossibles. Comme l’app démarre, `GET` répond `200` et les tests tournent sur `tasktimer_test`, les défauts cassant une fonction essentielle (création, édition, suppression) ou les données sont classés **Élevée** (avec **priorité Haute** pour leur urgence de correction).

| ID | Composant | Étapes | Attendu | Observé | Gravité / Priorité | Statut |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **B-01** | Validation / API | `POST /api/tasks` avec titre vide (`validateTaskPayload({})`) | `400` et rien en DB | `201` et tâche vide enregistrée en DB | Élevée / Haute | Ouvert |
| **B-02** | Modèle / API | `POST` ou `PUT` avec priorité `"medium"` / `"high"` | `201` / `200` | `500` (`CastError` sur `Number`), DB inchangée | Élevée / Haute | Ouvert |
| **B-03** | Service / Modèle | `PUT` sans `description` sur une tâche existante | `createdAt` inchangé, `updatedAt` mis à jour, `description` vidée | `200`, mais `createdAt` écrasé, `updatedAt` figé, `description` gardée | Moyenne / Moyenne | Ouvert |
| **B-04a** | Middleware erreur | `POST /api/tasks` avec JSON mal formé | `400` + `{ error }` | `200` `{"error":"Something went wrong"}` | Élevée / Haute | Ouvert |
| **B-04b** | Erreur interne | Simuler panne DB (sans auth) et appeler `GET` et `DELETE` | `500` + `{ error }` | `GET` → `200` `{ error }`, `DELETE` → `204` vide | Élevée / Haute | Ouvert |
| **B-04c** | Routes API | `PUT` et `DELETE` sur un ID inexistant | `404` sur les deux | `PUT` → `200 null`, `DELETE` → `204` vide | Élevée / Haute | Ouvert |
| **B-05** | Frontend création | Cliquer `Create` (vide puis valide), puis recharger | Validation UI ou erreur visible, liste intacte | `POST` → `500`, pas d’erreur affichée, ajout optimiste perdu au reload | Élevée / Haute | Ouvert |
| **B-06** | Frontend édition | Modifier une tâche (`Edit` → `Save`), puis recharger | `PUT` sur l’ID de la tâche (`200`) et sauvegarde DB | Envoie `PUT .../0` (`400`), affiche modifié, perdu au reload | Élevée / Haute | Ouvert |
| **B-07** | Frontend suppression | Cliquer `Delete`, puis recharger | `DELETE` sur l’ID (`204`) et suppression DB | Envoie `GET` (`200`), masque la tâche, réapparaît au reload | Élevée / Haute | Ouvert |
| **B-08** | UI / Charte | Comparer l’interface (libellés, couleurs, police, `#errors`) à l’Annexe A | Français, charte bleue, Arial/Roboto `14px`, `#errors` rouge | Anglais (`Create task`, `Edit`, `Delete`), vert, Times New Roman `12px` | Moyenne / Moyenne | Ouvert |

**Captures clés de la reproduction UI (`B-05`, `B-06`, `B-07`) :**
- `P-B05-01` (soumission vide) / `P-B05-02` (création optimiste malgré `500`) / `P-B05-03` (vide au reload) :
  ![P-B05-01](images/P-B05_soumission_vide.png) ![P-B05-02](images/P-B05_creation_optimiste.png) ![P-B05-03](images/P-B05_apres_rechargement.png)
- `P-B06-01` (avant edit) / `P-B06-02` (affiché modifié malgré `400`) / `P-B06-03` (inchangé au reload) :
  ![P-B06-01](images/P-B06_avant_edit.png) ![P-B06-02](images/P-B06_apres_save.png) ![P-B06-03](images/P-B06_apres_rechargement.png)
- `P-B07-01` (masqué après `Delete` en `GET`) / `P-B07-02` (réapparu au reload) :
  ![P-B07-01](images/P-B07_apres_delete.png) ![P-B07-02](images/P-B07_apres_rechargement.png)

### 3.3 Hypothèses vs anomalies reproduites

Toutes les hypothèses formulées le 25.11.2026 lors de la lecture de code (`B-01` DB, `B-03`, `B-04c`, `B-05`, `B-06` UI, `B-07`, `B-08`) ont été **reproduites et confirmées dynamiquement le 09.12.2026** sur `tasktimer_test` (voir preuves `P-API-01`, `P-UI-01` et captures ci-dessus).

- **Seul point encore à capturer en Étape 4 (E2E) :** le rendu visuel du bloc `#errors` (`Erreur : Load failed`, `color:#333`) lors d’une panne réseau simulée dans Playwright.

---

## 4. Concept de test

*(Document de référence complet : `docs/TESTING.md`.)*

### 4.1 Objectifs
- Vérifier les critères de réception **CR-1 à CR-6**, le **contrat API** (§4 du CDC) et la **charte UI** (Annexe A).
- Reproduire automatiquement les anomalies `B-01` à `B-08` sur `TaskTimer_Bugged` avant correction.
- Mettre en place des tests reproductibles (unitaires, intégration, E2E, sécurité et performance) sur base isolée.
- Valider les corrections en Étape 5 avec preuves avant/après et 0 régression.

### 4.2 Périmètre et exclusions
- **Inclus :** validation (`validation.js`), modèle/service Mongoose (`task.js`, `taskService.js`), API REST (`GET/POST /api/tasks`, `PUT/DELETE /api/tasks/:id`, erreurs `400/404/500`), interface Vue 3 (`App.vue`, charte Annexe A), 1 test de performance (`GET /api/tasks`) et 1 test de sécurité (rejet d’entrées invalides sans modification DB).
- **Exclus :** `GET /api/tasks/:id` (hors périmètre obligatoire §4), authentification applicative (inexistante), champ `dueDate` (non spécifié), autres stacks (AdonisJS/Prisma/SQL), déploiement cloud et navigateurs anciens.

### 4.3 Types et niveaux de tests

| Type / Niveau | Cible et isolation | Minimum attendu (CDC) |
| :--- | :--- | :--- |
| **Unitaires (auto)** | `validateTaskPayload()` isolée (sans DB, réseau ni UI) | Suite automatisée couvrant cas valides, invalides et limites |
| **Intégration API (auto)** | Routes Express + Mongoose sur `tasktimer_test` (codes HTTP, JSON, DB) | Au moins 3 tests (valide, invalide, erreur attendue) |
| **E2E & UI (auto)** | Interface Vue 3 + proxy `/api` + backend sur `tasktimer_test` | Au moins 2 parcours (1 succès + 1 erreur) + contrôle Annexe A |
| **Sécurité (auto)** | Rejet d’entrées invalides / opérateurs NoSQL / JSON cassé / dates falsifiées | Au moins 1 test prouvant 0 modification en base |
| **Performance (auto)** | Temps de réponse et taux d’erreur sur `GET /api/tasks` sous charge | Au moins 1 tir reproductible avec seuil justifié *avant* exécution |
| **Non-régression** | Réexécution complète après chaque correction (Étape 5) | 100 % au vert après corrections |

### 4.4 Risques, impacts et liens avec les anomalies

| Risque | Impact utilisateurs / données | Gravité / Priorité | Anomalies liées | Tests prévus |
| :--- | :--- | :--- | :--- | :--- |
| **R-01 — Type `priority` incompatible** | Création et modification conformes impossibles (`500`) | Élevée / Haute | B-02 | Intégration API, E2E |
| **R-02 — Validation absente** | Données invalides enregistrées en DB, faille d’intégrité | Élevée / Haute | B-01 | Unitaires, API, Sécurité, E2E |
| **R-03 — CRUD frontend désynchronisé** | Fausses confirmations, modifications/suppressions non sauvées | Élevée / Haute | B-05, B-06, B-07 | E2E |
| **R-04 — Codes HTTP / erreurs faux** | Erreurs client/serveur/404 masquées en `200` ou `204` | Élevée / Haute | B-04a, B-04b, B-04c | Intégration API, Sécurité |
| **R-05 — Horodatages et `PUT` faussés** | `createdAt` écrasé, `updatedAt` figé, `description` non vidée | Moyenne / Moyenne | B-03 | Intégration API |
| **R-06 — Gestion d’erreurs UI cassée** | Erreurs avalées, formulaire vidé, message invisible | Élevée / Haute | B-05, B-08 | E2E |
| **R-07 — Interface hors charte / anglais** | Libellés trompeurs (`Create task`), couleurs/police non conformes | Moyenne / Moyenne | B-08 | E2E / UI |
| **R-08 — Lenteur `GET /api/tasks`** | Latence élevée ou erreurs en accès concurrent | Faible / Basse | *(à mesurer)* | Performance |
| **R-09 — Pollution base de démo** | Perte de données de démo, tests non reproductibles | Moyenne / Haute | *(isolé via `.env.test`)* | Smoke check + garde-fou `_test` |

### 4.5 Ressources, données et environnement de test
- **Environnement :** même poste Windows 11 / Node `v24.18.0` / MongoDB Docker `mongo:8.0.6`.
- **Isolation DB :** tous les tests utilisent **`tasktimer_test`** (`backend/.env.test`). Un garde-fou vérifie que le nom de la base se termine par `_test` avant tout nettoyage (`deleteMany`), afin de protéger la base de démo `tasktimer`.
- **Jeux de données réinitialisables :**
  1. **Nominal (3 tâches) :** priorités `high`, `medium`, `low`, avec description remplie, vide et omise.
  2. **Invalides & limites :** titre vide `""`, espaces `"   "`, priorité invalide `"urgent"` / `1`, JSON mal formé, ID invalide `"0"`, ID valide inexistant `507f191e810c197299999999`, falsification `createdAt`, opérateur NoSQL `{"$ne": ""}` et chaîne XSS.
  3. **Charge (performance) :** 100 tâches générées de façon déterministe avant le tir `GET /api/tasks`.

### 4.6 Critères d’entrée et de sortie mesurables
- **Critères d’entrée :** Docker `mongo` actif, dépendances installées, `tasktimer_test` accessible, version initiale figée dans Git avant toute correction.
- **Critères de sortie — Phase 1 (avant correction) :** 100 % des tests exécutés sans erreur technique ; les échecs fonctionnels révélant `B-01` à `B-08` sont documentés avec preuves.
- **Critères de sortie — Phase 2 (après correction) :**
  - **100 %** des tests unitaires, d’intégration API et E2E réussis (`0` échec, `0` régression).
  - **0** anomalie **Bloquante** ou **Élevée** ouverte ; CR-1 à CR-6, contrat API et Annexe A respectés.
  - **Sécurité :** 100 % des entrées invalides rejetées en `400` avec **0** modification en base.
  - **Performance (`GET /api/tasks`, 100 tâches, 200 req, concurrence 10) :** **0 %** d’erreurs HTTP, **p50 < 50 ms**, **p95 < 150 ms** *(seuils locaux justifiés avant exécution ; tout écart sera analysé)*.
  - **Couverture :** mesurée via V8 et commentée avec ses limites (sans confondre taux de couverture et qualité des tests).

---

## 5. Stratégie et plan de test

### 5.1 Approche basée sur les risques et priorisation justifiée
Les tests ciblent d’abord les risques de gravité **Élevée / priorité Haute** (`R-01` à `R-04`, `R-06` : CRUD, validation, codes HTTP, erreurs UI), car ce sont eux qui cassent les fonctions principales ou corrompent les données. Les risques **Moyenne** (`R-05` horodatages, `R-07` charte UI) viennent ensuite, puis **Basse** (`R-08` performance) une fois le comportement fonctionnel connu.

### 5.2 Outils et justification

| Outil | Rôle | Justification |
| :--- | :--- | :--- |
| **Vitest** (+ `@vitest/coverage-v8`) | Tests unitaires, intégration, sécurité, couverture | Supporte nativement l’ESM (`"type": "module"`) et l’écosystème Vite du projet, rapide et sans config lourde. |
| **Supertest** | Requêtes HTTP sur Express | Teste directement `app` (`server.js`) avec assertions simples sur codes HTTP et JSON, sans conflit de port. |
| **Playwright** | Tests E2E navigateur & charte UI | Pilote un vrai Chromium, gère les attentes automatiques, simule les erreurs réseau (`500`) et génère des captures de preuve. |
| **Autocannon** | Test de performance (`GET /api/tasks`) | CLI Node.js léger, reproductible par script npm, mesure p50/p95/p99, débit et erreurs. |
| **`mongosh` (Docker)** | Vérification directe de la base | Permet de contrôler l’état réel de `tasktimer_test` indépendamment de l’API. |

### 5.3 Ordre d’exécution et justification
Les tests sont lancés **du plus rapide et isolé au plus intégré** (principe *fail-fast*) :
1. **Smoke check environnement** : vérifier Docker `mongo`, `tasktimer_test` et `GET /api/tasks => 200 []` (`R-09`).
2. **Tests unitaires (`validation.js`)** : retour en quelques millisecondes sans DB (`R-02`).
3. **Tests d’intégration API** : vérifier le contrat HTTP et la persistance avant de tester l’UI (`R-01`, `R-02`, `R-04`, `R-05`).
4. **Tests de sécurité API** : contrôler le rejet des entrées malveillantes sans écriture DB (`R-02`, `R-04`).
5. **Tests E2E & charte UI (Playwright)** : valider les parcours complets navigateur (`R-01`, `R-03`, `R-06`, `R-07`).
6. **Test de performance (`Autocannon`)** : mesurer `GET /api/tasks` sur 100 tâches (`R-08`).
7. **Retests & non-régression (Étape 5)** : relancer les tests ciblés puis toute la suite après chaque correction.

### 5.4 Scénarios couvrant CRUD, erreurs et limites pertinentes

- **Validation unitaire :** payload nominal (`low`/`medium`/`high`, avec ou sans description), titre vide ou composé d’espaces, priorité manquante ou hors liste.
- **CRUD API nominal & limites :** création (`201`), lecture (`200`), modification `PUT` avec contrôle de `createdAt`/`updatedAt` et vidage de `description` absente (`200`), suppression (`204`).
- **Erreurs API :** données invalides (`400`), ID mal formé (`400`), JSON mal formé (`400`), ObjectId valide inexistant sur `PUT`/`DELETE` (`404`), erreur interne DB (`500`), sans jamais modifier la base.
- **Parcours E2E & charte UI :** cycle CRUD complet avec persistance après rechargement, gestion d’erreur (validation + `500` simulée, liste intacte, saisie gardée) et vérification visuelle Annexe A.
- **Sécurité & performance :** rejet d’une entrée invalide/opérateur NoSQL sans modification DB ; tir reproductible sur `GET /api/tasks` (100 tâches, 200 requêtes, concurrence 10).

### 5.5 Cas de test détaillés et conditions de réussite

Base isolée `tasktimer_test` réinitialisée avant chaque test d’intégration, E2E, sécurité et performance.

| ID / Exigence / Anomalie | Niveau / Priorité | Préconditions & données | Étapes | Résultat attendu | Statut |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-01** / CR-2 / B-01 | Unitaire / Haute | Isolé ; `{"title":"Tâche 1","priority":"medium","description":"Desc"}` | Appeler `validateTaskPayload` | Valide, `ok: true` | Échec |
| **TC-02** / CR-2 / B-01 | Unitaire / Haute | Isolé ; `title: ""`, `"   "`, `priority: "urgent"` ou `1` | Appeler `validateTaskPayload` sur chaque cas | Invalide, `ok: false` + message d’erreur | Échec |
| **TC-03** / CR-1 / B-02 | Intégration API / Haute | DB vide ; `{"title":"Tâche A","priority":"medium","description":"Test"}` | `POST /api/tasks` puis `GET /api/tasks` | `POST` `201` + tâche en DB ; `GET` `200` avec 1 tâche | Échec |
| **TC-04** / CR-2 / B-01 | Intégration API / Haute | DB vide ; `{"title":"","priority":"medium"}` | Envoyer `POST /api/tasks`, lire DB | `400` + `{ error }` ; `0` tâche en DB | Échec |
| **TC-05** / CR-5 / B-03 | Intégration API / Moyenne | 1 tâche avec `description: "Init"` ; `{"title":"Tâche A2","priority":"high"}` | Envoyer `PUT /api/tasks/:id` sans `description`, lire DB | `200`, `createdAt` inchangé, `updatedAt` mis à jour, `description: ""` | Échec |
| **TC-06** / CR-1 / B-04c | Intégration API / Haute | 1 tâche existante + ID inexistant `507f191e810c197299999999` | `DELETE` sur existante, puis `PUT` et `DELETE` sur ID inconnu | `204` sans corps, DB à `0`, puis `404` + `{ error }` | Échec |
| **TC-07** / Contrat API / B-04a | Intégration API / Haute | DB vide ; JSON cassé `{"title":"bad"` | Envoyer `POST /api/tasks` | `400` + `{ error }` ; `0` tâche en DB | Échec |
| **TC-08** / Contrat API / B-04b | Intégration API / Haute | Erreur DB simulée | Appeler `GET /api/tasks` et `DELETE /api/tasks/:id` | `500` + `{ error }` sur les deux ; DB inchangée | Échec |
| **TC-09** / Contrat API / B-06 | Intégration API / Haute | DB vide ; IDs invalides `"0"` et `"abc"` | Envoyer `PUT /api/tasks/0` et `DELETE /api/tasks/abc` | `400` + `{ error }` ; DB inchangée | Réussi |
| **TC-10** / CR-1, CR-3 / B-05..07 | E2E / Haute | UI `:5173`, DB vide ; `"Tâche E2E"`, `Moyenne` | Créer, recharger, modifier, recharger, supprimer, recharger | Tout persiste après rechargement ; priorité affichée `Moyenne` | Échec |
| **TC-11** / CR-2, CR-4 / B-05 | E2E / Haute | UI `:5173`, DB vide ; titre vide puis `500` simulée | Soumettre vide, puis valide avec API en `500` | `Erreur : [msg]` visible sous l’action, liste intacte, saisie gardée | Échec |
| **TC-12** / CR-3, CR-6 / B-08 | E2E / Moyenne | UI `:5173` avec 1 tâche et 1 erreur | Vérifier bouton, libellés, police et `#errors` | `+ Ajouter une tâche` `#007BFF`/`#0056b3`, Arial/Roboto `14px`, français, `#c1121f`/`#ffeef0` | Échec |
| **TC-13** / Sécurité / B-01, B-03 | Sécurité API / Haute | DB vide ; `{"title":{"$ne":""},"priority":"high"}` et `createdAt` forcé | Envoyer en `POST` et `PUT`, lire DB | Rejet `400` + `{ error }`, dates serveur protégées, `0` modif DB | Échec |
| **TC-14** / Perf / R-08 | Performance / Basse | 100 tâches dans `tasktimer_test` | Autocannon : 200 req `GET /api/tasks`, concurrence 10 | `0 %` d’erreur, `p50 < 50 ms`, `p95 < 150 ms` | À exécuter |

---

## 6. Implémentation et exécution des tests

### 6.1 Architecture et fichiers des tests

```text
backend/
├── vitest.config.js                      # Config Vitest (loadEnv, séquentiel, couverture V8)
└── tests/
    ├── setup/
    │   ├── loadEnv.js                    # Charge backend/.env.test avant import Express/Mongoose
    │   └── testDb.js                     # Connexion isolée, garde-fou *_test, reset & fixtures
    ├── unit/validation.test.js           # 24 tests unitaires (TC-01, TC-02)
    ├── integration/tasks.api.test.js     # 7 tests intégration API (TC-03 à TC-09)
    └── security/tasks.security.test.js   # 4 tests sécurité API (TC-13)
frontend/
├── playwright.config.js                  # Config Playwright (Chromium, lance API test + Vite)
└── e2e/tasks.e2e.spec.js                 # 3 tests E2E & charte UI (TC-10 à TC-12)
```

*(Le script de performance `backend/tests/perf/get-tasks.perf.js` reste à implémenter.)*

### 6.2 Commandes, configuration et préparation des données

- **Prérequis :** conteneur Docker `mongo` actif (`127.0.0.1:27017`) pour les tests d’intégration, sécurité et E2E.
- **Isolation :** `testDb.js` force `backend/.env.test` (`tasktimer_test`) et bloque toute opération si la base ne finit pas par `_test`. `beforeEach` vide `tasks` avant chaque test.
- **Commandes :**
  - `backend/` : `npm run test:unit`, `npm run test:integration`, `npm run test:security`, `npm test` *(ou `npm.cmd` sous PowerShell)*
  - `frontend/` : `npm run test:e2e` *(ou `npm.cmd run test:e2e`)*

### 6.3 Tests unitaires
- **Fichier :** `backend/tests/unit/validation.test.js` (`24` tests, isolés sans DB ni réseau).
- **Résultat sur `TaskTimer_Bugged` (16.12.2026) :** **`0 / 24` réussis, `24` échecs** (`459 ms`).
- **Cause :** `validateTaskPayload()` retourne toujours `true` au lieu d’un objet `{ ok: true }` ou `{ ok: false, error }` (`B-01`).

### 6.4 Tests d’intégration API
- **Fichier :** `backend/tests/integration/tasks.api.test.js` (`7` tests avec Supertest sur `tasktimer_test`).
- **Résultat sur `TaskTimer_Bugged` (18.12.2026) :** **`1 / 7` réussi (`TC-09`), `6` échecs** (`763 ms`).
- **Détail :** `TC-09` (`400` sur IDs invalides) passe ; `TC-03` à `TC-06` échouent en `500` (`B-02`/`B-01`/`B-03`/`B-04c`) ; `TC-07` et `TC-08` renvoient `200` au lieu de `400`/`500` (`B-04a`/`B-04b`).

### 6.5 Tests E2E
- **Fichier :** `frontend/e2e/tasks.e2e.spec.js` (`3` parcours sur Chromium contre l’API `tasktimer_test`).
- **Résultat sur `TaskTimer_Bugged` (18.12.2026) :** **`0 / 3` réussis, `3` échecs**.
- **Cause :** les 3 scénarios échouent sur le bouton principal `+ Ajouter une tâche` introuvable (libellé actuel `Create`, prouvant `B-08` / `B-05`).

### 6.6 Performance
*Non réalisé à ce stade (`Autocannon` installé, script perf à écrire).*

### 6.7 Sécurité
- **Fichier :** `backend/tests/security/tasks.security.test.js` (`4` tests sur `tasktimer_test`).
- **Résultat sur `TaskTimer_Bugged` (18.12.2026) :** **`0 / 4` réussis, `4` échecs** (`579 ms`).
- **Analyse :** les injections NoSQL (`$ne`, `$gt`) et les dates falsifiées provoquent `500` (`B-01`/`B-02`) au lieu d’un rejet contrôlé `400` ; le JSON mal formé renvoie `200` au lieu de `400` (`B-04a`).

### 6.8 Preuves

| ID | Fichier | Commande & date | Résultat sur version initiale |
| :--- | :--- | :--- | :--- |
| **P-UNIT-01** | `docs/preuves/P-UNIT-initial.txt` | `npm.cmd run test:unit` | `24 failed / 24` |
| **P-INTEG-01** | `docs/preuves/P-INTEG-initial.txt` | `npm.cmd run test:integration` | `1 passed, 6 failed / 7` |
| **P-SEC-01** | `docs/preuves/P-SEC-initial.txt` | `npm.cmd run test:security` | `4 failed / 4` |
| **P-E2E-01** | `docs/preuves/P-E2E-initial.txt` | `npm.cmd run test:e2e` | `3 failed / 3` |

---

## 7. Résultats et analyse
*Non réalisé à ce stade.*

---

## 8. Corrections et vérification
*Non réalisé à ce stade.*

---

## 9. Conclusion et bilan
*Non réalisé à ce stade.*

---

