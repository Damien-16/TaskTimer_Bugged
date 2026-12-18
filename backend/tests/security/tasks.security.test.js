import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../../src/server.js';
import {
  connectTestDb,
  resetTestDb,
  seedTasks,
  countTestTasks,
  disconnectTestDb,
} from '../setup/testDb.js';

describe('Tests de sécurité API — /api/tasks (TC-13 / SEC1–SEC2)', () => {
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

  it('rejette un opérateur NoSQL dans title sur POST (400) sans modifier la base', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .send({ title: { $ne: '' }, priority: 'high' });

    expect(res.status).toBe(400);
    expect(typeof res.body.error).toBe('string');
    expect(await countTestTasks()).toBe(0);
  });

  it('rejette un opérateur NoSQL sur PUT (400) sans modifier la tâche existante', async () => {
    const [id] = await seedTasks([
      {
        title: 'Tâche protégée',
        priority: 'medium',
        description: 'Originale',
        createdAt: new Date('2026-12-01T10:00:00.000Z'),
        updatedAt: new Date('2026-12-01T10:00:00.000Z'),
      },
    ]);

    const res = await request(app)
      .put(`/api/tasks/${id}`)
      .send({ title: { $gt: '' }, priority: 'high' });

    expect(res.status).toBe(400);
    expect(typeof res.body.error).toBe('string');

    const doc = await mongoose.connection.db.collection('tasks').findOne({ _id: id });
    expect(doc.title).toBe('Tâche protégée');
  });

  it('empêche la falsification de createdAt et updatedAt sur POST et PUT', async () => {
    const fakeDate = '2000-01-01T00:00:00.000Z';

    const resPost = await request(app)
      .post('/api/tasks')
      .send({
        title: 'Tâche dates',
        priority: 'low',
        createdAt: fakeDate,
        updatedAt: fakeDate,
      });

    expect(resPost.status).toBe(201);
    expect(new Date(resPost.body.createdAt).toISOString()).not.toBe(fakeDate);
    expect(new Date(resPost.body.updatedAt).toISOString()).not.toBe(fakeDate);

    const resPut = await request(app)
      .put(`/api/tasks/${resPost.body._id}`)
      .send({
        title: 'Tâche dates modifiée',
        priority: 'medium',
        createdAt: fakeDate,
        updatedAt: fakeDate,
      });

    expect(resPut.status).toBe(200);
    expect(new Date(resPut.body.createdAt).toISOString()).toBe(
      new Date(resPost.body.createdAt).toISOString()
    );
    expect(new Date(resPut.body.updatedAt).toISOString()).not.toBe(fakeDate);
  });

  it('rejette un JSON mal formé avec 400 sans modification de la base', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .set('Content-Type', 'application/json')
      .send('{"title":"x",');

    expect(res.status).toBe(400);
    expect(typeof res.body.error).toBe('string');
    expect(await countTestTasks()).toBe(0);
  });
});
