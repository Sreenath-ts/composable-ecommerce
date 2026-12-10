import express, { type Express } from 'express';
import { ok } from './http/envelope.js';

// Only a health route: browsers never reach realtime over HTTP, only through the Socket.IO upgrade.
export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');

  app.get('/health', (_req, res) => {
    res.json(ok({ status: 'ok' }));
  });

  app.use((_req, res) => {
    res.status(404).json({ success: false, data: null, error: 'Route not found' });
  });

  return app;
}
