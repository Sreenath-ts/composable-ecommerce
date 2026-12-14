import express, { type ErrorRequestHandler, type Express, type Router } from 'express';
import { fail } from './http/envelope.js';

export interface AppOptions {
  routers: readonly Router[];
  maxBodyBytes: number;
}

export function createApp({ routers, maxBodyBytes }: AppOptions): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: maxBodyBytes }));

  for (const router of routers) {
    app.use('/api/analytics', router);
  }

  app.use((_req, res) => {
    res.status(404).json(fail('Route not found'));
  });

  app.use(errorHandler);
  return app;
}

// Express treats a handler as an error handler only when it declares four parameters,
// so the unused next argument has to stay.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  const status = bodyParserStatus(error);
  if (status !== null) {
    res.status(status).json(fail(status === 413 ? 'Batch too large' : 'Malformed request'));
    return;
  }
  console.error('Unhandled analytics error', error);
  res.status(500).json(fail('Internal server error'));
};

// Body parsers attach a 4xx status to the error they throw; that is the client's fault.
function bodyParserStatus(error: unknown): number | null {
  if (typeof error !== 'object' || error === null || !('status' in error)) {
    return null;
  }
  const { status } = error;
  return typeof status === 'number' && status >= 400 && status < 500 ? status : null;
}
