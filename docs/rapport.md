# Rapport — Projet TaskTimer

- **Nom :** Damien Chabal
- **Classe :** CID3B
- **Enseignant :** Lymberis
- **Date :** 09.12.2026 *(v1.0 : 25.11.2026 — v1.1 : consolidation ENV3/ENV4, ANA1/ANA3/ANA4 et DOC4 suite au jalon formatif)*
- **Version :** 1.1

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

**Application :** TaskTimer est une application web de gestion de tâches composée d’un backend Node.js / Express / Mongoose / MongoDB et d’un frontend Vue 3 / Vite consommant l’API via le préfixe `/api`.

**Mandat :** Dans le cadre du module 450 (*Tester des applications*), j’interviens comme ingénieur QA afin d’évaluer la version fournie `TaskTimer_Bugged` (contenant des anomalies intentionnelles et sans tests automatisés).

**Objectifs du rapport :** documenter la mise en place reproductible de l’environnement, analyser l’application et reproduire les anomalies avant correction, formaliser le concept, la stratégie et le plan de test, automatiser et exécuter les tests (unitaires, intégration API, E2E, performance et sécurité), puis implémenter et vérifier les corrections avec preuves avant/après.

**Démarche respectée :** *comprendre avant de tester, tester avant de corriger.* Aucune ligne de code source applicatif (`backend/src/*`, `frontend/src/*`) n’a été modifiée à ce stade.

---

## 2. Mise en place de l’environnement

### 2.1 Matériel, système, versions et outils

| Composant | Spécification constatée |
| :--- | :--- |
| **Poste / OS** | Windows 11 `x64` (`Microsoft Windows NT 10.0.26200.0`), Intel Core i5-13500, 32 Go RAM |
| **Node.js / npm** | `v24.18.0` / `11.16.0` |
| **Backend** | Express `^4.19.2`, Mongoose `^8.6.0`, dotenv `^16.4.5`, cors `^2.8.5`, morgan `^1.10.0` |
| **Frontend** | Vue `^3.4.0`, Vite `^5.0.0` (`v5.4.21` installée), `@vitejs/plugin-vue ^5.0.0` |
| **Base de données** | **MongoDB `8.0.6` dans Docker Desktop** (conteneur `mongo`, port publié `0.0.0.0:27017->27017/tcp`, `mongosh 2.5.0`) |
| **Outils** | Git Bash, PowerShell (`npm.cmd`), navigateur Chromium (DevTools), éditeur de code |

> **Précision ENV3 :** MongoDB n’est pas installé en service natif Windows sur ce poste ; il est exécuté localement via **Docker Desktop** dans le conteneur `mongo` (image `mongo:8.0.6`) exposant le port `27017` sur l’hôte (`127.0.0.1:27017`).

### 2.2 Installation et lancement du backend, du frontend et de MongoDB

1. **Démarrage et vérification de MongoDB (Docker Desktop) :**
   ```bash
   docker ps --format "table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}"
   # NAMES   IMAGE         STATUS   PORTS
   # mongo   mongo:8.0.6   Up ...   0.0.0.0:27017->27017/tcp
   ```
   Vérification directe de la connexion authentifiée et de l’état de la base de test (secrets masqués) :
   ```bash
   docker exec mongo mongosh "mongodb://<MONGO_USER>:<MONGO_PASSWORD>@127.0.0.1:27017/tasktimer_test?authSource=admin" --quiet --eval "print('ping:', JSON.stringify(db.runCommand({ ping: 1 }))); print('tasks_test_count:', db.tasks.countDocuments());"
   # ping: {"ok":1}
   # tasks_test_count: 0
   ```

2. **Installation et lancement du backend** (Git Bash) :
   ```bash
   cd backend
   cp .env.example .env
   npm i
   # Mode démonstration (charge backend/.env -> base tasktimer) :
   npm run dev
   # Mode test isolé (charge backend/.env.test -> base tasktimer_test) :
   node --env-file=.env.test src/index.js
   ```

3. **Installation et lancement du frontend** (deuxième terminal Git Bash) :
   ```bash
   cd frontend
   npm i
   npm run dev
   ```

### 2.3 Variables d’environnement, authentification et base de test (sans secrets)

Le conteneur Docker `mongo:8.0.6` impose une authentification root (`MONGO_INITDB_ROOT_USERNAME` / `MONGO_INITDB_ROOT_PASSWORD`, base d’authentification `authSource=admin`). Les identifiants réels sont masqués ci-dessous (`<MONGO_USER>`, `<MONGO_PASSWORD>`).

- **Configuration démonstration — fichier `backend/.env`** *(chargé par défaut par `dotenv.config()` dans `backend/src/db/mongo.js` lors de `npm run dev`)* :
  ```env
  MONGODB_URI=mongodb://<MONGO_USER>:<MONGO_PASSWORD>@127.0.0.1:27017/tasktimer?authSource=admin
  PORT=3000
  ```
- **Configuration de test isolée — fichier `backend/.env.test`** *(modèle sans secrets versionné dans `backend/.env.test.example`)* :
  ```env
  MONGODB_URI=mongodb://<MONGO_USER>:<MONGO_PASSWORD>@127.0.0.1:27017/tasktimer_test?authSource=admin
  PORT=3000
  ```

**Distinction démonstration vs test et moment d’activation :**
- **Démonstration (`tasktimer`, via `backend/.env`)** : utilisée uniquement pour le démarrage standard (`npm run dev`) et les contrôles non destructifs. Aucune réinitialisation ni écriture de test destructif n’y est exécutée.
- **Test isolé (`tasktimer_test`, via `backend/.env.test`)** : activée explicitement lors de chaque exploration dynamique destructive (Étape 2) et pour toutes les campagnes automatisées (Étape 4–5) à l’aide de l’option native Node.js v24 `node --env-file=.env.test src/index.js` (les variables déjà présentes dans `process.env` ne sont pas écrasées par `dotenv.config()`, ce qui évite toute modification du code source avant l’Étape 5).

### 2.4 Vérification du démarrage de l’API et de l’interface, avec preuves

1. **Incident initial observé le 25.11.2026 (`P-ENV-01`) :** lors du premier démarrage avec le `.env` copié brut depuis `.env.example` (sans authentification), Mongoose affichait `[MongoDB] connected`, mais `GET /api/tasks` déclenchait dans les logs backend `[BUG-ERROR] Command find requires authentication`, transformé par le middleware d’erreur buggé (`server.js:12-15`) en `HTTP 200 {"error":"Something went wrong"}`.
2. **Vérification nominale après configuration de l’authentification (09.12.2026 — `P-ENV-03` et `P-ENV-04`) :**
   - **Base de démonstration (`backend/.env` → `tasktimer`) :**
     - Log backend : `[MongoDB] connected`, `GET /api/tasks 200 10.300 ms - 2`.
     - Réponse HTTP directe (`GET http://127.0.0.1:3000/api/tasks`) : **`HTTP 200`** avec corps **`[]`**.
   - **Base de test isolée (`backend/.env.test` → `tasktimer_test`, vide) :**
     - Appel direct API (`GET http://127.0.0.1:3000/api/tasks`) : **`HTTP 200`**, corps **`[]`**.
     - Appel via proxy Vite (`GET http://localhost:5173/api/tasks`) : **`HTTP 200`**, corps **`[]`**.
     - Navigateur (`http://localhost:5173`) : clic sur `Create task` → requête réseau `GET http://localhost:5173/api/tasks` → `200 OK` (`[]`) → affichage `No tasks yet.` sans erreur.

**Preuves associées :**
- `P-ENV-01` (25.11.2026 — démarrage initial + erreur d’authentification observée) : ![P-ENV-01](images/frontback.png)
- `P-ENV-02` (25.11.2026 — premier affichage de l’interface) : ![P-ENV-02](images/interface.png)
- `P-ENV-03` (09.12.2026 — trace Docker, `mongosh`, démarrage backend `tasktimer` & `tasktimer_test`, comparaison `:3000` vs proxy `:5173`) : [P-ENV-03_mongodb_et_demo.txt](preuves/P-ENV-03_mongodb_et_demo.txt)
- `P-ENV-04` (09.12.2026 — interface nominale après clic `Create task` sur `tasktimer_test` vide, `GET /api/tasks => 200 []`) : ![P-ENV-04](images/P-ENV-04_ui_nominal.png)

### 2.5 Difficultés et solutions

| Difficulté rencontrée | Cause | Solution retenue |
| :--- | :--- | :--- |
| PowerShell bloque l’exécution de `npm` (`PSSecurityException` sur `npm.ps1`) | Politique d’exécution de scripts Windows restreinte | Utilisation de **Git Bash** ou de `npm.cmd` sous PowerShell. |
| Commande `copy .env.example .env` du README non reconnue dans Git Bash | Syntaxe spécifique à `cmd.exe` | Remplacée par `cp .env.example .env` dans Git Bash. |
| `GET /api/tasks` renvoie `200 {"error":"Something went wrong"}` au premier lancement | Le conteneur Docker `mongo:8.0.6` exige une authentification (`Command find requires authentication`), non présente dans `.env.example` ; le middleware `server.js:14` masque l’erreur en `200` | Ajout des paramètres d’authentification (`?authSource=admin`) dans `backend/.env` et création de `backend/.env.test` (modèle sans secrets `backend/.env.test.example`), puis vérification de `GET /api/tasks => 200 []`. |

---

## 3. Analyse initiale de l’application

### 3.1 Description des composants et exploration de l’UI et de l’API

**Backend (`backend/src/`) :**
- `index.js` et `db/mongo.js` : lecture de `MONGODB_URI`, connexion Mongoose et démarrage Express sur le port `3000`.
- `server.js` : middlewares `cors()`, `express.json()`, `morgan('dev')`, routeur `/api/tasks` et middleware d’erreur global (`L12-15`) renvoyant systématiquement `HTTP 200`.
- `routes/tasks.js` : routes `GET /`, `GET /:id` (hors périmètre obligatoire), `POST /`, `PUT /:id`, `DELETE /:id`.
- `services/taskService.js` : opérations Mongoose (`listTasks`, `getTaskById`, `createTask`, `updateTask`, `deleteTask`).
- `models/task.js` : schéma `Task` (`title`, `description`, `priority: Number`, `createdAt`, `updatedAt`, `dueDate`).
- `utils/validation.js` : `validateTaskPayload(payload)` retournant toujours `true`.

**Frontend (`frontend/src/`) :**
- `App.vue` : interface Vue 3 unique (barre d’outils, formulaire de création, zone `#errors`, liste des tâches avec édition en ligne et suppression).
- `vite.config.js` : serveur de développement sur `:5173` avec proxy `/api` → `http://localhost:3000`.
- `index.html` : titre HTML `<title>TaskTimer (Bug)</title>`.

**Exploration dynamique réalisée (09.12.2026, sur `tasktimer_test`) :**
- Exécution de requêtes HTTP réelles sur l’API (`:3000`) et via le proxy Vite (`:5173`) avec relevé systématique de l’état MongoDB (`tasktimer_test`) avant et après chaque opération (`P-API-01` : [P-API-reproduction.txt](preuves/P-API-reproduction.txt)).
- Parcours complet des actions utilisateur dans le navigateur Chromium sur `http://localhost:5173` : chargement nominal, soumission vide, création renseignée + rechargement, édition (`Edit` → `Save`) sur tâche réelle seedée + rechargement, suppression (`Delete`) + rechargement, et contrôle de la charte visuelle Annexe A (`P-UI-01` : [P-UI-backend-trace.txt](preuves/P-UI-backend-trace.txt) et captures `P-B05-*` à `P-B07-*`).
- **Aucune correction n’a été apportée au code source applicatif.**

#### Comparaison de l’interface actuelle avec la charte UI (Annexe A)

| Élément (Annexe A / CR-3 / CR-6) | Exigence attendue | Observé dans `App.vue` / navigateur (`P-ENV-04`, `P-B05-02`) | Conformité |
| :--- | :--- | :--- | :--- |
| Titre onglet navigateur | Libellé français propre | `TaskTimer (Bug)` (`index.html:1`) | Non conforme |
| Bouton de chargement / barre d’outils | Libellé français cohérent (`Afficher les tâches`), bleu `#007BFF` | Libellé trompeur `Create task` (qui appelle `loadTasks`), fond vert `#2ecc71` | Non conforme |
| Bouton principal d’ajout | Libellé exact `+ Ajouter une tâche`, fond `#007BFF`, survol `#0056b3` | Libellé `Create`, classe `.btn-bad` fond `#2ecc71`, aucune règle `:hover` `#0056b3` | Non conforme |
| Libellés des actions et état vide | Français (`Modifier`, `Supprimer`, `Enregistrer`, `Annuler`, etc.) | Anglais : `Edit`, `Delete`, `Save`, `Cancel`, `No tasks yet.`, `Load failed` | Non conforme |
| Affichage des priorités dans la liste | Français : `Faible`, `Moyenne`, `Élevée` | Valeur brute API : `[medium]` (ex. `Tâche UI test [medium]`) | Non conforme |
| Police et taille de base | `Arial` ou `Roboto`, taille `14 px` | `"Times New Roman", serif`, `12px` (`.container` `App.vue:76`) | Non conforme |
| Zone d’erreur (`#errors`) | Texte `#c1121f`, fond `#ffeef0`, format `Erreur : [message]` sous l’action concernée | `style="color:#333"` sans fond `#ffeef0`, unique bloc hors formulaire, non alimenté lors des échecs `POST`/`PUT`/`DELETE` | Non conforme |
| Mise à jour de la liste | Uniquement après confirmation du succès API | Mises à jour optimistes avant réponse sur création, édition et suppression | Non conforme |

### 3.2 Anomalies observées avant les tests automatisés

> **Environnement commun :** Windows 11, Node.js `v24.18.0`, API `http://127.0.0.1:3000`, Frontend `http://localhost:5173`, MongoDB Docker `mongo:8.0.6` (`127.0.0.1:27017`), base isolée `tasktimer_test`.
>
> **Note méthodologique sur la gravité (ANA4) :** conformément au cahier des charges, la gravité **`Bloquante`** est réservée aux défauts qui empêchent l’utilisation de l’application ou la réalisation des tests. Une fois la connexion MongoDB authentifiée configurée (`ENV3`/`ENV4`), l’application démarre, `GET /api/tasks` répond `200`, les tests unitaires/API/UI peuvent être exécutés et des tâches peuvent être préparées en base de test. Les anomalies rendant une fonction essentielle (création, édition, suppression) inutilisable ou compromettant les données relèvent donc de la gravité **`Élevée`**, avec une **priorité `Haute`** motivée par l’urgence de correction.

| ID | Composant | Préconditions et données | Étapes de reproduction | Attendu | Observé | Preuve | Gravité (impact) | Priorité (urgence) | Statut |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **B-01** | Validation / Modèle / API (`validation.js`, `task.js`, `tasks.js`) | API sur `tasktimer_test` vide (`count = 0`) ; données : `{}`, `{"title":"","priority":1}` | 1) Appeler `validateTaskPayload({})` et `validateTaskPayload({title:"",priority:"medium"})`. 2) Envoyer `POST /api/tasks` avec `{"title":"","priority":1}`. 3) Consulter `tasktimer_test.tasks`. | Rejet `HTTP 400` avec `{ error }` ; aucune tâche créée (`count = 0`). | `validateTaskPayload` retourne `true` ; `POST` répond **`HTTP 201`** avec `{"title":"","description":"","priority":1,"_id":"6b190edc9d6f2bcb286b9fd5",...}` et la tâche vide est **persistée en base** (`count = 1`). | [P-API-reproduction.txt](preuves/P-API-reproduction.txt) (§B-01) + `validation.js:1-3`, `task.js:3` | **Élevée** : données invalides enregistrées en base (CR-2) ; lecture et autres tests restent possibles. | **Haute** : urgence immédiate pour garantir l’intégrité des données. | Confirmé (Ouvert) |
| **B-02** | Modèle / API (`task.js`, `tasks.js`) | `tasktimer_test` vide puis 1 tâche seedée (`_id: 6b190edce2cb5e781942122d`) ; données : `POST {"title":"Ma tache","priority":"medium","description":"Test"}` et `PUT {"title":"Modif","priority":"high","description":"Desc"}` | 1) Envoyer `POST /api/tasks` avec `priority: "medium"`. 2) Vérifier la base. 3) Envoyer `PUT /api/tasks/<id>` avec `priority: "high"` et vérifier la base. | `POST` → `201` + tâche créée ; `PUT` → `200` + tâche mise à jour avec priorité texte. | `POST` → **`HTTP 500 {"error":"create failed"}`** (`count = 0`) ; `PUT` → **`HTTP 500 {"error":"update failed"}`** (document inchangé en base). Cause : `priority: Number` dans `task.js:5` (`CastError`). | [P-API-reproduction.txt](preuves/P-API-reproduction.txt) (§B-02) + [P-UI-backend-trace.txt](preuves/P-UI-backend-trace.txt) + `task.js:5` | **Élevée** : fonctions essentielles création/modification conformes au contrat inutilisables ; l’app démarre et `GET`/tests restent exécutables. | **Haute** : à corriger en premier car bloque le flux nominal API et UI. | Confirmé (Ouvert) |
| **B-03** | Service / Modèle (`taskService.js`, `task.js`) | 1 tâche seedée dans `tasktimer_test` (`_id: 6b190edce2cb5e781942122e`, `description: "Description initiale"`, `createdAt = updatedAt = 2026-12-01T10:00:00.000Z`) ; données : `{"title":"Apres modif","priority":2}` (sans `description`) | 1) Relever l’état DB initial. 2) Envoyer `PUT /api/tasks/<id>` sans champ `description`. 3) Comparer la réponse et l’état DB après. | `200`, `createdAt` inchangé (`2026-12-01T10:00:00.000Z`), `updatedAt` actualisé, `description` remplacée par `""`. | `HTTP 200`, mais **`createdAt` écrasé** à `2026-12-09T08:18:36.282Z`, **`updatedAt` figé** à `2026-12-01T10:00:00.000Z`, et **`description` conservée** à `"Description initiale"` (confirmé en base). | [P-API-reproduction.txt](preuves/P-API-reproduction.txt) (§B-03) + `taskService.js:5`, `task.js:6-10` | **Moyenne** : fonction dégradée (métadonnées temporelles et remplacement `PUT` non conformes à CR-5/§4). | **Moyenne** : à traiter après les défauts CRUD/validation. | Confirmé (Ouvert) |
| **B-04a** | Middleware d’erreur / API (`server.js`) | API sur `tasktimer_test` vide (`count = 0`) ; données : corps JSON cassé `{"title":"bad"` | 1) Envoyer `POST /api/tasks` avec `Content-Type: application/json` et le corps brut `{"title":"bad"`. 2) Vérifier le statut, le corps et la base. | **`HTTP 400`** avec `{ error }` descriptif ; base inchangée (`count = 0`). | **`HTTP 200`** avec `{"error":"Something went wrong"}` ; log serveur `[BUG-ERROR] Expected ',' or '}'...` ; base inchangée (`count = 0`). | [P-API-reproduction.txt](preuves/P-API-reproduction.txt) (§B-04a) + [P-UI-backend-trace.txt](preuves/P-UI-backend-trace.txt) + `server.js:12-15` | **Élevée** : masque une erreur client en statut `200 OK` (contrat API rompu, clients HTTP trompés). | **Haute** : indispensable pour une gestion fiable des erreurs côté client et tests API. | Confirmé (Ouvert) |
| **B-04b** | Middleware d’erreur / Routes (`server.js`, `tasks.js`) | API connectée à MongoDB sans authentification (simulant une erreur interne DB sur port `3001`) ; routes `GET /api/tasks` et `DELETE /api/tasks/507f191e810c197299999999` | 1) Envoyer `GET /api/tasks` lors d’une panne/refus DB. 2) Envoyer `DELETE /api/tasks/507f191e810c197299999999`. 3) Relever codes HTTP et logs. | **`HTTP 500`** avec `{ error }` sur les deux endpoints ; aucune modification DB. | `GET` → **`HTTP 200 {"error":"Something went wrong"}`** (`[BUG-ERROR] Command find requires authentication`) ; `DELETE` → **`HTTP 204`** sans corps (erreur avalée par `catch`). | [P-API-reproduction.txt](preuves/P-API-reproduction.txt) (§B-04b) + `P-ENV-01` (`images/frontback.png`) + `server.js:14`, `tasks.js:10` | **Élevée** : les pannes serveur sont masquées en `200`/`204` (faux succès sur échec interne). | **Haute** : compromet la fiabilité du diagnostic et du contrat HTTP. | Confirmé (Ouvert) |
| **B-04c** | Routes API (`tasks.js`) | API sur `tasktimer_test` vide (`count = 0`) ; ID ObjectId valide inexistant `507f191e810c197299999999` | 1) Envoyer `PUT /api/tasks/507f191e810c197299999999` avec `{"title":"Inconnue","priority":1}`. 2) Envoyer `DELETE /api/tasks/507f191e810c197299999999`. 3) Vérifier la base. | **`HTTP 404`** avec `{ error }` pour `PUT` et `DELETE` ; base inchangée (`count = 0`). | `PUT` → **`HTTP 200`** avec corps **`null`** ; `DELETE` → **`HTTP 204`** vide ; base inchangée (`count = 0`). | [P-API-reproduction.txt](preuves/P-API-reproduction.txt) (§B-04c) + `tasks.js:9-10` | **Élevée** : contrat API non respecté sur ressources absentes (faux succès `200`/`204`). | **Haute** : attendu explicitement au contrat API (§4) et requis pour les tests d’intégration. | Confirmé (Ouvert) |
| **B-05** | Frontend création (`App.vue`) | Page `:5173` ouverte, `tasktimer_test` vide ; **Cas 1** : titre `""`, priorité `medium` ; **Cas 2** : titre `"Tâche UI test"`, priorité `medium`, description `"Test création UI"` | 1) Cliquer `Create` à vide (Cas 1) puis observer réseau, `#errors`, liste et formulaire. 2) Remplir Cas 2, cliquer `Create`, observer. 3) Recharger la page et cliquer `Create task`. | Validation UI sur titre vide ; sinon `POST` → erreur visible `Erreur : ...` sous l’action, liste inchangée, saisie conservée si échec. | **Cas 1 & Cas 2** : `POST /api/tasks` → `HTTP 500 {"error":"create failed"}` ; `#errors` absent du DOM ; tâches ajoutées optimistiquement (`[medium]` puis `Tâche UI test [medium]`) ; formulaire vidé malgré l’échec ; après rechargement (`GET => 200 []`), toutes les tâches ont disparu (`No tasks yet.`). | ![P-B05-01](images/P-B05_soumission_vide.png) ![P-B05-02](images/P-B05_creation_optimiste.png) ![P-B05-03](images/P-B05_apres_rechargement.png) + [P-UI-backend-trace.txt](preuves/P-UI-backend-trace.txt) | **Élevée** : création UI trompeuse avec perte des saisies (CR-1, CR-2, CR-4) ; l’app reste navigable. | **Haute** : induit l’utilisateur en erreur et détruit sa saisie. | Confirmé (Ouvert) |
| **B-06** | Frontend édition (`App.vue`) | `tasktimer_test` contient 1 tâche seedée (`_id: 6b190f50ef8a8090a3847f90`, `title: "Tache seedee DB"`, `priority: "medium"`) ; nouvelle valeur `"Titre modifie UI"` | 1) Cliquer `Create task` pour charger la tâche. 2) Cliquer `Edit`, saisir `"Titre modifie UI"`, cliquer `Save`. 3) Observer réseau, `#errors`, liste. 4) Recharger, cliquer `Create task` et inspecter la DB. | Requête `PUT /api/tasks/6b190f50ef8a8090a3847f90` ; mise à jour de la liste uniquement après `200`, sinon message d’erreur visible. | Le navigateur envoie **`PUT /api/tasks/0`** (index tableau au lieu de `_id`) → API répond **`HTTP 400 {"error":"invalid task id"}`** ; `#errors` absent ; la liste affiche optimistiquement `"Titre modifie UI"` ; après rechargement et contrôle `mongosh`, le titre en base reste **`"Tache seedee DB"`**. | ![P-B06-01](images/P-B06_avant_edit.png) ![P-B06-02](images/P-B06_apres_save.png) ![P-B06-03](images/P-B06_apres_rechargement.png) + [P-API-reproduction.txt](preuves/P-API-reproduction.txt) + [P-UI-backend-trace.txt](preuves/P-UI-backend-trace.txt) | **Élevée** : fonction essentielle d’édition UI totalement inopérante en base (CR-1, CR-4) ; consultation toujours possible. | **Haute** : aucune modification utilisateur n’est persistée. | Confirmé (Ouvert) |
| **B-07** | Frontend suppression (`App.vue`) | `tasktimer_test` contient 1 tâche seedée (`_id: 6b190f50ef8a8090a3847f90`, `title: "Tache seedee DB"`) affichée dans la liste | 1) Cliquer `Delete` sur `"Tache seedee DB"`. 2) Observer réseau et liste. 3) Recharger, cliquer `Create task` et inspecter `tasktimer_test`. | Requête **`DELETE /api/tasks/6b190f50ef8a8090a3847f90`** (`204`), retrait après succès et suppression réelle en base. | Le navigateur envoie **`GET /api/tasks/6b190f50ef8a8090a3847f90`** (`HTTP 200`) ; la tâche disparaît du DOM (`No tasks yet.`) ; après rechargement et contrôle `mongosh`, `"Tache seedee DB"` est **toujours présente en base** et réapparaît dans la liste. | ![P-B07-01](images/P-B07_apres_delete.png) ![P-B07-02](images/P-B07_apres_rechargement.png) + [P-UI-backend-trace.txt](preuves/P-UI-backend-trace.txt) | **Élevée** : fonction essentielle de suppression UI inopérante en base (CR-1, CR-4) ; consultation toujours possible. | **Haute** : donne l’illusion d’une suppression qui échoue silencieusement. | Confirmé (Ouvert) |
| **B-08** | Interface / Charte UI (`App.vue`, `index.html`) | Page `:5173` ouverte avec liste vide puis tâche chargée (`Tache seedee DB`) | Inspecter les textes affichés, le titre de page et la feuille CSS active (`App.vue`) face à l’Annexe A et CR-3/CR-6. | Français (`+ Ajouter une tâche`, `Faible`/`Moyenne`/`Élevée`), `#007BFF`/`#0056b3`, Arial/Roboto `14px`, erreur `#c1121f`/`#ffeef0`. | Titre `TaskTimer (Bug)`, libellés anglais (`Create task`, `Create`, `Edit`, `Delete`, `Save`, `Cancel`, `No tasks yet.`), priorité brute `[medium]`, boutons verts `#2ecc71` sans survol `#0056b3`, `"Times New Roman", serif` `12px`, `#errors` en `#333` sans fond `#ffeef0`. | ![P-ENV-04](images/P-ENV-04_ui_nominal.png) ![P-B05-02](images/P-B05_creation_optimiste.png) + `App.vue:4-88`, `index.html:1` | **Moyenne** : expérience dégradée (bouton `Create task` trompeur) et non-conformité Annexe A / CR-3 / CR-6. | **Moyenne** : à corriger après la remise en état fonctionnelle du CRUD et des erreurs. | Confirmé (Ouvert) |

### 3.3 Suivi des hypothèses vs anomalies reproduites

Lors de l’analyse statique initiale (25.11.2026), 7 comportements étaient restés à l’état d’hypothèses issues de la lecture du code. **La campagne dynamique du 09.12.2026 sur `tasktimer_test` a permis de les confirmer toutes :**

| ID | Hypothèse initiale (25.11.2026) | Statut au 09.12.2026 | Élément de confirmation |
| :--- | :--- | :--- | :--- |
| **B-01 (DB)** | Persistance réelle d’une tâche à titre vide si `priority` est numérique | **Confirmée** | `POST {"title":"","priority":1}` → `201` + document `_id: 6b190edc9d6f2bcb286b9fd5` vérifié dans `tasktimer_test` (`P-API-01`). |
| **B-03** | `PUT` écrase `createdAt`, fige `updatedAt` et ne vide pas `description` | **Confirmée** | `createdAt` modifié de `2026-12-01` à `2026-12-09`, `updatedAt` resté au `2026-12-01`, `description` restée `"Description initiale"` (`P-API-01`). |
| **B-04c (404)** | ObjectId valide inexistant renvoie `200 null` (`PUT`) et `204` (`DELETE`) | **Confirmée** | `PUT` → `200 null`, `DELETE` → `204` vide sur `507f191e810c197299999999` (`P-API-01`). |
| **B-05** | Création optimiste UI (vide et renseignée), erreurs avalées, formulaire vidé | **Confirmée** | Captures `P-B05-01` à `P-B05-03` + logs `POST /api/tasks 500` (`P-UI-01`). |
| **B-06 (UI)** | Édition UI envoie `PUT /api/tasks/0` (`400`) mais modifie le DOM localement | **Confirmée** | Captures `P-B06-01` à `P-B06-03` + log `PUT /api/tasks/0 400` + `mongosh` confirmant `"Tache seedee DB"` inchangé (`P-UI-01`). |
| **B-07** | Bouton `Delete` envoie `GET` au lieu de `DELETE` et masque la tâche dans le DOM | **Confirmée** | Captures `P-B07-01` et `P-B07-02` + log `GET /api/tasks/6b190f50ef8a8090a3847f90 200` + réapparition après reload (`P-UI-01`). |
| **B-08** | Libellés anglais, boutons verts `#2ecc71`, Times New Roman `12px`, `[medium]` | **Confirmée** | Captures `P-ENV-04`, `P-B05-02`, `P-B06-01` + inspection feuille CSS active d’`App.vue`. |

**Point restant à observer dynamiquement en Étape 4 (E2E) :**
- **Affichage visuel du bloc `#errors` en cas d’échec réseau sur `loadTasks()` (`B-08` / `CR-4`)** : l’inspection CSS confirme `style="color:#333"` sans fond `#ffeef0`, mais le rendu visuel effectif du texte `Erreur : Load failed` sera capturé lors du test E2E simulant une coupure réseau/erreur `500` via Playwright.

---

## 4. Concept de test

*Détail complet disponible dans `docs/TESTING.md` — à intégrer ici pour le jalon suivant (Étape 3).*

### 4.1 Objectifs
*Non intégré dans le rapport à ce jalon (voir `docs/TESTING.md` §1).*

### 4.2 Périmètre et exclusions
*Non intégré dans le rapport à ce jalon (voir `docs/TESTING.md` §2).*

### 4.3 Types et niveaux de tests
*Non intégré dans le rapport à ce jalon (voir `docs/TESTING.md` §4).*

### 4.4 Risques, impacts et liens avec les anomalies
*Non intégré dans le rapport à ce jalon (voir `docs/TESTING.md` §3).*

### 4.5 Ressources, données et environnement de test
*Non intégré dans le rapport à ce jalon (voir `docs/TESTING.md` §6).*

### 4.6 Critères d’entrée et de sortie mesurables
*Non intégré dans le rapport à ce jalon (voir `docs/TESTING.md` §7).*

---

## 5. Stratégie et plan de test

### 5.1 Approche basée sur les risques et priorisation justifiée
*Non intégré dans le rapport à ce jalon (voir `docs/TESTING.md` §3 et §8).*

### 5.2 Outils et justification
*Non intégré dans le rapport à ce jalon (voir `docs/TESTING.md` §5).*

### 5.3 Ordre d’exécution et justification
*Non intégré dans le rapport à ce jalon (voir `docs/TESTING.md` §8).*

### 5.4 Scénarios couvrant CRUD, erreurs et limites pertinentes
*Non réalisé à ce stade (prévu à l’Étape 4).*

### 5.5 Cas de test détaillés et conditions de réussite
*Non réalisé à ce stade (prévu à l’Étape 4).*

---

## 6. Implémentation et exécution des tests

### 6.1 Architecture et fichiers des tests
*Non réalisé à ce stade (prévu à l’Étape 4).*

### 6.2 Commandes, configuration et préparation des données
*Non réalisé à ce stade (prévu à l’Étape 4).*

### 6.3 Tests unitaires
*Non réalisé à ce stade (prévu à l’Étape 4).*

### 6.4 Tests d’intégration API
*Non réalisé à ce stade (prévu à l’Étape 4).*

### 6.5 Tests E2E
*Non réalisé à ce stade (prévu à l’Étape 4).*

### 6.6 Performance
*Non réalisé à ce stade (prévu à l’Étape 4).*

### 6.7 Sécurité
*Non réalisé à ce stade (prévu à l’Étape 4).*

### 6.8 Preuves
*Non réalisé à ce stade (prévu à l’Étape 4).*

---

## 7. Résultats et analyse
*Non réalisé à ce stade (prévu après l’Étape 4).*

---

## 8. Corrections et vérification
*Non réalisé à ce stade (prévu à l’Étape 5).*

---

## 9. Conclusion et bilan
*Non réalisé à ce stade (prévu en fin de projet).*

---

## 10. Annexes et fichiers remis

### 10.1 Index des preuves produites à ce stade (traçabilité séance → preuve)

| ID Preuve | Fichier | Date / Séance | Critère / Anomalie | Ce que démontre la preuve |
| :--- | :--- | :--- | :--- | :--- |
| **P-ENV-01** | `docs/images/frontback.png` | 25.11.2026 (S1) | ENV1, ENV2, ENV5, B-04b | Démarrage Vite (`:5173`) et backend (`:3000`) + erreur initiale `[BUG-ERROR] Command find requires authentication`. |
| **P-ENV-02** | `docs/images/interface.png` | 25.11.2026 (S1) | ENV2 | Premier affichage de la page TaskTimer dans le navigateur. |
| **P-ENV-03** | `docs/preuves/P-ENV-03_mongodb_et_demo.txt` | 09.12.2026 (S2) | ENV3, ENV4 | Conteneur Docker `mongo:8.0.6`, ping `mongosh`, démarrage `backend/.env` (`tasktimer`) et `backend/.env.test` (`tasktimer_test`), `GET /api/tasks => 200 []` en direct (`:3000`) et via proxy Vite (`:5173`). |
| **P-ENV-04** | `docs/images/P-ENV-04_ui_nominal.png` | 09.12.2026 (S2) | ENV4, ANA1, B-08 | État nominal de l’interface après clic `Create task` (`GET /api/tasks => 200 []`, affichage `No tasks yet.`) et constat des écarts charte UI. |
| **P-API-01** | `docs/preuves/P-API-reproduction.txt` | 09.12.2026 (S2) | ANA1, ANA3, B-01 à B-04c, B-06 | Requêtes HTTP, statuts, corps de réponse et états MongoDB avant/après sur `tasktimer_test` pour `B-01`, `B-02`, `B-03`, `B-04a`, `B-04b`, `B-04c` et `B-06` (API). |
| **P-UI-01** | `docs/preuves/P-UI-backend-trace.txt` | 09.12.2026 (S2) | ENV4, ANA1, ANA3, B-05 à B-07 | Logs serveur Express (`morgan`) correspondant aux actions navigateur (`GET 200`, `POST 500`, `PUT /api/tasks/0 400`, `GET /api/tasks/<id> 200`). |
| **P-B05-01** | `docs/images/P-B05_soumission_vide.png` | 09.12.2026 (S2) | ANA1, ANA3, B-05 | Ajout optimiste d’une tâche vide `[medium]` sans erreur visible après `POST => 500`. |
| **P-B05-02** | `docs/images/P-B05_creation_optimiste.png` | 09.12.2026 (S2) | ANA1, ANA3, B-05, B-08 | Ajout optimiste de `Tâche UI test [medium]` + vidage du formulaire malgré `POST => 500`. |
| **P-B05-03** | `docs/images/P-B05_apres_rechargement.png` | 09.12.2026 (S2) | ANA1, ANA3, B-05 | Disparition des tâches après rechargement (`GET => 200 []`, `No tasks yet.`). |
| **P-B06-01** | `docs/images/P-B06_avant_edit.png` | 09.12.2026 (S2) | ANA1, ANA3, B-06 | Tâche réelle seedée `Tache seedee DB [medium]` chargée depuis `tasktimer_test`. |
| **P-B06-02** | `docs/images/P-B06_apres_save.png` | 09.12.2026 (S2) | ANA1, ANA3, B-06 | Affichage optimiste de `Titre modifie UI [medium]` malgré `PUT /api/tasks/0 => 400`. |
| **P-B06-03** | `docs/images/P-B06_apres_rechargement.png` | 09.12.2026 (S2) | ANA1, ANA3, B-06 | Retour de `Tache seedee DB [medium]` après rechargement (non persisté en base). |
| **P-B07-01** | `docs/images/P-B07_apres_delete.png` | 09.12.2026 (S2) | ANA1, ANA3, B-07 | Disparition visuelle immédiate après clic `Delete` (`GET /api/tasks/<id> => 200`). |
| **P-B07-02** | `docs/images/P-B07_apres_rechargement.png` | 09.12.2026 (S2) | ANA1, ANA3, B-07 | Réapparition de `Tache seedee DB [medium]` après rechargement (document inchangé en base). |

### 10.2 Preuves prévues aux prochains jalons

- **Jalon Étape 4 (Automatisation sur version initiale buggée) :** sorties consoles et rapports HTML/JSON pour Vitest (`test:unit`, `test:integration`, `test:security`, `test:coverage`), Playwright (`test:e2e`, captures d’échec dont l’affichage `#errors`), et Autocannon (`test:perf` sur `GET /api/tasks` avec 100 tâches).
- **Jalon Étape 5 (Corrections et non-régression) :** commits Git traçables, captures et sorties tests **avant/après** pour chaque anomalie `B-01` à `B-08`, et rapport complet de non-régression au vert.

### 10.3 Fichiers remis à ce stade

- Rapport : `docs/rapport.md` (export PDF à générer avant remise)
- Concept et stratégie de test : `docs/TESTING.md`
- Journal de travail : `docs/JDT_DamienChabal.xlsx`
- Configuration modèle sans secrets : `backend/.env.example`, `backend/.env.test.example`
- Dossiers de preuves : `docs/images/` et `docs/preuves/`
