import express from 'express';
import mongoose from 'mongoose';
import * as service from '../services/taskService.js';
import { validateTaskPayload } from '../utils/validation.js';

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const tasks = await service.listTasks();
    return res.status(200).json(tasks);
  } catch (e) {
    return next(e);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Identifiant de tâche invalide' });
    }
    const task = await service.getTaskById(req.params.id);
    if (!task) {
      return res.status(404).json({ error: 'Tâche introuvable' });
    }
    return res.status(200).json(task);
  } catch (e) {
    return next(e);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const check = validateTaskPayload(req.body);
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }
    const created = await service.createTask(check.data);
    return res.status(201).json(created);
  } catch (e) {
    return next(e);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Identifiant de tâche invalide' });
    }
    const check = validateTaskPayload(req.body);
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }
    const updated = await service.updateTask(req.params.id, check.data);
    if (!updated) {
      return res.status(404).json({ error: 'Tâche introuvable' });
    }
    return res.status(200).json(updated);
  } catch (e) {
    return next(e);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Identifiant de tâche invalide' });
    }
    const deleted = await service.deleteTask(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Tâche introuvable' });
    }
    return res.status(204).send();
  } catch (e) {
    return next(e);
  }
});

export default router;
