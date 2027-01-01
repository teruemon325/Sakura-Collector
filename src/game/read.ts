// Reading what the browser stored. It may be old, cut off or edited, so nothing in it is taken on trust.

/** A whole number from 0 up; anything else counts as 0. */
export const count = (value: unknown) =>
  typeof value === 'number' && value > 0 && Number.isFinite(value) ? Math.min(Math.floor(value), Number.MAX_SAFE_INTEGER) : 0;

export const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** Whether everything in `raw` is still there after reading it. */
export function intact(raw: unknown, clean: unknown): boolean {
  if (Array.isArray(raw)) {
    return Array.isArray(clean) && raw.length === clean.length && raw.every((item) => clean.some((other) => intact(item, other)));
  }
  if (raw && typeof raw === 'object') {
    return Boolean(clean) && typeof clean === 'object' && Object.entries(raw).every(([key, value]) => intact(value, (clean as Record<string, unknown>)[key]));
  }
  return raw === clean;
}
