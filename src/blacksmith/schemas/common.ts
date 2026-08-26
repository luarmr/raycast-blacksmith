/**
 * Defensive JSON helpers.
 *
 * The Blacksmith CLI auto-updates in the background, so field names may drift
 * between versions. Normalizers read from a list of candidate keys, coerce
 * types, and treat unknown fields as safe. If a *required* field is missing
 * entirely, callers raise CompatibilityError.
 */

export type Json = Record<string, unknown>;

export function asRecord(value: unknown): Json | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Json) : undefined;
}

/** First string value found under any candidate key. */
export function str(obj: Json | undefined, keys: string[]): string | undefined {
  if (!obj) return undefined;
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === "string" && value !== "") return value;
    if (typeof value === "number") return String(value);
  }
  return undefined;
}

/** First finite number found under any candidate key (accepts numeric strings). */
export function num(obj: Json | undefined, keys: string[]): number | undefined {
  if (!obj) return undefined;
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value !== "" && Number.isFinite(Number(value))) return Number(value);
  }
  return undefined;
}

/** First nested object found under any candidate key. */
export function rec(obj: Json | undefined, keys: string[]): Json | undefined {
  if (!obj) return undefined;
  for (const key of keys) {
    const value = asRecord(obj[key]);
    if (value) return value;
  }
  return undefined;
}

/**
 * Locate the payload array: either the root itself is an array, or it lives
 * under one of the candidate keys (e.g. {"jobs": [...]} vs [...]).
 */
export function payloadArray(root: unknown, keys: string[]): Json[] {
  if (Array.isArray(root)) return root.filter((item): item is Json => asRecord(item) !== undefined);
  const record = asRecord(root);
  if (!record) return [];
  for (const key of keys) {
    const value = record[key];
    if (Array.isArray(value)) return value.filter((item): item is Json => asRecord(item) !== undefined);
  }
  return [];
}

/** Pagination cursor, wherever the CLI decides to put it. */
export function nextCursor(root: unknown): string | undefined {
  const record = asRecord(root);
  if (!record) return undefined;
  return (
    str(record, ["next_cursor", "nextCursor", "cursor", "next"]) ??
    str(rec(record, ["pagination", "page_info", "meta"]), ["next_cursor", "nextCursor", "cursor", "next"])
  );
}
