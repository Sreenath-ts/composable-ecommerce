import { getLogger } from '@composable/logger';
import { Router } from 'express';
import { fail, ok } from '../http/envelope.js';
import type { EventWriter } from '../ingest/stream-writer.js';
import { createBatchSchema } from './analytics.schemas.js';

// Anonymous by design: the browser sends no identity, so the route needs no auth.
export function createAnalyticsRouter(writer: EventWriter, maxBatchEvents: number): Router {
  const router = Router();
  const batchSchema = createBatchSchema(maxBatchEvents);

  router.post('/events', async (req, res) => {
    const parsed = batchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(fail('Invalid analytics batch'));
      return;
    }

    try {
      const accepted = await writer.write(parsed.data.events);
      // 202: queued in the stream, not yet in MongoDB. The worker writes them later.
      res.status(202).json(ok({ accepted }));
    } catch (error: unknown) {
      getLogger().error('analytics stream write failed', { error });
      // 5xx tells the browser to keep the batch and retry; a 400 would make it drop the batch.
      res.status(503).json(fail('Analytics unavailable'));
    }
  });

  return router;
}
