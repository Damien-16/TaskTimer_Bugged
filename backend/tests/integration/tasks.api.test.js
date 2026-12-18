import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../../src/server.js';
import * as taskService from '../../src/services/taskService.js';
import {
  connectTestDb,
  resetTestDb,
  seedTasks,
  countTestTasks,
  disconnectTestDb,
} from '../setup/testDb.js';

describe('Tests d’intégration API — /api/tasks (TC-03 à TC-09)', () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  beforeEach(async () => {
    await resetTestDb();
  });

  afterAll(async () => {
    await resetTestDb();
    await disconnectTestDb();
  });

  it('TC-03 — POST valide crée la tâche (201) et GET la retourne (200)', async () => {
    const resPost = await request(app)
      .post('/api/tasks')
      .send({ title: 'Tâche A', priority: 'medium', description: 'Test' });

    expect(resPost.status).toBe(201);
    expect(resPost.body).toMatchObject({
      title: 'Tâche A',
      priority: 'medium',
      description: 'Test',
    });
    expect(resPost.body._id).toBeDefined();

    const resGet = await request(app).get('/api/tasks');
    expect(resGet.status).toBe(200);
    expect(resGet.body).toHaveLength(1);
    expect(await countTestTasks()).toBe(1);
  });

  it('TC-04 — POST avec titre vide retourne 400 et ne modifie pas la base', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .send({ title: '', priority: 'medium' });

    expect(res.status).toBe(400);
    expect(typeof res.body.error).toBe('string');
    expect(await countTestTasks()).toBe(0);
  });

  it('TC-05 — PUT garde createdAt, met à jour updatedAt et vide description si absente', async () => {
    const oldDate = new Date('2026-12-01T10:00:00.000Z');
    const [id] = await seedTasks([
      {
        title: 'Tâche init',
        priority: 'low',
        description: 'Init',
        createdAt: oldDate,
        updatedAt: oldDate,
      },
    ]);

    const res = await request(app)
      .put(`/api/tasks/${id}`)
      .send({ title: 'Tâche A2', priority: 'high' });

    expect(res.status).toBe(200);
    expect(res.body.title).toBe('Tâche A2');
    expect(res.body.priority).toBe('high');
    expect(res.body.description).toBe('');
    expect(new Date(res.body.createdAt).toISOString()).toBe(oldDate.toISOString());
    expect(new Date(res.body.updatedAt).getTime()).toBeGreaterThan(oldDate.getTime());
  });

  it('TC-06 — DELETE supprime une tâche (204) et ID inconnu retourne 404 sur PUT/DELETE', async () => {
    const [id] = await seedTasks([
      {
        title: 'À supprimer',
        priority: 'medium',
        description: '',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    const resDel = await request(app).delete(`/api/tasks/${id}`);
    expect(resDel.status).toBe(204);
    expect(resDel.text).toBe('');
    expect(await countTestTasks()).toBe(0);

    const unknownId = new mongoose.Types.ObjectId().toString();
    const resPut404 = await request(app)
      .put(`/api/tasks/${unknownId}`)
      .send({ title: 'Inconnue', priority: 'low' });
    expect(resPut404.status).toBe(404);
    expect(typeof resPut404.body.error).toBe('string');

    const resDel404 = await request(app).delete(`/api/tasks/${unknownId}`);
    expect(resDel404.status).toBe(404);
    expect(typeof resDel404.body.error).toBe('string');
  });

  it('TC-07 — JSON mal formé retourne 400 sans modifier la base', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .set('Content-Type', 'application/json')
      .send('{"title":"bad"');

    expect(res.status).toBe(400);
    expect(typeof res.body.error).toBe('string');
    expect(await countTestTasks()).toBe(0);
  });

  it('TC-08 — Erreur interne simulée retourne 500 sur GET et DELETE', async () => {
    vi.spyOn(taskService, 'listTasks').mockRejectedValueOnce(new Error('DB down'));
    const resGet = await request(app).get('/api/tasks');
    expect(resGet.status).toBe(500);
    expect(typeof resGet.body.error).toBe('string');

    const someId = new mongoose.Types.ObjectId().toString();
    vi.spyOn(taskService, 'deleteTask').mockRejectedValueOnce(new Error('DB down'));
    const resDel = await request(app).delete(`/api/tasks/${someId}`);
    expect(resDel.status).toBe(500);
    expect(typeof resDel.body.error).toBe('string');
  });

  it('TC-09 — IDs mal formés retournent 400 sur PUT et DELETE', async () => {
    const resPut = await request(app)
      .put('/api/tasks/0')
      .send({ title: 'Edit', priority: 'medium' });
    expect(resPut.status).toBe(400);
    expect(typeof resPut.body.error).toBe('string');

    const resDel = await request(app).delete('/api/tasks/abc');
    expect(resDel.status).toBe(400);
    expect(typeof resDel.body.error).toBe('string');
  });
});
