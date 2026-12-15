import type { RequestHandler } from 'express';
import type { Logger } from '@composable/logger';
import { REQUEST_ID_HEADER } from './request-id.js';

const NANOSECONDS_PER_MILLISECOND = 1_000_000n;

// Logs path without the query string: query values can carry search text or tokens.
export function accessLog(logger: Logger): RequestHandler {
  return (req, res, next) => {
    const startedAt = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(
        (process.hrtime.bigint() - startedAt) / NANOSECONDS_PER_MILLISECOND,
      );
      logger.info('request completed', {
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs,
        requestId: req.get(REQUEST_ID_HEADER),
      });
    });
    next();
  };
}
