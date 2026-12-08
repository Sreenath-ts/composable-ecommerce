import type { AuthEnv } from '@composable/config';
import cookieParser from 'cookie-parser';
import express, { type ErrorRequestHandler, type Express } from 'express';
import { fail } from './http/envelope.js';
import { createAuthRouter } from './routes/auth.router.js';

export function createApp(config: AuthEnv): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());
  app.use(cookieParser());

  app.use('/api/auth', createAuthRouter(config));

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
  const clientStatus = clientErrorStatus(error);
  if (clientStatus !== null) {
    res.status(clientStatus).json(fail('Malformed request'));
    return;
  }
  console.error('Unhandled auth error', error);
  res.status(500).json(fail('Internal server error'));
};

// Body parsers attach a 4xx status to the error they throw; that is the client's fault, not ours.
function clientErrorStatus(error: unknown): number | null {
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const { status } = error;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return status;
    }
  }
  return null;
}
