import express, { type ErrorRequestHandler, type Express } from 'express';
import { fail } from './http/envelope.js';
import type { ProductRepository } from './repository/product.repository.js';
import { createProductsRouter } from './routes/products.router.js';
import { createVariantsRouter } from './routes/variants.router.js';

export function createApp(repository: ProductRepository): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.use('/api/catalog', createProductsRouter(repository));
  app.use('/api/catalog', createVariantsRouter(repository));

  app.use((_req, res) => {
    res.status(404).json(fail('Route not found'));
  });

  app.use(errorHandler);
  return app;
}

// Logs the real error server-side; the client gets a generic message so internals stay hidden.
// Express treats a handler as an error handler only when it declares four parameters,
// so the unused next argument has to stay.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  const clientStatus = clientErrorStatus(error);
  if (clientStatus !== null) {
    res.status(clientStatus).json(fail('Malformed request'));
    return;
  }
  console.error('Unhandled catalog error', error);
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
