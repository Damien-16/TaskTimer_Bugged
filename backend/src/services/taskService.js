import Task from '../models/task.js';

export async function listTasks() {
  return Task.find({}).sort({ createdAt: -1 }).lean();
}

export async function getTaskById(id) {
  return Task.findById(id).lean();
}

export async function createTask({ title, priority, description = '' }) {
  const doc = new Task({ title, priority, description });
  const saved = await doc.save();
  return saved.toObject();
}

export async function updateTask(id, { title, priority, description = '' }) {
  return Task.findByIdAndUpdate(
    id,
    {
      $set: {
        title,
        priority,
        description,
        updatedAt: new Date(),
      },
    },
    { new: true, runValidators: true }
  ).lean();
}

export async function deleteTask(id) {
  return Task.findByIdAndDelete(id).lean();
}
