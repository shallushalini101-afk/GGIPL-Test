export type FieldErrors = Record<string, string>;

export function extractFieldErrors(err: any): FieldErrors | null {
  if (!err || err.status !== 400 || !Array.isArray(err.errors)) return null;
  const next: FieldErrors = {};
  for (const e of err.errors) {
    if (!e?.field || next[e.field]) continue;
    next[e.field] = e.message;
  }
  return Object.keys(next).length > 0 ? next : null;
}
