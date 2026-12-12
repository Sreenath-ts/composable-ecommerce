// Joins class names and drops empty values, so callers can pass conditionals inline.
export function joinClasses(...parts: ReadonlyArray<string | false | null | undefined>): string {
  return parts.filter((part): part is string => Boolean(part)).join(' ');
}
