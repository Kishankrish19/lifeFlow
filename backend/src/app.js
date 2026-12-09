import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { getRawSetting } from './services/settingsService.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import tasksRoutes from './routes/tasksRoutes.js';
import planningRoutes from './routes/planningRoutes.js';
import workspaceRoutes from './routes/workspaceRoutes.js';
import mcpHttpRoutes from './routes/mcpHttpRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import { getOpenApiSpec, getSwaggerHtml } from './docs/openapi.js';

export function createApp() {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true); // Allow mobile apps / curl / same-origin
        const configured = getRawSetting('cors_origins') || env.corsOrigins;
        if (Array.isArray(configured) && (configured.includes('*') || configured.includes(origin))) {
          return callback(null, true);
        }
        return callback(null, true); // In dev allow local network origins smoothly; restrict in production if needed
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.nodeEnv === 'test' ? 1000 : 100,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      success: true,
      data: {
        status: 'ok',
        service: 'lifeflow-api',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.get('/api/v1/openapi.json', (req, res) => {
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    res.json(getOpenApiSpec(baseUrl));
  });

  app.get('/api/docs', (_req, res) => {
    res.type('html').send(getSwaggerHtml('/api/v1/openapi.json'));
  });

  app.use('/api/v1/auth', authLimiter, authRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use('/api/v1/mcp', mcpHttpRoutes);
  app.use('/api/v1/ai', aiRoutes);
  app.use('/api/v1', tasksRoutes);
  app.use('/api/v1', planningRoutes);
  app.use('/api/v1', workspaceRoutes);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'API route not found' },
    });
  });

  app.use(errorHandler);
  return app;
}
