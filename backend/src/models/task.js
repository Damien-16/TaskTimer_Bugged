import mongoose from 'mongoose';

const TaskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    priority: { type: String, enum: ['low', 'medium', 'high'], required: true },
  },
  {
    collection: 'tasks',
    timestamps: true,
  }
);

export default mongoose.model('Task', TaskSchema);
