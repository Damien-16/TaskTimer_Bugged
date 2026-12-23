# TaskTimer

Damien Chabal · CID3B

25.11.2026 – 23.12.2026

Dimitrios Lymberis

## Sommaire

1. [Introduction et contexte](#1-introduction-et-contexte)
2. [Mise en place de l’environnement](#2-mise-en-place-de-lenvironnement)
3. [Analyse initiale de l’application](#3-analyse-initiale-de-lapplication)
4. [Concept de test](#4-concept-de-test)
5. [Stratégie et plan de test](#5-stratégie-et-plan-de-test)
6. [Implémentation et exécution des tests](#6-implémentation-et-exécution-des-tests)
7. [Résultats et analyse](#7-résultats-et-analyse)
8. [Corrections et vérification](#8-corrections-et-vérification)
9. [Conclusion et bilan](#9-conclusion-et-bilan)
10. [Annexes et fichiers remis](#10-annexes-et-fichiers-remis)

## 1. Introduction et contexte

DevFactory m’a demandé d’évaluer `TaskTimer_Bugged`, une application web de gestion de tâches (Vue 3 / Vite pour l’interface, Node.js / Express / Mongoose / MongoDB pour l’API).

J’ai suivi la démarche imposée — *comprendre avant de tester, tester avant de corriger* : mise en place de l’environnement, analyse et reproduction des anomalies sur la version initiale, rédaction du concept et du plan de test, automatisation et exécution de tous les tests avant correction, puis correction des anomalies et vérification de non-régression avec preuves avant/après.

## 2. Mise en place de l’environnement

J’ai travaillé sur Windows 11 avec Node.js `v24.18.0`, npm `11.16.0` et MongoDB `8.0.6` dans Docker Desktop (conteneur `mongo`, port publié `27017->27017`, `mongosh 2.5.0`).

Pour lancer le projet, j’installe les dépendances avec `npm i` dans `backend` et `frontend`, je copie `backend/.env.example` vers `backend/.env`, je vérifie que le conteneur `mongo` tourne, puis je lance `npm run dev` dans les deux dossiers (API sur `:3000`, interface sur `:5173`). Pour les tests, j’utilise une base isolée `tasktimer_test` via `backend/.env.test` (`node --env-file=.env.test src/index.js`, ou `npm run dev:test`) afin de ne jamais modifier la base de démonstration `tasktimer`.

Au premier lancement (`25.11.2026`), MongoDB refusait les requêtes car l’authentification (`?authSource=admin`) manquait dans `.env`, et le middleware d’erreur renvoyait `200 {"error":"Something went wrong"}` ([P-ENV-01][p-env-01], [P-ENV-02][p-env-02]). Après ajout des paramètres d’authentification (secrets masqués dans `backend/.env.test.example`) le `09.12.2026`, `GET /api/tasks` répond `200 []` en direct (`:3000`) comme via le proxy Vite (`:5173`), et l’interface affiche `No tasks yet.` ([P-ENV-03][p-env-03], [P-ENV-04][p-env-04]).

*(Difficultés documentées : sous Git Bash, j’ai utilisé `cp` à la place de `copy`, lancé `npm` depuis Git Bash ou `npm.cmd` sous PowerShell à cause de la politique d’exécution, et ajouté `?authSource=admin` pour le conteneur Docker.)*

## 3. Analyse initiale de l’application

### 3.1 Description des composants et exploration de l’UI et de l’API

Le frontend (`frontend/src/App.vue`) appelle `/api/tasks` via le proxy Vite pour afficher, créer, modifier et supprimer des tâches. Le backend (`backend/src/`) s’appuie sur `server.js` (Express et gestion d’erreurs), `routes/tasks.js` (routes CRUD), `services/taskService.js` (Mongoose), `models/task.js` (schéma) et `utils/validation.js` (validation).

Le `09.12.2026`, j’ai testé toutes les routes API avec vérification directe dans MongoDB ([P-API-01][p-api-01]), puis parcouru l’interface dans Chromium ([P-UI-01][p-ui-01]).

### 3.2 Anomalies observées avant les tests automatisés

Essais réalisés le `09.12.2026` sur `tasktimer_test` (`:3000` et `:5173`). Selon le cahier des charges, la gravité **Bloquante** est réservée aux défauts qui empêchent l’application ou les tests de tourner. Comme l’application démarre, `GET` répond `200` et les tests restent exécutables, les défauts qui rendent une fonction essentielle inutilisable ou corrompent les données sont classés **Élevée** (impact), avec une **priorité haute** justifiée par l’urgence de correction.

| ID / critère | Essai | Attendu | Observé | Gravité / priorité | Preuve |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **B-01** · CR-2 | `POST /api/tasks` avec `{"title":"","priority":1}` sur base vide | `400` et base vide (`0`) | `201` et tâche vide enregistrée en base (`1`) | Élevée (données invalides) / haute (intégrité DB) | [P-API-01][p-api-01] |
| **B-02** · CR-1 | `POST` / `PUT` avec priorité `"medium"` / `"high"` | `201` / `200` | `500` (`CastError` sur `Number`), base inchangée | Élevée (création/modif HS) / haute (flux nominal) | [P-API-01][p-api-01] |
| **B-03** · CR-5 | `PUT` sans `description` sur tâche existante (`01.12`) | Seule `updatedAt` change, `description` vidée | `200`, mais `createdAt` écrasé, `updatedAt` figé, `description` gardée | Moyenne (fonction dégradée) / moyenne | [P-API-01][p-api-01] |
| **B-04a** · CR-4 | `POST /api/tasks` avec JSON mal formé `{"title":"bad"` | `400` avec `error`, base inchangée | `200` `{"error":"Something went wrong"}` | Élevée (erreur masquée) / haute (contrat HTTP) | [P-API-01][p-api-01] |
| **B-04b** · CR-4 | Panne DB simulée sur `GET` et `DELETE` | `500` avec `error` | `GET` → `200 { error }`, `DELETE` → `204` vide | Élevée (panne masquée) / haute (fiabilité API) | [P-API-01][p-api-01] |
| **B-04c** · CR-1 | `PUT` et `DELETE` sur ID inexistant `507f191e810c197299999999` | `404` sur les deux | `PUT` → `200 null`, `DELETE` → `204` vide | Élevée (faux succès) / haute (contrat §4) | [P-API-01][p-api-01] |
| **B-05** · CR-1, CR-4 | Ouvrir l’UI puis créer une tâche (vide puis `"Tâche UI test"`), puis recharger | Liste chargée au démarrage ; validation UI ou erreur visible, saisie gardée | Liste vide au démarrage sans clic ; `POST` → `500`, aucune erreur, ajout optimiste et saisie vidée, perdu au reload | Élevée (création UI trompeuse) / haute (perte saisie) | [P-B05][p-b05-2] · [P-UI-01][p-ui-01] |
| **B-06** · CR-1, CR-4 | Modifier `"Tache seedee DB"` (`Edit` → `Save`), puis recharger | `PUT` sur l’ID MongoDB et sauvegarde DB | Envoie `PUT .../0` (`400`), affiche modifié, titre inchangé en base au reload | Élevée (édition UI HS) / haute (CRUD cassé) | [P-B06][p-b06-2] · [P-UI-01][p-ui-01] |
| **B-07** · CR-1 | Cliquer `Delete` sur `"Tache seedee DB"`, puis recharger | `DELETE` sur l’ID (`204`) et suppression DB | Envoie `GET` (`200`), masque la ligne, réapparaît intacte au reload | Élevée (suppression UI HS) / haute (CRUD cassé) | [P-B07][p-b07-1] · [P-UI-01][p-ui-01] |
| **B-08** · CR-3, CR-6 | Comparer l’interface à l’Annexe A (libellés, couleurs, police, `#errors`) | Français, `+ Ajouter une tâche` bleu (`#007BFF`/`#0056b3`), Arial/Roboto `14px`, `#errors` `#c1121f`/`#ffeef0` | Anglais (`Create task`, `Edit`, `Delete`, `[medium]`), vert `#2ecc71`, Times New Roman `12px`, `#errors` `#333` | Moyenne (hors charte) / moyenne | [P-ENV-04][p-env-04] |

### 3.3 Hypothèses et anomalies reproduites

Toutes les anomalies repérées à la lecture du code le `25.11.2026` (`B-01` à `B-08`) ont été reproduites et confirmées dynamiquement le `09.12.2026` sur `tasktimer_test`, puis reconfirmées par les tests automatisés du `16.12` au `18.12.2026`.

## 4. Concept de test

- **Objectifs :** vérifier les critères `CR-1` à `CR-6`, le contrat API (§4) et la charte UI (Annexe A), prouver les anomalies sur la version initiale avant correction, puis valider les corrections sans régression.
- **Périmètre et exclusions :** les tests couvrent la validation (`validation.js`), le modèle/service Mongoose, les routes `GET/POST /api/tasks` et `PUT/DELETE /api/tasks/:id`, l’interface Vue 3, la sécurité API et la performance en lecture. La route `GET /api/tasks/:id`, l’authentification applicative, le champ `dueDate` et les autres stacks (AdonisJS/Prisma/SQL) sont hors périmètre.
- **Critères d’entrée :** Docker `mongo` actif, dépendances installées, base `tasktimer_test` isolée et version initiale conservée avant correction.
- **Critères de sortie :** après correction, `100 %` des tests unitaires, d’intégration, de sécurité et E2E doivent réussir (`0` régression, `0` anomalie bloquante ou élevée ouverte), les entrées invalides doivent être rejetées en `400` sans modifier la base, et `GET /api/tasks` sur `100` tâches (`200` requêtes, concurrence `10`) doit répondre avec `0 %` d’erreur, `p50 < 50 ms` et `p95 < 150 ms`.

## 5. Stratégie et plan de test

*(Document détaillé : [TESTING.md](TESTING.md).)*

### 5.1 Risques, outils et ordre d’exécution

| Priorité | Risque | Anomalies liées | Tests prévus |
| :--- | :--- | :--- | :--- |
| Haute | Création, modification ou suppression cassée côté API ou UI | B-02, B-05, B-06, B-07 | Intégration API, E2E |
| Haute | Données invalides enregistrées ou erreurs masquées en `200`/`204` | B-01, B-04a, B-04b, B-04c | Unitaires, API, Sécurité |
| Haute | Erreurs non affichées dans l’UI et perte de saisie | B-05, B-08 | E2E |
| Moyenne | `createdAt` écrasé, `updatedAt` figé, `description` non vidée | B-03 | Intégration API |
| Moyenne | Interface en anglais et hors charte | B-08 | E2E / UI |
| Basse | Lenteur de `GET /api/tasks` sous charge | *(mesuré)* | Performance |

**Outils choisis :** `Vitest` (natif ESM/Vite, rapide, couverture V8 intégrée), `Supertest` (requêtes HTTP directes sur Express sans conflit de port), `Playwright` (Chromium réel, simulation d’erreurs `500`, captures), `Autocannon` (test de charge reproductible en Node.js) et `mongosh` (vérification directe de MongoDB).

**Ordre d’exécution (du plus rapide au plus intégré) :** tests unitaires → intégration API → sécurité API → E2E & charte UI → performance → retests et non-régression après correction.

### 5.2 Base et données de test

Tous les tests utilisent `tasktimer_test` (`backend/.env.test`), protégée par un garde-fou dans `backend/tests/setup/testDb.js` qui refuse tout nettoyage si la base ne se termine pas par `_test`. Les données sont remises à zéro avant chaque test (3 tâches nominales, cas invalides/limites/NoSQL, et 100 tâches générées pour le test de performance).

### 5.3 Cas de test (avant / après correction)

| ID / critère | Niveau | Essai | Attendu | Avant | Après |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-01** · CR-2 · B-01 | Unitaire | `validateTaskPayload` avec titre valide et `low`/`medium`/`high` | `ok: true` | Échec | Réussi |
| **TC-02** · CR-2 · B-01 | Unitaire | `validateTaskPayload` avec titre vide/`"   "`, priorité invalide, mauvais types | `ok: false` + `error` | Échec | Réussi |
| **TC-03** · CR-1 · B-02 | API | `POST /api/tasks` (`priority: "medium"`) puis `GET /api/tasks` | `201` + persisté, `GET` `200` (`1` tâche) | Échec | Réussi |
| **TC-04** · CR-2 · B-01 | API | `POST /api/tasks` avec titre vide | `400` + `{ error }`, `0` tâche en base | Échec | Réussi |
| **TC-05** · CR-5 · B-03 | API | `PUT /api/tasks/:id` sans `description` | `200`, `createdAt` inchangé, `updatedAt` mis à jour, `description: ""` | Échec | Réussi |
| **TC-06** · CR-1 · B-04c | API | `DELETE` existante, puis `PUT` (`{"title":"Inconnue","priority":"low"}`) et `DELETE` sur ID inconnu | `204` (`0` en base), puis `404` + `{ error }` | Échec | Réussi |
| **TC-07** · Contrat · B-04a | API | `POST /api/tasks` avec JSON mal formé | `400` + `{ error }`, `0` tâche en base | Échec | Réussi |
| **TC-08** · Contrat · B-04b | API | Panne DB simulée (`vi.spyOn` `DB down`) sur `GET` et `DELETE` (ObjectId valide) | `500` + `{ error }` sur les deux, base inchangée | Échec | Réussi |
| **TC-09** · Contrat · B-06 | API | `PUT /api/tasks/0` et `DELETE /api/tasks/abc` | `400` + `{ error }`, base inchangée | Réussi | Réussi |
| **TC-10** · CR-1, CR-3 · B-05..07 | E2E | Créer, modifier et supprimer avec rechargement à chaque étape | Tout persiste après reload, priorité `Moyenne` | Échec | Réussi |
| **TC-11** · CR-2, CR-4 · B-05 | E2E | Soumission vide, puis soumission valide avec réponse HTTP `500` simulée | `Erreur :` visible, liste intacte, saisie gardée | Échec | Réussi |
| **TC-12** · CR-3, CR-6 · B-08 | E2E | Bouton `+ Ajouter une tâche`, police, libellés et `#errors` (coupure réseau simulée) | `#007BFF`/`#0056b3`, Arial/Roboto `14px`, `#c1121f`/`#ffeef0` | Échec | Réussi |
| **TC-13a** · Sécurité · B-01, B-04a | Sécurité | `POST` (`{"$ne":""}`), `PUT` (`{"$gt":""}` sur tâche existante) et JSON cassé | Rejet `400` + `{ error }`, `0` modification en base | Échec | Réussi |
| **TC-13b** · Sécurité · B-03 | Sécurité | `POST` et `PUT` valides sur tâche existante avec `createdAt`/`updatedAt` forcés (`2000-01-01`) | `201`/`200`, dates client ignorées, `createdAt` inchangé en base | Échec | Réussi |
| **TC-14** · Perf · R-08 | Perf | `Autocannon` : 200 req `GET /api/tasks` (100 tâches, 10 connexions) | `0 %` erreur, `p50 < 50 ms`, `p95 < 150 ms` | Conforme | Conforme |

## 6. Implémentation et exécution des tests

### 6.1 Architecture et commandes

- `backend/vitest.config.js`, `backend/tests/setup/testDb.js` et `loadEnv.js` : configuration Vitest, chargement de `.env.test` et isolation `tasktimer_test`.
- `backend/tests/unit/validation.test.js` : `24` tests unitaires isolés (`TC-01`, `TC-02`).
- `backend/tests/integration/tasks.api.test.js` : `7` tests d’intégration API avec Supertest (`TC-03` à `TC-09`).
- `backend/tests/security/tasks.security.test.js` : `4` tests de sécurité API (`TC-13`).
- `backend/tests/perf/get-tasks.perf.js` : tir Autocannon reproductible (`TC-14`).
- `frontend/playwright.config.js` et `frontend/e2e/tasks.e2e.spec.js` : `3` parcours E2E Chromium (`TC-10` à `TC-12`), avec démarrage automatique de l’API de test et de Vite.

Commandes reproductibles (Git Bash, avec Docker `mongo` actif ; sous PowerShell utiliser `npm.cmd`) :
```bash
cd backend
npm run test:unit
npm run test:integration
npm run test:security
npm run test:coverage
npm run test:perf

cd ../frontend
npm run test:e2e
```

### 6.2 Synthèse d’exécution (avant vs après correction)

| Type | Avant correction (`TaskTimer_Bugged`) | Après correction | Preuves avant / après |
| :--- | :--- | :--- | :--- |
| Unitaires (`24` tests) | `0 / 24` réussis (`24` échecs) | **`24 / 24` réussis** (`427 ms`) | [P-UNIT-01][p-unit-01] / [P-UNIT-02][p-unit-02] |
| Intégration API (`7` tests) | `1 / 7` réussi (`6` échecs) | **`7 / 7` réussis** (`725 ms`) | [P-INTEG-01][p-integ-01] / [P-INTEG-02][p-integ-02] |
| Sécurité (`4` tests) | `0 / 4` réussis (`4` échecs) | **`4 / 4` réussis** (`596 ms`) | [P-SEC-01][p-sec-01] / [P-SEC-02][p-sec-02] |
| E2E & UI (`3` tests) | `0 / 3` réussis (`3` échecs) | **`3 / 3` réussis** (`2.4 s`) | [P-E2E-01][p-e2e-01] / [P-E2E-02][p-e2e-02] |
| Performance (`TC-14`) | `200/200` OK, `p50=13 ms`, `p97.5=41 ms` | **`200/200` OK, `p50=15 ms`, `p97.5=50 ms`** | [P-PERF-01][p-perf-01] / [P-PERF-02][p-perf-02] |

### 6.3 Performance et sécurité

- **Performance (`PER1`, `PER2`) :** protocole exécuté sur `tasktimer_test` pré-remplie avec `100` tâches déterministes, `200` requêtes `GET /api/tasks` et `10` connexions concurrentes. Les seuils ont été fixés *avant* exécution (`0 %` d’erreur, `p50 < 50 ms`, `p95 < 150 ms`), car en local sur `127.0.0.1` pour 100 petits documents en RAM sans latence réseau, dépasser 50/150 ms révélerait un ralentissement anormal de requête ou de pool de connexions. Mesures obtenues : `0` erreur (`200/200` HTTP `200`), débit `200 req/s`, latence moyenne `15.37 ms` (initiale) puis `17.5 ms` (après ajout du tri `sort({ createdAt: -1 })`), `p50 = 15 ms` et `p97.5 = 50 ms` — largement sous les seuils. **Limites :** mesure locale sur `127.0.0.1` sans latence réseau réelle ni écritures concurrentes.
- **Sécurité (`SEC1`, `SEC2`) :** les 4 tests vérifient qu’un opérateur NoSQL (`{"$ne":""}` en `POST`, `{"$gt":""}` en `PUT`) et un JSON mal formé sont rejetés en `400` sans modifier la base, et que des dates `createdAt`/`updatedAt` falsifiées (`2000-01-01`) ne sont jamais acceptées par le serveur. Après correction, `4 / 4` réussissent avec `0` modification non autorisée en base ([P-SEC-02][p-sec-02]).

## 7. Résultats et analyse

- **Taux de réussite :** sur la version initiale, seuls **`1 / 38` tests fonctionnels/sécurité** passaient (`2.6 %`), confirmant l’ensemble des anomalies `B-01` à `B-08`. Après correction, **`38 / 38` tests passent (`100 %`)**, ainsi que le test de performance.
- **Couverture de code (`V8`, [P-COV-02][p-cov-02]) :** `74.69 %` des instructions, `84.09 %` des branches et `77.5 %` des lignes sur `backend/src/`. Les modules critiques atteignent `100 %` (`validation.js`, `task.js`, `server.js`), `taskService.js` `85.71 %` et `tasks.js` `77.27 %`. Les lignes non couvertes correspondent principalement à `db/mongo.js` (remplacé par `testDb.js` dans les tests) et à `GET /api/tasks/:id` (hors périmètre obligatoire). **Limite :** un taux de couverture élevé ne garantit pas à lui seul la qualité ; il complète les assertions métier et les parcours E2E, sans remplacer des tests multi-navigateurs ou de charge réseau réelle.

### Tableau de traçabilité

| Exigence | Risque | Anomalie | Cas de test | Initial | Correction | Après correction |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| CR-2 | R-02 | **B-01** | TC-01, TC-02, TC-04, TC-13a | Échec ([P-UNIT-01][p-unit-01], [P-INTEG-01][p-integ-01]) | Validation stricte dans `validation.js` + `tasks.js` | Réussi ([P-UNIT-02][p-unit-02], [P-INTEG-02][p-integ-02]) |
| CR-1 | R-01 | **B-02** | TC-03 | Échec ([P-INTEG-01][p-integ-01]) | `priority: String` (`enum`) dans `models/task.js` | Réussi ([P-INTEG-02][p-integ-02]) |
| CR-5 | R-05 | **B-03** | TC-05, TC-13b | Échec ([P-INTEG-01][p-integ-01]) | `timestamps: true` + `$set` sans `createdAt` dans `taskService.js` | Réussi ([P-INTEG-02][p-integ-02]) |
| CR-4 / API | R-04 | **B-04a** | TC-07, TC-13a | Échec ([P-INTEG-01][p-integ-01]) | Renvoi `400` sur `SyntaxError` JSON dans `server.js` | Réussi ([P-INTEG-02][p-integ-02]) |
| CR-4 / API | R-04 | **B-04b** | TC-08 | Échec ([P-INTEG-01][p-integ-01]) | Renvoi `500` dans `server.js` + `next(e)` sur `DELETE` | Réussi ([P-INTEG-02][p-integ-02]) |
| CR-1 / API | R-04 | **B-04c** | TC-06 | Échec ([P-INTEG-01][p-integ-01]) | Retour `404` si document absent dans `tasks.js` | Réussi ([P-INTEG-02][p-integ-02]) |
| CR-1, CR-4 | R-03, R-06 | **B-05** | TC-10, TC-11 | Échec ([P-E2E-01][p-e2e-01]) | `onMounted(loadTasks)`, validation UI, contrôle `res.ok`, `#errors`, plus d’ajout optimiste (`App.vue`) | Réussi ([P-E2E-02][p-e2e-02]) |
| CR-1, CR-4 | R-03 | **B-06** | TC-09, TC-10 | Échec ([P-E2E-01][p-e2e-01]) | `PUT /api/tasks/${editId}` avec vrai `_id` MongoDB (`App.vue`) | Réussi ([P-E2E-02][p-e2e-02]) |
| CR-1 | R-03 | **B-07** | TC-10 | Échec ([P-E2E-01][p-e2e-01]) | Requête `DELETE` + retrait après succès (`App.vue`) | Réussi ([P-E2E-02][p-e2e-02]) |
| CR-3, CR-6 | R-07 | **B-08** | TC-12 | Échec ([P-E2E-01][p-e2e-01]) | Français, charte `#007BFF`/`#0056b3`, Arial `14px`, `#errors` (`App.vue`, `index.html`) | Réussi ([P-E2E-02][p-e2e-02]) |

## 8. Corrections et vérification

Toutes les anomalies confirmées (`B-01` à `B-08`) ont été corrigées dans l’ordre de priorité dans le commit `d942f72` (aucune anomalie laissée ouverte) :

| ID | Cause identifiée | Correction apportée | Fichiers modifiés | Vérification & statut |
| :--- | :--- | :--- | :--- | :--- |
| **B-01** | `validateTaskPayload` retournait toujours `true` et n’était pas contrôlée sur `POST`/`PUT` | Validation complète (`title` non vide, `priority` dans `low/medium/high`, `description` chaîne facultative) renvoyant `{ ok, data/error }` + rejet `400` | `backend/src/utils/validation.js`, `backend/src/routes/tasks.js` | `TC-01`, `TC-02`, `TC-04`, `TC-13a` : **Corrigé et vérifié** |
| **B-02** | `priority` typée `Number` dans le schéma Mongoose (`CastError`) | Passage à `{ type: String, enum: ['low','medium','high'], required: true }` | `backend/src/models/task.js` | `TC-03` : **Corrigé et vérifié** |
| **B-03** | `updateTask` écrasait `createdAt`, ne mettait pas à jour `updatedAt` et gardait l’ancienne `description` | `timestamps: true` + `findByIdAndUpdate` avec `$set: { title, priority, description, updatedAt }` | `backend/src/models/task.js`, `backend/src/services/taskService.js` | `TC-05`, `TC-13b` : **Corrigé et vérifié** |
| **B-04a** | Middleware d’erreur global renvoyait `200` sur JSON mal formé | Détection de `SyntaxError` / `entity.parse.failed` → retour `400 { error }` | `backend/src/server.js` | `TC-07`, `TC-13a` : **Corrigé et vérifié** |
| **B-04b** | Middleware global renvoyait `200` et `DELETE` avalait les erreurs en `204` | Retour `500 { error }` dans `server.js` et propagation `next(e)` sur toutes les routes | `backend/src/server.js`, `backend/src/routes/tasks.js` | `TC-08` : **Corrigé et vérifié** |
| **B-04c** | Absence de contrôle si `updateTask`/`deleteTask` retournait `null` | Vérification `!updated` / `!deleted` → retour `404 { error }` | `backend/src/routes/tasks.js` | `TC-06` : **Corrigé et vérifié** |
| **B-05** | Pas de chargement au démarrage ; ajout optimiste avec faux `_id`, erreurs avalées, formulaire vidé | `onMounted(loadTasks)`, validation UI, contrôle `res.ok`, affichage `#errors`, saisie gardée si échec, ajout après `201` | `frontend/src/App.vue` | `TC-10`, `TC-11` : **Corrigé et vérifié** |
| **B-06** | `saveEditBuggy` envoyait l’index tableau `idx` au lieu de `_id` | Envoi de `PUT /api/tasks/${editId}` et mise à jour de la liste après `200` | `frontend/src/App.vue` | `TC-10` : **Corrigé et vérifié** |
| **B-07** | `deleteTaskBuggy` appelait `GET` au lieu de `DELETE` | Appel `DELETE /api/tasks/${id}` et suppression de la liste après `204` | `frontend/src/App.vue` | `TC-10` : **Corrigé et vérifié** |
| **B-08** | Libellés anglais, boutons verts `#2ecc71`, Times New Roman `12px`, `#errors` `#333` | Libellés français (`+ Ajouter une tâche`, `Faible`/`Moyenne`/`Élevée`), `#007BFF`/`#0056b3`, Arial `14px`, `#errors` `#c1121f`/`#ffeef0`, titre `TaskTimer` | `frontend/src/App.vue`, `frontend/index.html` | `TC-12` : **Corrigé et vérifié** |

**Non-régression (`COR3`) :** après l’ensemble des corrections, toutes les suites ont été relancées d’un bloc (`test:unit`, `test:integration`, `test:security`, `test:coverage`, `test:perf` et `test:e2e`) : **`38 / 38` tests passent** et le tir de performance reste conforme (`0 %` d’erreur).

## 9. Conclusion et bilan

- **Qualité finale :** l’application `TaskTimer` respecte désormais tous les critères de réception (`CR-1` à `CR-6`), le contrat API (§4) et la charte UI (Annexe A), avec une suite de tests automatisés complète qui passe à `100 %`.
- **Risques restants et limites :** les tests E2E ont été exécutés uniquement sur Chromium desktop et le test de performance en local (`127.0.0.1`) ; en production, il faudrait aussi ajouter une authentification utilisateur, une pagination si le volume de tâches augmente fortement et des tests multi-navigateurs.
- **Difficultés et apprentissages :** le diagnostic de l’authentification MongoDB dans Docker (masquée par le middleware `200`) et la réutilisation d’un ancien serveur sur le port `3000` lors du premier retest Playwright m’ont montré l’importance de lire les logs backend, d’isoler strictement l’environnement de test (`reuseExistingServer: false`, garde-fou `_test`) et de toujours tester avant de corriger.

## 10. Annexes et fichiers remis

- **Rapport et concept de test :** `docs/rapport_DC.md` (à exporter en PDF), `docs/TESTING.md`
- **Journal de travail et modèles d’environnement :** `docs/JDT_DamienChabal.xlsx`, `backend/.env.example`, `backend/.env.test.example`
- **Code des tests et config :** `backend/vitest.config.js`, `backend/tests/**`, `frontend/playwright.config.js`, `frontend/e2e/tasks.e2e.spec.js`
- **Preuves avant/après :** dossiers `docs/images/` et `docs/preuves/` (`P-ENV-01` à `04`, `P-API-01`, `P-UI-01`, `P-UNIT-01/02`, `P-INTEG-01/02`, `P-SEC-01/02`, `P-E2E-01/02`, `P-PERF-01/02`, `P-COV-02`)

[p-env-01]: images/frontback.png
[p-env-02]: images/interface.png
[p-env-03]: preuves/P-ENV-03_mongodb_et_demo.txt
[p-env-04]: images/P-ENV-04_ui_nominal.png
[p-api-01]: preuves/P-API-reproduction.txt
[p-ui-01]: preuves/P-UI-backend-trace.txt
[p-b05-2]: images/P-B05_creation_optimiste.png
[p-b06-2]: images/P-B06_apres_save.png
[p-b07-1]: images/P-B07_apres_delete.png
[p-unit-01]: preuves/P-UNIT-initial.txt
[p-unit-02]: preuves/P-UNIT-final.txt
[p-integ-01]: preuves/P-INTEG-initial.txt
[p-integ-02]: preuves/P-INTEG-final.txt
[p-sec-01]: preuves/P-SEC-initial.txt
[p-sec-02]: preuves/P-SEC-final.txt
[p-e2e-01]: preuves/P-E2E-initial.txt
[p-e2e-02]: preuves/P-E2E-final.txt
[p-perf-01]: preuves/P-PERF-initial.txt
[p-perf-02]: preuves/P-PERF-final.txt
[p-cov-02]: preuves/P-COV-final.txt
