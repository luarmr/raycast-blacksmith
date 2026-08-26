import { asRecord, breakdownRows, Json, num, rec, str } from "./common";

export interface UsageTotals {
  jobs?: number;
  billableMinutes?: number;
  runtimeMinutes?: number;
  estimatedCost?: number;
}

export interface UsageBreakdownRow {
  key: string;
  jobs?: number;
  billableMinutes?: number;
  estimatedCost?: number;
}

export interface UsageReport {
  totals: UsageTotals;
  breakdown: UsageBreakdownRow[];
}

function normalizeTotals(obj: Json | undefined): UsageTotals {
  return {
    jobs: num(obj, ["jobs", "job_count", "total_jobs"]),
    billableMinutes: num(obj, ["billable_minutes", "billableMinutes", "billing_minutes"]),
    runtimeMinutes: num(obj, ["runtime_minutes", "runtimeMinutes", "total_minutes"]),
    estimatedCost: num(obj, [
      "estimated_cost",
      "estimated_cost_usd",
      "cost_usd",
      "estimatedCost",
      "cost",
      "total_cost",
    ]),
  };
}

export function normalizeUsage(root: unknown): UsageReport {
  const record = asRecord(root) ?? {};
  const totalsSource = rec(record, ["total", "totals", "summary"]) ?? record;

  const breakdown: UsageBreakdownRow[] = breakdownRows(record, ["daily"])
    .map((row): UsageBreakdownRow | undefined => {
      const key =
        str(row, [
          "key",
          "name",
          "repo",
          "repository",
          "workflow",
          "job",
          "runner_type",
          "runner_label",
          "day",
          "date",
        ]) ?? [str(row, ["workflow"]), str(row, ["job"])].filter(Boolean).join(" / ");
      if (!key) return undefined;
      return {
        key,
        jobs: num(row, ["jobs", "job_count"]),
        billableMinutes: num(row, ["billable_minutes", "billableMinutes"]),
        estimatedCost: num(row, ["estimated_cost", "estimated_cost_usd", "cost_usd", "estimatedCost", "cost"]),
      };
    })
    .filter((row): row is UsageBreakdownRow => row !== undefined);

  return { totals: normalizeTotals(totalsSource), breakdown };
}
