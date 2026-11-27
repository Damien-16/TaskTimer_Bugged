# Rapport — Projet TaskTimer

- **Nom :** Damien Chabal
- **Classe :** *CID3B*
- **Enseignant :** *Lymberis*
- **Date :** 25.11.2026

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

**Application :** TaskTimer est une application web de gestion de tâches faite avec Node.js, Express, MongoDB pour le backend et Vue 3 / Vite pour le frontend.

**Mandat :** Dans le cadre du module 450, je dois évaluer la version `TaskTimer_Bugged`.

**Objectifs du rapport :** documenter l’environnement, analyser les anomalies, définir la stratégie et les cas de test, automatiser les tests, puis corriger et vérifier les bugs.

---

## 2. Mise en place de l’environnement

### 2.1 Matériel, système, versions et outils

- **PC / OS :** Windows 11 (`x64`), Intel Core i5-13500, 32 Go RAM
- **Node.js / npm :** `v24.18.0` / `11.16.0`
- **Backend :** Express `4.19`, Mongoose `8.6`
- **Frontend :** Vue `3.4`, Vite `5.0`
- **Base de données :** MongoDB local sur `127.0.0.1:27017`
- **Outils :** Git Bash, navigateur web, éditeur de code

### 2.2 Installation et lancement du backend, du frontend et de MongoDB

1. **MongoDB :** démarrer MongoDB sur le port `27017`.
2. **Backend** (dans Git Bash) :
```bash
cd backend
cp .env.example .env
npm i
npm run dev
```
3. **Frontend** (dans un deuxième terminal Git Bash) :
```bash
cd frontend
npm i
npm run dev
```

### 2.3 Variables d’environnement et base de test, sans secrets

Fichier `backend/.env` (démonstration) :
```env
MONGODB_URI=mongodb://127.0.0.1:27017/tasktimer
PORT=3000
```

Base de test séparée prévue (`backend/.env.test`) pour ne pas modifier les données de démo :
```env
MONGODB_URI=mongodb://127.0.0.1:27017/tasktimer_test
PORT=3000
```

### 2.4 Vérification du démarrage de l’API et de l’interface, avec preuves

- **API (`http://localhost:3000`) :** le serveur démarre et répond à `GET http://127.0.0.1:3000/api/tasks` (réponse observée : `HTTP 200` avec `{"error":"Something went wrong"}`).
- **Interface (`http://localhost:5173`) :** la page TaskTimer s’affiche dans le navigateur.
- **Preuves :**
  - `P-ENV-01` : ![preuve](images/frontback.png)
  - `P-ENV-02` : ![interface](images/interface.png)

### 2.5 Difficultés et solutions

- **PowerShell bloque `npm` :** utilisation de **Git Bash** ou `npm.cmd`.
- **Commande `copy` du README :** remplacée par `cp .env.example .env` sous Git Bash.

---

## 3. Analyse initiale de l’application

### 3.1 Description des composants et exploration de l’UI et de l’API

**Backend (`backend/src/`) :**
- `index.js` et `db/mongo.js` : connexion MongoDB et démarrage du serveur sur le port `3000`.
- `server.js` : configuration Express (`cors`, `express.json`, `morgan`), montage de `/api/tasks` et middleware d’erreur global.
- `routes/tasks.js` : routes `GET`, `POST`, `PUT /:id`, `DELETE /:id` (et `GET /:id`).
- `services/taskService.js` : accès MongoDB via Mongoose (`listTasks`, `createTask`, `updateTask`, `deleteTask`).
- `models/task.js` : schéma Mongoose `Task` (`title`, `description`, `priority`, `createdAt`, `updatedAt`, `dueDate`).
- `utils/validation.js` : fonction `validateTaskPayload`.

**Frontend (`frontend/src/`) :**
- `App.vue` : page unique Vue 3 avec chargement de la liste, formulaire d’ajout, édition en ligne, suppression et zone d’erreur `#errors`.
- `vite.config.js` : proxy `/api` vers `http://localhost:3000`.

**Exploration réalisée :**
- Lecture complète du code backend et frontend comparé au cahier des charges (CR-1 à CR-6, contrat API §4, Annexe A).
- Tests manuels côté Node/Mongoose (`validateTaskPayload`, `Task.validateSync()`) et requêtes HTTP réelles sur `http://127.0.0.1:3000/api/tasks`.
- Aucune correction n’a été faite à cette étape.

### 3.2 Anomalies observées avant les tests automatisés

Environnement commun : Windows 11, Node.js `v24.18.0`, API `http://127.0.0.1:3000`, Frontend `http://localhost:5173`, MongoDB Docker `127.0.0.1:27017`.

| ID | Composant | Préconditions et données | Étapes de reproduction | Attendu | Observé | Preuve | Gravité | Priorité et justification | Statut |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **B-01** | Validation / Modèle (`validation.js`, `task.js`, `tasks.js`) | Backend installé ; données : `{}`, `{"title":"","priority":"medium"}`, `null` | Appeler `validateTaskPayload()` et `new Task({title:""}).validateSync()` | Rejet des données invalides (`400` en API) | Retourne toujours `true` ; `validateSync()` accepte titre vide et met `priority: 1` | Sortie Node (`{} => true`, `validateSync: OK`) + `validation.js:1-3` | Élevée | Haute : permet d’enregistrer des données invalides | Ouvert |
| **B-02** | Modèle / API (`task.js`, `tasks.js`) | API démarrée ; données : `{"title":"Ma tache","priority":"medium","description":"Test"}` | Envoyer `POST /api/tasks` (ou `PUT /api/tasks/:id`) avec une priorité texte | `201` (ou `200`) et priorité `low`/`medium`/`high` acceptée | `500 {"error":"create failed"}` (`CastError` : `priority` est de type `Number`) | Sortie HTTP `500` + `validateSync()` (`Cast to Number failed`) + `task.js:5` | Bloquante | Haute : bloque toute création/modification conforme | Ouvert |
| **B-03** | Service / Modèle (`taskService.js`, `task.js`) | Base accessible ; tâche existante ; `PUT` avec `{"title":"Modifié","priority":"low"}` sans `description` | Modifier une tâche via `PUT /api/tasks/:id` et comparer `createdAt`, `updatedAt` et `description` | `createdAt` inchangé, `updatedAt` mis à jour, `description` remplacée par `""` | *(Hypothèse code)* `data.createdAt = new Date()` écrase `createdAt` ; `updatedAt` non mis à jour ; `description` non vidée | Code `taskService.js:5` et `task.js:6-10` | Moyenne | Moyenne : fausse les dates serveur et le `PUT` | Ouvert |
| **B-04** | Erreurs API (`server.js`, `tasks.js`) | API démarrée ; données : JSON cassé `{"title":"bad"`, `GET /api/tasks`, `DELETE /api/tasks/507f191e810c197299999999` | Envoyer JSON mal formé, `GET` en erreur DB et `DELETE` en erreur DB | `400` sur JSON mal formé, `500` sur erreur interne, `404` sur ID inconnu | `200 {"error":"Something went wrong"}` sur JSON mal formé et `GET` ; `204` vide sur erreur `DELETE` | Sorties HTTP (`200` et `204`) + `server.js:12-15`, `tasks.js:9-10` | Élevée | Haute : masque les erreurs serveur et invalide le contrat HTTP | Ouvert |
| **B-05** | Frontend création (`App.vue`) | Page ouverte sur `:5173` ; titre vide puis `"Tâche test"` (`medium`) | Cliquer sur `Create`, observer la liste, l’onglet Réseau et recharger | Validation UI, ajout uniquement après `201`, erreur visible et saisie gardée | *(Hypothèse code)* Ajout optimiste avec faux `_id`, erreur ignorée (`catch{}`), formulaire vidé | Code `App.vue:18,67` *(capture navigateur à ajouter)* | Bloquante | Haute : fausse confirmation et perte de saisie | Ouvert |
| **B-06** | Frontend édition (`App.vue`) | Page ouverte avec une tâche (index `0`) ; titre `"Edit"` | Cliquer `Edit`, modifier le titre, cliquer `Save` | Requête `PUT /api/tasks/<_id>` puis mise à jour après `200` | Envoie `PUT /api/tasks/0` → API répond `400 {"error":"invalid task id"}` ; UI modifie quand même localement | API reproduite (`PUT /api/tasks/0 => 400`) + `App.vue:70` | Bloquante | Haute : aucune modification n’est persistée | Ouvert |
| **B-07** | Frontend suppression (`App.vue`) | Page ouverte avec une tâche persistée | Cliquer sur `Delete`, observer Réseau puis recharger | Requête `DELETE /api/tasks/<_id>` et retrait après `204` | *(Hypothèse code)* Envoie `GET` au lieu de `DELETE` et retire la tâche du DOM sans contrôle | Code `App.vue:49,71` *(capture navigateur à ajouter)* | Bloquante | Haute : suppression inopérante en base | Ouvert |
| **B-08** | UI / Charte (`App.vue`, `index.html`) | Page ouverte sur `:5173` | Inspecter les textes, boutons, priorités, police et bloc `#errors` | Français (`+ Ajouter une tâche`, `Faible`/`Moyenne`/`Élevée`), `#007BFF`/`#0056b3`, Arial/Roboto `14px`, erreur `#c1121f`/`#ffeef0` | *(Hypothèse code)* Anglais (`Create task` charge la liste, `Create`, `Edit`, `Delete`, `[medium]`), vert `#2ecc71`, Times New Roman `12px`, `#errors` en `#333` | Code `App.vue:4-88`, `index.html:1` *(capture navigateur à ajouter)* | Moyenne | Moyenne : libellés trompeurs et non-respect de l’Annexe A | Ouvert |

### 3.3 Hypothèses issues de la lecture de code, distinguées des anomalies reproduites

**Anomalies reproduites (confirmées par exécution) :**
- **B-01** *(partie validation/modèle)* : `validateTaskPayload` renvoie toujours `true` et `Task.validateSync()` accepte un titre vide.
- **B-02** : `POST /api/tasks` et `PUT /api/tasks/:id` avec priorité texte (`"medium"`, `"high"`) retournent `HTTP 500` (`CastError` sur `Number`).
- **B-04** *(codes `200` et `204`)* : JSON mal formé et erreur DB sur `GET` renvoient `HTTP 200` ; erreur DB sur `DELETE` renvoie `HTTP 204`.
- **B-06** *(partie API)* : `PUT /api/tasks/0` renvoie bien `HTTP 400 {"error":"invalid task id"}`.

**Hypothèses issues de la lecture de code (à confirmer dynamiquement avec MongoDB authentifié et dans le navigateur) :**

| ID | Description | Type | Gravité | Priorité |
| :--- | :--- | :--- | :--- | :--- |
| **B-01 (DB)** | Une tâche à titre vide serait réellement enregistrée en base si `priority` est numérique | Validation / Persistance | Élevée | Haute |
| **B-03** | `PUT` écrase `createdAt`, ne met pas à jour `updatedAt` et ne vide pas `description` si absente | Horodatages / API | Moyenne | Moyenne |
| **B-04 (404)** | Un ObjectId valide inexistant renverrait `200 null` en `PUT` et `204` en `DELETE` au lieu de `404` | Contrat API | Élevée | Haute |
| **B-05** | Création optimiste côté UI, erreurs avalées et formulaire réinitialisé en cas d’échec | Frontend / CRUD | Bloquante | Haute |
| **B-06 (UI)** | Mise à jour locale de la tâche dans l’interface malgré le `400` renvoyé par l’API | Frontend / CRUD | Bloquante | Haute |
| **B-07** | Bouton `Delete` envoie un `GET` au lieu d’un `DELETE` et retire la tâche visuellement | Frontend / CRUD | Bloquante | Haute |
| **B-08** | Non-conformité visuelle et linguistique (bouton `Create task`, vert `#2ecc71`, Times New Roman `12px`, `[medium]`, `#errors` en `#333`) | UI / Charte | Moyenne | Moyenne |

---

## 4. Concept de test

### 4.1 Objectifs
*Non réalisé à ce stade.*

### 4.2 Périmètre et exclusions
*Non réalisé à ce stade.*

### 4.3 Types et niveaux de tests
*Non réalisé à ce stade.*

### 4.4 Risques, impacts et liens avec les anomalies
*Non réalisé à ce stade.*

### 4.5 Ressources, données et environnement de test
*Non réalisé à ce stade.*

### 4.6 Critères d’entrée et de sortie mesurables
*Non réalisé à ce stade.*

---

## 5. Stratégie et plan de test

### 5.1 Approche basée sur les risques et priorisation justifiée
*Non réalisé à ce stade.*

### 5.2 Outils et justification
*Non réalisé à ce stade.*

### 5.3 Ordre d’exécution et justification
*Non réalisé à ce stade.*

### 5.4 Scénarios couvrant CRUD, erreurs et limites pertinentes
*Non réalisé à ce stade.*

### 5.5 Cas de test détaillés et conditions de réussite
*Non réalisé à ce stade.*

---

## 6. Implémentation et exécution des tests

### 6.1 Architecture et fichiers des tests
*Non réalisé à ce stade.*

### 6.2 Commandes, configuration et préparation des données
*Non réalisé à ce stade.*

### 6.3 Tests unitaires
*Non réalisé à ce stade.*

### 6.4 Tests d’intégration API
*Non réalisé à ce stade.*

### 6.5 Tests E2E
*Non réalisé à ce stade.*

### 6.6 Performance
*Non réalisé à ce stade.*

### 6.7 Sécurité
*Non réalisé à ce stade.*

### 6.8 Preuves
*Non réalisé à ce stade.*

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

## 10. Annexes et fichiers remis
*Non réalisé à ce stade.*
