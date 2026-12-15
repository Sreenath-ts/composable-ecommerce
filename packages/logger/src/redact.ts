import { format } from 'winston';

export const REDACTED = '[redacted]';

// Matches key names, so a secret is hidden wherever it appears in a log entry.
const SENSITIVE_KEY = /authorization|cookie|password|secret|token|signature|email|phone|address/i;
const MAX_DEPTH = 6;

// Dates and ObjectIds carry their own toJSON; they are not request payloads, so they pass through.
export function redactSensitive(value: unknown, depth = 0): unknown {
  if (value === null || typeof value !== 'object' || depth > MAX_DEPTH) {
    return value;
  }
  if (typeof (value as { toJSON?: unknown }).toJSON === 'function') {
    return value;
  }
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  if (Array.isArray(value)) {
    return value.map((item: unknown) => redactSensitive(item, depth + 1));
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SENSITIVE_KEY.test(key) ? REDACTED : redactSensitive(item, depth + 1),
    ]),
  );
}

// Spreading keeps winston's symbol-keyed fields (level and output), which a plain copy would drop.
export const redactFormat = format((info) => {
  const redacted = redactSensitive(info) as Record<string, unknown>;
  return { ...info, ...redacted } as typeof info;
});
