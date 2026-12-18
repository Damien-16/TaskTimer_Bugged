import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envTestPath = path.resolve(__dirname, '../../.env.test');

export function loadTestEnv() {
  dotenv.config({ path: envTestPath, override: true });
}

export function assertTestDbName(dbName) {
  if (!dbName || !dbName.endsWith('_test')) {
    throw new Error(
      `[GARDE-FOU] Opération refusée : la base "${dbName}" ne se termine pas par "_test".`
    );
  }
}

export async function connectTestDb() {
  loadTestEnv();
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI manquant dans backend/.env.test');
  }
  const dbInUri = uri.split('/').pop()?.split('?')[0];
  assertTestDbName(dbInUri);

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 20000,
    });
  }
  assertTestDbName(mongoose.connection.name);
  return mongoose.connection;
}

export async function resetTestDb() {
  assertTestDbName(mongoose.connection.name);
  await mongoose.connection.db.collection('tasks').deleteMany({});
}

export async function seedTasks(tasks) {
  assertTestDbName(mongoose.connection.name);
  if (!tasks.length) return [];
  const res = await mongoose.connection.db.collection('tasks').insertMany(tasks);
  return Object.values(res.insertedIds);
}

export async function countTestTasks() {
  assertTestDbName(mongoose.connection.name);
  return mongoose.connection.db.collection('tasks').countDocuments();
}

export async function disconnectTestDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export const NOMINAL_TASKS = [
  {
    title: 'Préparer le plan de test',
    priority: 'high',
    description: 'Rédiger les scénarios critiques',
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    updatedAt: new Date('2026-12-01T10:00:00.000Z'),
  },
  {
    title: "Vérifier l'API REST",
    priority: 'medium',
    description: '',
    createdAt: new Date('2026-12-01T10:05:00.000Z'),
    updatedAt: new Date('2026-12-01T10:05:00.000Z'),
  },
  {
    title: 'Relire la charte UI',
    priority: 'low',
    description: '',
    createdAt: new Date('2026-12-01T10:10:00.000Z'),
    updatedAt: new Date('2026-12-01T10:10:00.000Z'),
  },
];

export function generatePerfTasks(count = 100) {
  const priorities = ['low', 'medium', 'high'];
  const now = new Date();
  return Array.from({ length: count }, (_, idx) => ({
    title: `Tâche perf #${String(idx + 1).padStart(3, '0')}`,
    priority: priorities[idx % priorities.length],
    description: `Jeu de test performance ${idx + 1}`,
    createdAt: now,
    updatedAt: now,
  }));
}
