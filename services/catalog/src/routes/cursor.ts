const OBJECT_ID_PATTERN = /^[a-f0-9]{24}$/;

// The cursor is opaque to clients, so the id encoding can change without an API break.
export function encodeCursor(id: string): string {
  return Buffer.from(id, 'utf8').toString('base64url');
}

// Returns null for anything that is not a cursor we issued, so callers can answer 400.
export function decodeCursor(cursor: string): string | null {
  const id = Buffer.from(cursor, 'base64url').toString('utf8');
  return OBJECT_ID_PATTERN.test(id) ? id : null;
}
