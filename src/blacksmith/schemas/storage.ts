import { asRecord, Json, num, payloadArray, rec, str } from "./common";

export interface StorageTotals {
  currentGb?: number;
  peakGb?: number;
  averageGb?: number;
  gbHours?: number;
  estimatedCost?: number;
}

export interface StorageBreakdownRow {
  key: string;
  currentGb?: number;
  gbHours?: number;
  estimatedCost?: number;
}

export interface StorageReport {
  totals: StorageTotals;
  breakdown: StorageBreakdownRow[];
}

function normalizeTotals(obj: Json | undefined): StorageTotals {
  return {
    currentGb: num(obj, ["current_gb", "currentGb", "current"]),
    peakGb: num(obj, ["peak_gb", "peakGb", "peak"]),
    averageGb: num(obj, ["average_gb", "avg_gb", "averageGb", "average"]),
    gbHours: num(obj, ["gb_hours", "gbHours", "gigabyte_hours"]),
    estimatedCost: num(obj, ["estimated_cost", "estimatedCost", "cost", "total_cost"]),
  };
}

export function normalizeStorage(root: unknown): StorageReport {
  const record = asRecord(root) ?? {};
  const totalsSource = rec(record, ["total", "totals", "summary"]) ?? record;
  const breakdownRows = payloadArray(record["breakdown"] ?? record["breakdowns"] ?? record["rows"] ?? [], []);

  const breakdown: StorageBreakdownRow[] = breakdownRows
    .map((row): StorageBreakdownRow | undefined => {
      const key =
        str(row, ["key", "name", "repo", "repository", "type", "day", "date"]) ??
        [str(row, ["repo"]), str(row, ["type"])].filter(Boolean).join(" / ");
      if (!key) return undefined;
      return {
        key,
        currentGb: num(row, ["current_gb", "currentGb", "current"]),
        gbHours: num(row, ["gb_hours", "gbHours", "gigabyte_hours"]),
        estimatedCost: num(row, ["estimated_cost", "estimatedCost", "cost"]),
      };
    })
    .filter((row): row is StorageBreakdownRow => row !== undefined);

  return { totals: normalizeTotals(totalsSource), breakdown };
}
