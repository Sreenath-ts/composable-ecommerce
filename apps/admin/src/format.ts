// Null means there was nothing to measure, which reads as a dash rather than a misleading zero.
export function percent(value: number | null): string {
  return value === null ? '–' : `${Math.round(value * 1000) / 10}%`;
}

export function milliseconds(value: number | null): string {
  return value === null ? '–' : `${Math.round(value)} ms`;
}

export function kilobytes(value: number): string {
  return `${value.toFixed(2)} KB`;
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleTimeString();
}
