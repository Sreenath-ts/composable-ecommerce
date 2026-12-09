import type { z } from 'zod';

// Payloads cross Redis as JSON text. Parsing with a schema turns a malformed message into a
// handled error instead of a crash inside a consumer loop.
export function encodePayload(value: unknown): string {
  return JSON.stringify(value);
}

export function decodePayload<T>(raw: string, schema: z.ZodType<T>): T {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error('Payload is not valid JSON', { cause: error });
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    throw new Error(`Payload failed validation: ${result.error.message}`);
  }
  return result.data;
}

export function describeError(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error';
}
