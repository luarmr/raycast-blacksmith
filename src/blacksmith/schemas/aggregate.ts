import { Json, num, payloadArray, rec, str } from "./common";

export interface JobAggregate {
  repo?: string;
  workflow?: string;
  jobName?: string;
  runnerLabel?: string;
  runs?: number;
  cpuAvgPct?: number;
  cpuP95Pct?: number;
  memPeakP95Pct?: number;
  oomTotal?: number;
  durationP50Seconds?: number;
  durationP90Seconds?: number;
  billableMinutes?: number;
}

export function normalizeAggregateRow(raw: Json): JobAggregate {
  const cpu = rec(raw, ["cpu"]) ?? raw;
  const mem = rec(raw, ["memory", "mem"]) ?? raw;
  const duration = rec(raw, ["duration"]) ?? raw;

  return {
    repo: str(raw, ["repo", "repository", "repo_full_name"]),
    workflow: str(raw, ["workflow", "workflow_name", "workflow_file"]),
    jobName: str(raw, ["job_name", "jobName", "job", "name"]),
    runnerLabel: str(raw, ["runner_label", "runnerLabel", "runner", "runner_sku"]),
    runs: num(raw, ["runs", "run_count", "total_runs", "count"]),
    cpuAvgPct: num(cpu, ["cpu_avg_pct", "cpu_avg", "avg", "average", "avg_pct"]),
    cpuP95Pct: num(cpu, ["cpu_p95_pct", "cpu_p95", "p95", "p95_pct"]),
    memPeakP95Pct: num(mem, ["mem_peak_p95_pct", "mem_peak_pct", "peak_p95", "peak_p95_pct", "p95"]),
    oomTotal: num(raw, ["oom_total", "oom_events", "ooms"]),
    durationP50Seconds: num(duration, ["duration_p50_seconds", "duration_p50", "p50_seconds", "p50"]),
    durationP90Seconds: num(duration, ["duration_p90_seconds", "duration_p90", "p90_seconds", "p90"]),
    billableMinutes: num(raw, ["billable_minutes", "billableMinutes"]),
  };
}

export function normalizeAggregate(root: unknown): JobAggregate[] {
  return payloadArray(root, ["aggregates", "results", "rows", "items", "jobs", "data"]).map(normalizeAggregateRow);
}
