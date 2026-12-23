import { Router } from 'express';
import type { ApiEnvelope } from '@composable/shared-types';

export type HealthCheck = () => boolean | Promise<boolean>;

// Checks are registered once at startup by server.ts, so createApp() can mount the routes without
// knowing which dependencies the process owns.
const checks = new Map<string, HealthCheck>();
let timeoutMs = 1000;

export function registerHealthCheck(name: string, check: HealthCheck): void {
  checks.set(name, check);
}

export function configureHealth(options: { timeoutMs: number }): void {
  timeoutMs = options.timeoutMs;
}

export function clearHealthChecks(): void {
  checks.clear();
}

// A check that hangs must not hang the probe, so every check is raced against the timeout.
async function runCheck(check: HealthCheck): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const timedOut = new Promise<false>((resolve) => {
    timer = setTimeout(resolve, timeoutMs, false);
  });
  try {
    return await Promise.race([Promise.resolve().then(check).catch(() => false), timedOut]);
  } finally {
    clearTimeout(timer);
  }
}

async function failingChecks(): Promise<string[]> {
  const entries = [...checks.entries()];
  const results = await Promise.all(entries.map(([, check]) => runCheck(check)));
  return entries.flatMap(([name], index) => (results[index] ? [] : [name]));
}

// Liveness says the process is up. Readiness says it can do its work, so deploys wait on it.
export function healthRouter(): Router {
  const router = Router();

  router.get('/health/live', (_req, res) => {
    const body: ApiEnvelope<{ status: string }> = {
      success: true,
      data: { status: 'alive' },
      error: null,
    };
    res.json(body);
  });

  router.get('/health/ready', async (_req, res) => {
    const failing = await failingChecks();
    if (failing.length === 0) {
      const body: ApiEnvelope<{ status: string; checks: string[] }> = {
        success: true,
        data: { status: 'ready', checks: [...checks.keys()] },
        error: null,
      };
      res.json(body);
      return;
    }
    const body: ApiEnvelope<{ failing: string[] }> = {
      success: false,
      data: null,
      error: 'Dependency unavailable',
    };
    res.status(503).json({ ...body, failing });
  });

  return router;
}
