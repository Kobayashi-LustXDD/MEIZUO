import 'express-async-errors';
import express from 'express';
import cors from 'cors';
import http from 'http';
import { config } from './config';
import { errorHandler } from './middleware/errorHandler';
import authRoutes from './routes/auth';
import projectRoutes from './routes/projects';
import chapterRoutes from './routes/chapters';
import userRoutes from './routes/user';
import uploadRoutes from './routes/upload';
import knowledgeRoutes from './routes/knowledge';
import characterRoutes from './routes/characters';
import foreshadowingRoutes from './routes/foreshadowings';
import inspirationRoutes from './routes/inspirations';
import expandRoutes from './routes/expand';
import reviewRoutes from './routes/review';
import knowledgeBaseRoutes from './routes/knowledgeBase';
import { setupSocket } from './socket';
import outlineRoutes from './routes/outlines';

const app = express();

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Health check
app.get('/api/v1/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/projects', projectRoutes);
app.use('/api/v1', chapterRoutes);
app.use('/api/v1', uploadRoutes);
app.use('/api/v1', knowledgeRoutes);
app.use('/api/v1', characterRoutes);
app.use('/api/v1', foreshadowingRoutes);
app.use('/api/v1', inspirationRoutes);
app.use('/api/v1', expandRoutes);
app.use('/api/v1', reviewRoutes);
app.use('/api/v1/knowledge', knowledgeBaseRoutes);
app.use('/api/v1', outlineRoutes);
app.use('/api/v1/user', userRoutes);

// Error handler (must be last)
app.use(errorHandler);

const httpServer = http.createServer(app);
setupSocket(httpServer);

httpServer.listen(config.port, '0.0.0.0', () => {
  console.log(`Server running on http://0.0.0.0:${config.port}`);
});

export default app;
