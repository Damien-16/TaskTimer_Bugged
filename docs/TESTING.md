# Concept, stratégie et environnement de test — TaskTimer

| Champ | Valeur |
| :--- | :--- |
| **Projet** | TaskTimer (version initiale `TaskTimer_Bugged`) |
| **Module** | ETML — Module 450 (Tester des applications) |
| **Livrable** | Concept, stratégie et environnement de test (`TESTING.md`) |
| **Référence** | `S-450-01_Cahier_des_charges_TaskTimer.pdf` |
| **Date** | 09.12.2026 *(v1.1 — alignée avec la consolidation ENV3/ENV4, le découpage B-04a/b/c et la révision des gravités ANA4)* |
| **Statut** | Version 1.1 — Anomalies reproduites dynamiquement, avant automatisation et corrections |

> **Principe directeur :** *Comprendre avant de tester, tester avant de corriger.*
> Les anomalies référencées ci-dessous (`B-01` à `B-08`, avec `B-04` découpée en `B-04a`, `B-04b`, `B-04c`) ont été **reproduites dynamiquement** le 09.12.2026 sur la base de test isolée `tasktimer_test` sans aucune modification du code source applicatif.

---

## 1. Objectifs du test

L’objectif de la démarche QA sur **TaskTimer** est de :

1. **Vérifier la conformité fonctionnelle** de l’application par rapport aux critères de réception **CR-1 à CR-6**, au **contrat API de référence** (§4 du cahier des charges) et à la **charte UI** (Annexe A).
2. **Reproduire et prouver de manière automatisée** les anomalies présentes dans `TaskTimer_Bugged` avant toute modification du code applicatif.
3. **Automatiser un socle de tests reproductibles** (unitaires, intégration API et E2E) ainsi que des vérifications de **performance** et de **sécurité**, sur une base MongoDB de test isolée (`tasktimer_test`).
4. **Valider les corrections** en Étape 5 via des retests ciblés (preuves avant/après) et garantir l’absence de régressions sur l’ensemble des fonctionnalités.
5. **Fournir des indicateurs exploitables** (taux de réussite, couverture disponible, limites identifiées) sans confondre couverture de code et qualité des tests.

---

## 2. Périmètre et exclusions

### 2.1 Dans le périmètre (In-Scope)

| Composant | Éléments testés | Fichiers concernés |
| :--- | :--- | :--- |
| **Validation métier** | Règles sur `title`, `priority`, `description` et rejet des champs invalides | `backend/src/utils/validation.js` |
| **Modèle & Service** | Schéma Mongoose (`Task`), persistance, gestion immuable de `createdAt` et mise à jour de `updatedAt` | `backend/src/models/task.js`, `backend/src/services/taskService.js` |
| **API REST** | Endpoints `GET /api/tasks`, `POST /api/tasks`, `PUT /api/tasks/:id`, `DELETE /api/tasks/:id`, codes HTTP (`200`, `201`, `204`, `400`, `404`, `500`), format JSON `{ error }` | `backend/src/routes/tasks.js`, `backend/src/server.js` |
| **Interface Web (Vue 3)** | Parcours CRUD complets, validation UI, affichage des erreurs (`Erreur : [message]`), conservation des saisies en cas d’échec, absence de mise à jour optimiste trompeuse, libellés en français et charte visuelle (Annexe A) | `frontend/src/App.vue`, `frontend/index.html`, `frontend/vite.config.js` |
| **Non-fonctionnel** | Test de performance sous charge sur `GET /api/tasks` ; test de sécurité sur le rejet d’entrées invalides/malveillantes sans altération de la base | API + MongoDB de test |

### 2.2 Hors périmètre (Out-of-Scope)

- **`GET /api/tasks/:id`** : explicitement exclu du périmètre obligatoire par le cahier des charges (§4).
- **Authentification applicative, gestion d’utilisateurs et autorisations** : non présentes dans l’architecture fonctionnelle de TaskTimer.
- **Autres stacks techniques** : AdonisJS, Prisma, SQLite et MySQL ne sont pas utilisés dans cette version.
- **Déploiement cloud, haute disponibilité et tests de charge distribués** : l’évaluation est menée en environnement local reproductible.
- **Compatibilité mobile native et navigateurs obsolètes** : les tests E2E ciblent un navigateur moderne desktop (Chromium via Playwright).
- **Échéances (`dueDate`)** : champ présent dans le schéma Mongoose actuel mais non spécifié dans les critères CR-1 à CR-6 ni dans le contrat API.

---

## 3. Analyse des risques et lien avec les anomalies observées

Les risques ci-dessous utilisent les échelles imposées par le cahier des charges :
- **Gravité** (= sévérité) : `Bloquante` (empêche l’application ou les tests), `Élevée` (fonction essentielle inutilisable ou données compromises), `Moyenne` (fonction dégradée), `Faible` (gêne mineure).
- **Priorité** : `Haute`, `Moyenne`, `Basse` (urgence justifiée de correction/test).

| ID Risque | Description du risque | Impact utilisateurs & données | Gravité | Priorité | Exigences liées | Anomalies confirmées liées | Couverture de test prévue |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **R-01** | **Incompatibilité du type de priorité entre API/UI et Mongoose** (`Number` au lieu de `String` `low`/`medium`/`high`) | Fonctions essentielles création et modification conformes au contrat inutilisables (`HTTP 500 CastError`), sans empêcher le démarrage ni `GET`. | **Élevée** | **Haute** | CR-1, CR-2, Contrat API | **B-02** (`task.js:5`) | Intégration API, E2E |
| **R-02** | **Absence de validation des données côté API et côté UI** | Enregistrement effectif de tâches sans titre en base (`HTTP 201`) → corruption des données persistées et surface d’attaque. | **Élevée** | **Haute** | CR-2, Contrat API, Sécurité | **B-01** (`validation.js`, `task.js`, `tasks.js`) | Unitaires, Intégration API, Sécurité, E2E |
| **R-03** | **Opérations CRUD frontend désynchronisées de la base** (création optimiste malgré `500`, `PUT /api/tasks/0` → `400`, `Delete` envoyant `GET`) | Création, édition et suppression UI inopérantes en base, fausses confirmations visuelles et perte des saisies au rechargement. | **Élevée** | **Haute** | CR-1, CR-4, Annexe A | **B-05**, **B-06**, **B-07** (`App.vue`) | E2E |
| **R-04** | **Gestion erronée des codes HTTP et des erreurs serveur** (JSON cassé → `200`, panne DB → `200`/`204`, ID inexistant → `200 null`/`204`) | Le client ne distingue pas succès, erreur de saisie (`400`), ressource absente (`404`) et panne serveur (`500`). | **Élevée** | **Haute** | CR-4, Contrat API | **B-04a**, **B-04b**, **B-04c** (`server.js`, `tasks.js`) | Intégration API, Sécurité |
| **R-05** | **Altération des horodatages serveur et du remplacement `PUT`** (`createdAt` écrasé, `updatedAt` figé, `description` absente non vidée) | Perte de traçabilité temporelle et écart de sémantique sur `PUT`. | **Moyenne** | **Moyenne** | CR-5, Contrat API | **B-03** (`taskService.js:5`, `task.js:6-10`) | Intégration API |
| **R-06** | **Gestion d’erreurs UI déficiente** (erreurs avalées, formulaire vidé après échec, `#errors` absent ou mal stylé) | L’utilisateur croit que l’action a réussi, perd sa saisie et ne peut pas corriger. | **Élevée** | **Haute** | CR-4, CR-6, Annexe A | **B-05**, **B-08** (`App.vue`) | E2E |
| **R-07** | **Non-conformité à la charte UI et à la langue française** (`Create task` trompeur, `#2ecc71`, Times New Roman `12px`, `[medium]`, libellés anglais) | Confusion d’usage, contrastes/lisibilité dégradés, non-respect de l’Annexe A. | **Moyenne** | **Moyenne** | CR-3, CR-6, Annexe A | **B-08** (`App.vue`, `index.html`) | E2E + Vérification UI |
| **R-08** | **Dégradation des performances en lecture sous charge concurrente** (`GET /api/tasks`) | Ralentissements ou erreurs lors d’accès simultanés sur une collection fournie. | **Faible** | **Basse** | Perf (§6 Étape 4) | Aucune anomalie constatée ; à mesurer expérimentalement | Test de performance |
| **R-09** | **Pollution de la base de démonstration (`tasktimer`) ou erreur d’authentification MongoDB** | Perte de données de démo ou échecs environnementaux non liés au code testé. | **Moyenne** | **Haute** | Stratégie (§6 Étape 3), ENV3 | Résolu par `backend/.env.test` (`tasktimer_test`) + garde-fou | Isolation DB + smoke check |

---

## 4. Niveaux et types de tests (Stratégie)

La stratégie repose sur la **pyramide de tests**, complétée par des contrôles ciblés de performance et de sécurité :

### 4.1 Tests unitaires (automatisés)
- **Périmètre :** fonction `validateTaskPayload` (`backend/src/utils/validation.js`) et éventuels utilitaires purs associés.
- **Isolation :** aucune connexion MongoDB, aucun serveur HTTP, aucune interface utilisateur.
- **Scénarios couverts :**
  - Payloads valides (`low`, `medium`, `high`, avec ou sans `description`).
  - `title` absent, `null`, vide `""`, uniquement des espaces `"   "`, ou de type non-chaîne (nombre, objet, tableau).
  - `priority` absente, invalide (`"urgent"`, `""`, `1`, `null`).
  - `description` absente (normalisée à `""`), chaîne vide, chaîne longue, ou type invalide (objet/nombre).
  - Payload global invalide (`null`, `undefined`, tableau) ou contenant des champs serveur protégés (`createdAt`, `updatedAt`).

### 4.2 Tests d’intégration API (automatisés)
- **Minimum CDC :** au moins 3 tests couvrant cas valide, invalide et erreur attendue.
- **Couverture cible :** ensemble du contrat API sur base MongoDB de test isolée (`tasktimer_test`), en vérifiant systématiquement **le code HTTP**, **le corps JSON** et **l’état réel en base** :
  - `GET /api/tasks` : `200` + tableau vide `[]` puis tableau peuplé.
  - `POST /api/tasks` : `201` + objet créé persisté (données valides) ; `400` + `{ error }` sans création en base (titre vide/espaces, priorité invalide, JSON mal formé → `B-01`, `B-02`, `B-04a`).
  - `PUT /api/tasks/:id` : `200` + objet mis à jour avec `createdAt` inchangé, `updatedAt` actualisé et `description` remplacée par `""` si absente (`B-03`) ; `400` sur ID mal formé ou données invalides (base inchangée) ; `404` sur ObjectId valide inexistant (`B-04c`).
  - `DELETE /api/tasks/:id` : `204` sans corps + document supprimé en base ; `400` sur ID mal formé ; `404` sur ObjectId valide inexistant (`B-04c`).
  - Gestion d’erreur interne simulée : `500` + `{ error }` sans corruption de données (`B-04b`).

### 4.3 Tests End-to-End (E2E) et conformité UI (automatisés)
- **Minimum CDC :** au moins 2 parcours automatisés (1 succès et 1 erreur) via l’interface web réelle (Vue 3 + proxy `/api` + Express + MongoDB de test).
- **Parcours planifiés :**
  1. **Parcours succès complet (CR-1, CR-3, CR-5)** : afficher la liste, créer une tâche via `+ Ajouter une tâche`, vérifier son affichage avec priorité en français (`Faible` / `Moyenne` / `Élevée`), recharger la page pour prouver la persistance, modifier la tâche, recharger, puis supprimer la tâche et vérifier la persistance de la suppression.
  2. **Parcours erreur validation / API (CR-2, CR-4)** : soumettre un titre vide et simuler une erreur serveur `500` via interception réseau Playwright → vérifier l’affichage visible de `Erreur : [message]` sous l’action concernée, la non-modification de la liste et la conservation des valeurs saisies dans le formulaire.
  3. **Vérifications charte UI (CR-6, Annexe A)** : libellé exact `+ Ajouter une tâche`, couleur de fond `#007BFF` (survol `#0056b3`), style d’erreur (`#c1121f` sur `#ffeef0`), police `Arial` ou `Roboto` en `14px`, libellés intégralement en français, liste fond clair / texte noir.

### 4.4 Test de performance (automatisé via outil CLI reproductible)
- **Cible :** `GET /api/tasks` (conforme au §6 Étape 4 du CDC).
- **Protocole reproductible :**
  - Environnement local documenté (Node.js `v24.18.0`, MongoDB Docker `mongo:8.0.6`, backend connecté à `tasktimer_test`).
  - Base `tasktimer_test` pré-remplie avec un jeu déterministe de **100 tâches**.
  - Charge définie : **200 requêtes** totales avec une **concurrence de 10** connexions simultanées.
- **Seuils proposés et justifiés avant exécution :**
  - **Taux d’erreur HTTP : `0 %`** (toutes les réponses doivent retourner `200 OK` ; aucune erreur réseau ou timeout n’est acceptable sur une lecture simple en local).
  - **Temps de réponse médian (p50) : `< 50 ms`** et **95e percentile (p95) : `< 150 ms`** (en local `127.0.0.1` sur 100 petits documents JSON en RAM MongoDB, une latence au-delà de 150 ms au p95 signalerait un goulot d’étranglement anormal ou une saturation de connexions).
  - *Rappel CDC :* ces mesures caractérisent le contexte de test local ; aucun seuil universel n’est imposé.

### 4.5 Test de sécurité (automatisé / reproductible)
- **Objectif CDC :** vérifier qu’une entrée invalide est rejetée par l’API sans modification des données, et documenter le résultat.
- **Cas vérifiés :**
  - **Injection de type / NoSQL** : `POST /api/tasks` avec `{"title": {"$ne": ""}, "priority": "high"}` ou `PUT` avec opérateurs `$set`/`$gt` → rejet `400` + `{ error }`, base inchangée.
  - **Mass assignment / falsification de champs serveur** : envoi de `createdAt`, `updatedAt` ou `_id` dans `POST`/`PUT` → rejet ou non-prise en compte, dates contrôlées exclusivement par le serveur.
  - **JSON mal formé** : corps brut `{ "title": "test", ` → réponse `400` + `{ error }`, aucun crash serveur et base inchangée.
  - **Chaîne HTML/script (XSS basique)** : création d’une tâche contenant `<img src=x onerror=alert(1)>` → vérifier que Vue échappe le rendu textuel (pas d’exécution de script dans le DOM).

### 4.6 Tests de non-régression
- Exécutés en Étape 5 après chaque correction (unitaires + intégration API + E2E) afin de garantir qu’une correction ne casse aucun comportement déjà validé.

---

## 5. Choix des outils et justification

| Besoin | Outil retenu | Alternatives écartées | Justification du choix |
| :--- | :--- | :--- | :--- |
| **Tests unitaires & intégration (runner + assertions + couverture)** | **Vitest** (`vitest`, `@vitest/coverage-v8`) | Jest, Mocha + Chai | Le projet utilise `"type": "module"` (ESM natif) et Vite côté frontend. Vitest gère l’ESM nativement sans configuration Babel/expérimentale complexe (contrairement à Jest), intègre les assertions et la couverture V8, et offre une exécution très rapide. |
| **Tests HTTP sur Express** | **Supertest** | `fetch` manuel, Axios | Permet de tester directement l’instance `app` exportée par `backend/src/server.js` (statuts HTTP, en-têtes, corps JSON) de manière fluide et sans conflit de port. |
| **Tests E2E & vérifications UI** | **Playwright** (`@playwright/test`) | Cypress, Selenium | Pilotage fiable d’un vrai navigateur Chromium, auto-wait natif, interception réseau intégrée (pour simuler des erreurs `500`/réseau sur CR-4), captures d’écran et rapports HTML directement exploitables comme preuves pour le rapport final. |
| **Test de performance** | **Autocannon** (outil CLI Node.js) | JMeter (lourd), k6 (binaire externe) | S’installe via npm sans dépendance système externe, produit des statistiques précises (latence moyenne, p50/p95/p99, débit req/s, nombre d’erreurs) reproductibles par simple commande npm. |
| **Exploration manuelle & inspection DB** | **Node `fetch` / `curl`**, **DevTools navigateur**, **`docker exec mongo mongosh`** | — | Utilisé en Étape 1–2 pour reproduire dynamiquement toutes les anomalies et vérifier directement l’état de `tasktimer_test`. |

### Architecture de tests et scripts npm prévus (pour l’Étape 4)

```text
TaskTimer_Bugged/
├── backend/
│   ├── .env                  # Configuration locale / démo (base: tasktimer, avec auth)
│   ├── .env.test             # Configuration dédiée aux tests (base: tasktimer_test, avec auth)
│   ├── .env.test.example     # Modèle sans secrets versionné
│   └── tests/
│       ├── setup/
│       │   └── testDb.js     # Connexion isolée, garde-fou *_test, reset & seed fixtures
│       ├── unit/
│       │   └── validation.test.js
│       ├── integration/
│       │   └── tasks.api.test.js
│       ├── security/
│       │   └── tasks.security.test.js
│       └── perf/
│           └── get-tasks.perf.js
├── frontend/
│   └── e2e/
│       └── tasks.e2e.spec.js
└── docs/
    ├── TESTING.md
    ├── rapport.md
    ├── images/
    └── preuves/
```

**Scripts npm cibles :**
- Dans `backend/package.json` :
  - `npm run test:unit` — exécute uniquement `tests/unit/` (sans DB).
  - `npm run test:integration` — exécute `tests/integration/` sur `tasktimer_test`.
  - `npm run test:security` — exécute `tests/security/` sur `tasktimer_test`.
  - `npm run test:coverage` — exécute unitaires + intégration avec rapport de couverture V8.
  - `npm run test:perf` — initialise les 100 tâches dans `tasktimer_test` et lance le tir Autocannon sur `GET /api/tasks`.
- Dans `frontend/package.json` :
  - `npm run test:e2e` — lance les parcours Playwright contre le frontend (`:5173`) relié au backend lancé avec `node --env-file=.env.test src/index.js`.

---

## 6. Environnement de test et jeux de données

### 6.1 Configuration de l’environnement

| Composant | Spécification constatée |
| :--- | :--- |
| **Système d’exploitation** | Windows 11 (`Microsoft Windows NT 10.0.26200.0`) |
| **Runtime Node.js** | `v24.18.0` |
| **Gestionnaire de paquets** | `npm 11.16.0` *(via Git Bash ou `npm.cmd` sous PowerShell)* |
| **Backend** | Express `^4.19.2`, Mongoose `^8.6.0`, dotenv `^16.4.5`, cors `^2.8.5`, morgan `^1.10.0` — port `3000` |
| **Frontend** | Vue `^3.4.0`, Vite `^5.0.0` (`v5.4.21`), proxy `/api` → `http://localhost:3000` — port `5173` |
| **Base de données** | MongoDB `8.0.6` dans **Docker Desktop** (conteneur `mongo`, port `0.0.0.0:27017->27017/tcp`, authentification `authSource=admin`, `mongosh 2.5.0`) |
| **Navigateur E2E** | Chromium (géré par Playwright) |

### 6.2 Isolation de la base MongoDB

> **Règle stricte :** ne **jamais** exécuter les tests automatisés ou destructifs sur la base de démonstration `tasktimer`.

| Usage | Fichier chargé | Activation | URI MongoDB (secrets masqués) | Opérations autorisées |
| :--- | :--- | :--- | :--- | :--- |
| **Démonstration** | `backend/.env` | `npm run dev` (`dotenv.config()`) | `mongodb://<MONGO_USER>:<MONGO_PASSWORD>@127.0.0.1:27017/tasktimer?authSource=admin` | Exploration manuelle non destructive |
| **Tests isolés (Intégration, Sécurité, E2E, Perf)** | `backend/.env.test` | `node --env-file=.env.test src/index.js` ou chargement `.env.test` en setup Vitest | `mongodb://<MONGO_USER>:<MONGO_PASSWORD>@127.0.0.1:27017/tasktimer_test?authSource=admin` | Nettoyage (`deleteMany`) et réinitialisation avant/après chaque test |

**Garde-fou technique :** le helper `testDb.js` vérifie explicitement que le nom de la base connectée se termine par `_test` (`tasktimer_test`) avant d’autoriser toute opération de vidage ou de réinitialisation ; dans le cas contraire, l’exécution échoue immédiatement pour protéger la base de démonstration.

### 6.3 Jeux de données (Fixtures) réinitialisables

Les jeux de données sont définis de manière déterministe et rechargés à la demande :

1. **Jeu A — Nominal (`seedNominal`) :** 3 tâches couvrant les 3 priorités valides et la description facultative :
   - `{ title: "Préparer le plan de test", priority: "high", description: "Rédiger les scénarios critiques" }`
   - `{ title: "Vérifier l'API REST", priority: "medium", description: "" }`
   - `{ title: "Relire la charte UI", priority: "low" }` *(description omise → doit valoir `""`)*
2. **Jeu B — Cas limites et invalides (`invalidPayloads`) :**
   - Titre vide `""`, titre uniquement espaces `"   "`, titre manquant.
   - Priorité invalide `"urgent"`, priorité numérique `1`, priorité manquante.
   - Description non-chaîne (`123`, `{}`).
   - Identifiants : ObjectId mal formé (`"abc-invalid-id"`, `"0"`), ObjectId valide mais absent en base (`"507f191e810c197299999999"`).
   - JSON mal formé (`'{"title": "bad"'`).
   - Falsification de dates (`createdAt: "2000-01-01T00:00:00.000Z"`, `updatedAt: "2000-01-01T00:00:00.000Z"`).
   - Payload de sécurité : injection d’opérateur MongoDB (`{"title": {"$ne": ""}, "priority": "high"}`) et chaîne XSS (`"<img src=x onerror=alert(1)>"`).
3. **Jeu C — Performance (`seedPerf`) :** 100 tâches générées de façon déterministe (`Tâche perf #001` à `#100`, priorités réparties cycliquement entre `low`, `medium`, `high`).

**Cycle de réinitialisation :**
- **Tests unitaires :** aucun état externe (données en mémoire uniquement).
- **Tests d’intégration & sécurité :** `beforeEach` vide la collection `tasks` de `tasktimer_test` ; `afterAll` ferme proprement la connexion Mongoose.
- **Tests E2E :** réinitialisation de `tasktimer_test` avant chaque scénario (`beforeEach`) pour garantir l’indépendance entre parcours.
- **Test de performance :** vidage de `tasktimer_test` puis insertion du Jeu C (100 tâches) juste avant la mesure.

---

## 7. Critères d’entrée, de sortie et de réussite

### 7.1 Critères d’entrée (avant exécution)
- Le conteneur Docker `mongo` (`mongo:8.0.6`) est démarré et joignable sur `127.0.0.1:27017` avec authentification fonctionnelle.
- Les dépendances `backend` et `frontend` (ainsi que les outils de test) sont installées.
- L’état initial de `TaskTimer_Bugged` est figé (commit/tag Git avant corrections) afin de produire des preuves « avant correction » fiables.
- La base `tasktimer_test` est configurée et isolée de `tasktimer`.

### 7.2 Critères de réussite — Phase 1 (Campagne initiale sur `TaskTimer_Bugged`)
- 100 % des tests automatisés et manuels prévus sont exécutés sans erreur d’environnement ni d’outillage.
- Les échecs révélant les anomalies initiales sont **reproduits, tracés et appuyés par des preuves** (commandes, sorties console, captures d’écran, état DB).
- *Rappel CDC :* un test qui échoue parce qu’il met en évidence un défaut de l’application est un test réussi sur le plan de la conception QA.

### 7.3 Critères de sortie et de réussite — Phase 2 (Après corrections / Réception)
- **Taux de réussite :** `100 %` des tests unitaires, d’intégration API et E2E au vert (`0` échec, `0` test ignoré).
- **Anomalies :** `0` anomalie de gravité **Bloquante** ou **Élevée** ouverte ; toute anomalie **Moyenne** ou **Faible** non corrigée est documentée avec sa cause et son impact.
- **Exigences :** conformité vérifiée sur **CR-1 à CR-6**, le **contrat API** et la **charte UI (Annexe A)**.
- **Sécurité :** `100 %` des entrées invalides/malveillantes rejetées avec `400` et `0` modification constatée en base.
- **Performance :** `0 %` d’erreurs HTTP sur `GET /api/tasks` et latences conformes aux seuils définis (`p50 < 50 ms`, `p95 < 150 ms`), ou écart documenté et analysé.
- **Couverture & limites :** rapport de couverture disponible et commenté de manière critique (la couverture indique les lignes exécutées, pas la pertinence des assertions ; les limites des tests — ex. environnement local, navigateur unique Chromium — sont explicitement exposées).

---

## 8. Priorités et ordre d’exécution

Les tests sont exécutés du plus rapide/isolé au plus intégré, en ciblant d’abord les risques de gravité **Élevée** et priorité **Haute** :

| Ordre | Phase / Type de test | Priorité | Risques couverts | Objectif principal |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Contrôle d’environnement (Smoke check)** | Haute | R-09 | Vérifier Docker `mongo:8.0.6`, la séparation `tasktimer_test`, et `GET /api/tasks => 200 []` (`:3000` et `:5173`). |
| **2** | **Tests unitaires (`validation.js`)** | Haute | R-02 | Valider instantanément les règles de validation sans dépendance externe. |
| **3** | **Tests d’intégration API (`tasks.api.test.js`)** | Haute | R-01, R-02, R-04, R-05 | Vérifier le contrat HTTP (`200/201/204/400/404/500`), le type `priority`, la persistance et `createdAt`/`updatedAt`. |
| **4** | **Tests de sécurité API** | Haute | R-02, R-04 | Vérifier le rejet d’entrées malveillantes/invalides sans aucune écriture en base. |
| **5** | **Tests E2E et conformité UI (Playwright)** | Haute / Moyenne | R-01, R-03, R-06, R-07 | Valider les parcours réels CRUD (succès + erreurs), la persistance après rechargement et la charte UI (Annexe A). |
| **6** | **Test de performance (`GET /api/tasks`)** | Basse | R-08 | Mesurer latence et taux d’erreur sous charge reproductible (100 tâches, 10 connexions concurrentes). |
| **7** | **Retests & Non-régression (Étape 5)** | Haute | Tous (R-01 à R-09) | Après chaque correction (ordre : `Élevée/Haute` → `Moyenne` → `Faible`), relancer le test lié + la suite complète et archiver les preuves avant/après. |
