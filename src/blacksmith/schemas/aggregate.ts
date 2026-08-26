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
  durationP95Seconds?: number;
  billableMinutes?: number;
}

export function normalizeAggregateRow(raw: Json): JobAggregate {
  const cpu = rec(raw, ["cpu"]) ?? raw;
  const mem = rec(raw, ["memory", "mem"]) ?? raw;
  const duration = rec(raw, ["duration"]) ?? raw;

  // The CLI reports each metric as a distribution across runs: p50 is the
  // typical run, p95 the tail.
  return {
    repo: str(raw, ["repo", "repository", "repo_full_name", "repository_name"]),
    workflow: str(raw, ["workflow", "workflow_name", "workflow_file"]),
    jobName: str(raw, ["job_name", "jobName", "job", "name"]),
    runnerLabel: str(raw, ["runner_label", "runnerLabel", "runner", "runner_sku"]),
    runs: num(raw, ["runs", "run_count", "total_runs", "count"]),
    cpuAvgPct: num(cpu, ["cpu_avg_pct", "cpu_avg_pct_p50", "cpu_avg", "avg", "average", "avg_pct"]),
    cpuP95Pct: num(cpu, ["cpu_p95_pct", "cpu_avg_pct_p95", "cpu_p95_in_run_p95", "cpu_p95", "p95", "p95_pct"]),
    memPeakP95Pct: num(mem, [
      "mem_peak_p95_pct",
      "mem_peak_pct_p95",
      "mem_peak_pct",
      "peak_p95",
      "peak_p95_pct",
      "p95",
    ]),
    oomTotal: num(raw, ["oom_total", "oom_events_total", "oom_events", "ooms"]),
    durationP50Seconds: num(duration, [
      "duration_p50_seconds",
      "duration_seconds_p50",
      "duration_p50",
      "p50_seconds",
      "p50",
    ]),
    durationP95Seconds: num(duration, ["duration_p95_seconds", "duration_seconds_p95", "duration_p95", "p95_seconds"]),
    billableMinutes: num(raw, ["billable_minutes", "total_billable_minutes", "billableMinutes"]),
  };
}

export function normalizeAggregate(root: unknown): JobAggregate[] {
  return payloadArray(root, ["groups", "aggregates", "results", "rows", "items", "jobs", "data"]).map(
    normalizeAggregateRow,
  );
}
