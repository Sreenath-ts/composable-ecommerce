import type { ErrorRequestHandler } from 'express';
import type { Logger } from '@composable/logger';
import type { ApiEnvelope } from '@composable/shared-types';
import { AppError } from './app-error.js';
import { REQUEST_ID_HEADER } from './request-id.js';

const PAYLOAD_TOO_LARGE = 413;
const INTERNAL_MESSAGE = 'Internal server error';

interface ClientFacingError {
  status: number;
  message: string;
}

// One handler for every service: typed errors and body-parser 4xx map to clean responses,
// anything else is logged in full server-side and returned as a generic 500.
export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  // Express only treats a four-argument function as an error handler, so _next has to stay.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return (error: unknown, req, res, _next) => {
    const known = toClientFacingError(error);
    const requestContext = {
      method: req.method,
      path: req.path,
      requestId: req.get(REQUEST_ID_HEADER),
    };

    if (known === null) {
      logger.error('unhandled request error', { ...requestContext, error });
      res.status(500).json(envelope(INTERNAL_MESSAGE));
      return;
    }

    if (known.status >= 500) {
      logger.error('request failed upstream', { ...requestContext, error });
    }
    res.status(known.status).json(envelope(known.message));
  };
}

function toClientFacingError(error: unknown): ClientFacingError | null {
  if (error instanceof AppError) {
    return { status: error.status, message: error.message };
  }
  if (isBodyParserError(error)) {
    return error.status === PAYLOAD_TOO_LARGE
      ? { status: PAYLOAD_TOO_LARGE, message: 'Request body too large' }
      : { status: 400, message: 'Malformed request' };
  }
  return null;
}

// Body parsers attach a 4xx status to the error they throw; that is the client's fault.
function isBodyParserError(error: unknown): error is { status: number } {
  if (typeof error !== 'object' || error === null || !('status' in error)) {
    return false;
  }
  const { status } = error;
  return typeof status === 'number' && status >= 400 && status < 500;
}

function envelope(message: string): ApiEnvelope<null> {
  return { success: false, data: null, error: message };
}
