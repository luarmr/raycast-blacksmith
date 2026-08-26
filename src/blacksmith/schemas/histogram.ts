import { Json, num, payloadArray, rec, str } from "./common";

export interface HistogramBucket {
  /** Bucket start time (ISO string or whatever label the CLI provides). */
  start: string;
  /** Counts keyed by log level (error, warn, info, debug, …). */
  counts: Record<string, number>;
  total: number;
}

const KNOWN_LEVELS = ["error", "warn", "warning", "info", "debug", "fatal", "trace"];

function extractCounts(raw: Json): Record<string, number> {
  const nested = rec(raw, ["counts", "levels", "by_level", "level_counts"]);
  const counts: Record<string, number> = {};
  if (nested) {
    for (const [level, value] of Object.entries(nested)) {
      if (typeof value === "number" && Number.isFinite(value)) counts[level.toLowerCase()] = value;
    }
    return counts;
  }
  // Flat shape: level names as top-level numeric fields, bare or `_count`-suffixed.
  for (const level of KNOWN_LEVELS) {
    const value = num(raw, [level, `${level}_count`]);
    if (value !== undefined) counts[level === "warning" ? "warn" : level] = value;
  }
  return counts;
}

export function normalizeHistogram(root: unknown): HistogramBucket[] {
  return payloadArray(root, ["buckets", "histogram", "results", "items", "data"])
    .map((raw: Json): HistogramBucket | undefined => {
      const start = str(raw, ["start", "bucket_start", "bucket", "time", "ts", "timestamp", "date", "day"]);
      if (!start) return undefined;
      const counts = extractCounts(raw);
      const total =
        num(raw, ["total", "count", "log_count", "total_count"]) ??
        Object.values(counts).reduce((sum, value) => sum + value, 0);
      return { start, counts, total };
    })
    .filter((bucket): bucket is HistogramBucket => bucket !== undefined);
}

/**
 * Flag the most recent bucket as a spike when it clearly exceeds the average
 * of the preceding buckets. Requires some history to avoid false positives.
 */
export function detectSpike(buckets: HistogramBucket[]): boolean {
  if (buckets.length < 3) return false;
  const sorted = [...buckets].sort((a, b) => a.start.localeCompare(b.start));
  const latest = sorted[sorted.length - 1];
  const previous = sorted.slice(0, -1);
  const average = previous.reduce((sum, bucket) => sum + bucket.total, 0) / previous.length;
  return latest.total >= 10 && latest.total > average * 2;
}
