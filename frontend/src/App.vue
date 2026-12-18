<template>
  <main class="container">
    <header class="header"><h1>TaskTimer</h1></header>
    <div class="toolbar">
      <button class="btn-primary" @click="loadTasks">Afficher les tâches</button>
    </div>

    <section class="card">
      <h2>Nouvelle tâche</h2>
      <div class="form-row">
        <input v-model="form.title" placeholder="Titre…" />
        <select v-model="form.priority">
          <option value="low">Faible</option>
          <option value="medium">Moyenne</option>
          <option value="high">Élevée</option>
        </select>
      </div>
      <div class="form-row">
        <textarea v-model="form.description" placeholder="Description…" rows="2" style="width:100%"></textarea>
      </div>
      <button class="btn-primary" @click="createTask">+ Ajouter une tâche</button>
      <div v-if="error" id="errors" class="error-box" role="alert">Erreur : {{ error }}</div>
    </section>

    <section class="list">
      <h2>Tâches</h2>
      <ul v-if="tasks.length">
        <li v-for="t in tasks" :key="t._id" class="item">
          <template v-if="editId === t._id">
            <div class="edit-block">
              <div class="form-row">
                <input v-model="edit.title" placeholder="Titre…" />
                <select v-model="edit.priority">
                  <option value="low">Faible</option>
                  <option value="medium">Moyenne</option>
                  <option value="high">Élevée</option>
                </select>
              </div>
              <div class="form-row">
                <textarea v-model="edit.description" rows="2" style="width:100%"></textarea>
              </div>
              <div class="actions">
                <button class="btn-primary" @click="saveEdit">Enregistrer</button>
                <button class="btn-secondary" @click="cancelEdit">Annuler</button>
              </div>
            </div>
          </template>
          <template v-else>
            <div>
              <span class="title">{{ t.title }} <small>[{{ formatPriority(t.priority) }}]</small></span>
              <p v-if="t.description" class="desc">{{ t.description }}</p>
            </div>
            <div class="actions">
              <button class="btn-primary" @click="startEdit(t)">Modifier</button>
              <button class="btn-danger" @click="deleteTask(t._id)">Supprimer</button>
            </div>
          </template>
        </li>
      </ul>
      <p v-else class="empty">Aucune tâche pour le moment.</p>
    </section>
  </main>
</template>

<script setup>
import { ref, onMounted } from 'vue';

const API = '/api/tasks';
const PRIORITY_LABELS = {
  low: 'Faible',
  medium: 'Moyenne',
  high: 'Élevée',
};

const tasks = ref([]);
const error = ref('');
const form = ref({ title: '', priority: 'medium', description: '' });
const editId = ref(null);
const edit = ref({ title: '', priority: 'medium', description: '' });

function formatPriority(p) {
  return PRIORITY_LABELS[p] || p;
}

async function parseError(res, fallback) {
  try {
    const data = await res.json();
    return data?.error || fallback;
  } catch {
    return fallback;
  }
}

async function loadTasks() {
  error.value = '';
  try {
    const res = await fetch(API);
    if (!res.ok) {
      error.value = await parseError(res, 'Impossible de charger les tâches.');
      return;
    }
    const data = await res.json();
    if (!Array.isArray(data)) {
      error.value = data?.error || 'Réponse invalide du serveur.';
      return;
    }
    tasks.value = data;
  } catch {
    error.value = 'Impossible de joindre le serveur.';
  }
}

async function createTask() {
  error.value = '';
  if (!form.value.title || form.value.title.trim().length === 0) {
    error.value = 'Le titre est obligatoire.';
    return;
  }
  try {
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: form.value.title.trim(),
        priority: form.value.priority,
        description: form.value.description || '',
      }),
    });
    if (!res.ok) {
      error.value = await parseError(res, 'Impossible de créer la tâche.');
      return;
    }
    const created = await res.json();
    tasks.value = [created, ...tasks.value];
    form.value = { title: '', priority: 'medium', description: '' };
  } catch {
    error.value = 'Erreur réseau lors de la création.';
  }
}

function startEdit(t) {
  error.value = '';
  editId.value = t._id;
  edit.value = {
    title: t.title,
    priority: t.priority,
    description: t.description || '',
  };
}

function cancelEdit() {
  editId.value = null;
  edit.value = { title: '', priority: 'medium', description: '' };
}

async function saveEdit() {
  error.value = '';
  if (!edit.value.title || edit.value.title.trim().length === 0) {
    error.value = 'Le titre est obligatoire.';
    return;
  }
  try {
    const res = await fetch(`${API}/${editId.value}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: edit.value.title.trim(),
        priority: edit.value.priority,
        description: edit.value.description || '',
      }),
    });
    if (!res.ok) {
      error.value = await parseError(res, 'Impossible de modifier la tâche.');
      return;
    }
    const updated = await res.json();
    tasks.value = tasks.value.map((t) => (t._id === updated._id ? updated : t));
    cancelEdit();
  } catch {
    error.value = 'Erreur réseau lors de la modification.';
  }
}

async function deleteTask(id) {
  error.value = '';
  try {
    const res = await fetch(`${API}/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      error.value = await parseError(res, 'Impossible de supprimer la tâche.');
      return;
    }
    tasks.value = tasks.value.filter((t) => t._id !== id);
  } catch {
    error.value = 'Erreur réseau lors de la suppression.';
  }
}

onMounted(loadTasks);
</script>

<style>
:root {
  --blue: #007BFF;
  --blue-hover: #0056b3;
  --danger: #dc3545;
  --muted: #6c757d;
  --bg: #f8fafc;
  --border: #dee2e6;
}
* {
  box-sizing: border-box;
}
body {
  margin: 0;
  background: var(--bg);
  font-family: Arial, Roboto, sans-serif;
  font-size: 14px;
  color: #000;
}
.container {
  max-width: 900px;
  margin: 0 auto;
  padding: 24px;
  font-family: Arial, Roboto, sans-serif;
  font-size: 14px;
  color: #000;
}
.header {
  background: var(--blue);
  color: #fff;
  padding: 16px;
  border-radius: 12px;
  margin-bottom: 16px;
}
.card {
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 16px;
  margin: 16px 0;
}
.toolbar {
  margin: 8px 0 16px;
}
.form-row {
  display: flex;
  gap: 12px;
  align-items: center;
  margin-bottom: 8px;
  width: 100%;
}
.form-row input,
.form-row select,
.form-row textarea {
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  width: 100%;
  font-family: inherit;
  font-size: 14px;
}
.btn-primary {
  background: var(--blue);
  color: #fff;
  border: 0;
  border-radius: 8px;
  padding: 10px 14px;
  cursor: pointer;
  font-size: 14px;
}
.btn-primary:hover {
  background: var(--blue-hover);
}
.btn-secondary {
  background: #e9ecef;
  color: #212529;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 8px 12px;
  cursor: pointer;
  font-size: 14px;
}
.btn-danger {
  background: transparent;
  color: var(--danger);
  border: 1px solid var(--danger);
  border-radius: 8px;
  padding: 8px 12px;
  cursor: pointer;
  font-size: 14px;
}
.error-box {
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 8px;
  color: #c1121f;
  background: #ffeef0;
  border: 1px solid #f5c2c7;
}
.list ul {
  list-style: none;
  padding: 0;
  margin: 0;
}
.list .item {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  background: #fff;
  color: #000;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 10px 12px;
  margin-bottom: 10px;
}
.edit-block {
  width: 100%;
}
.title {
  font-weight: 600;
  color: #000;
}
.actions {
  display: flex;
  gap: 8px;
}
.empty {
  color: var(--muted);
  font-style: italic;
}
.desc {
  margin: 6px 0 0;
  color: #212529;
  font-size: 0.95em;
}
</style>
