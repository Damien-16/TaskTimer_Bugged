import express from 'express';
import morgan from 'morgan';
import cors from 'cors';
import dotenv from 'dotenv';
import tasksRouter from './routes/tasks.js';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));
app.use('/api/tasks', tasksRouter);

app.use((err, req, res, next) => {
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    return res.status(400).json({ error: 'JSON mal formé' });
  }
  console.error('[ERROR]', err?.message);
  return res.status(500).json({ error: 'Erreur interne du serveur' });
});

export default app;
