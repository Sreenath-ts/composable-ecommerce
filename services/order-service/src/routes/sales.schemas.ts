import { z } from 'zod';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_WINDOW_DAYS = 7;
const MAX_WINDOW_DAYS = 90;

// The window is bounded so one request cannot scan the whole order history.
export const salesRangeSchema = z
  .object({
    from: z.iso.datetime().optional(),
    to: z.iso.datetime().optional(),
  })
  .transform((input, context) => {
    const to = input.to === undefined ? new Date() : new Date(input.to);
    const from =
      input.from === undefined
        ? new Date(to.getTime() - DEFAULT_WINDOW_DAYS * DAY_MS)
        : new Date(input.from);
    if (from >= to) {
      context.addIssue({ code: 'custom', message: 'from must be before to' });
      return z.NEVER;
    }
    if (to.getTime() - from.getTime() > MAX_WINDOW_DAYS * DAY_MS) {
      context.addIssue({ code: 'custom', message: `range cannot exceed ${MAX_WINDOW_DAYS} days` });
      return z.NEVER;
    }
    return { from, to };
  });
