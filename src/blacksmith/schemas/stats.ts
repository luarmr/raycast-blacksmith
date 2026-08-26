import { asRecord, num, payloadArray, rec } from "./common";

export interface JobStats {
  cpuAvgPct?: number;
  cpuP50Pct?: number;
  cpuP90Pct?: number;
  cpuP95Pct?: number;
  cpuP99Pct?: number;
  memPeakGb?: number;
  memPeakPct?: number;
  memAvgPct?: number;
  oomEventCount?: number;
}

export function normalizeStats(root: unknown): JobStats {
  const record = asRecord(root) ?? {};
  const cpu = rec(record, ["cpu", "cpu_stats", "cpu_utilization"]) ?? record;
  const cpuPercentiles = rec(cpu, ["percentiles"]) ?? cpu;
  const mem = rec(record, ["memory", "mem", "memory_stats"]) ?? record;

  const oomList = payloadArray(record["oom_events"] ?? record["ooms"] ?? [], []);
  const oomEventCount =
    num(record, ["oom_event_count", "oom_count", "oom_total"]) ??
    (Array.isArray(record["oom_events"]) || Array.isArray(record["ooms"]) ? oomList.length : undefined);

  return {
    cpuAvgPct:
      num(cpuPercentiles, ["avg", "average", "cpu_avg_pct", "cpu_avg", "mean"]) ?? num(cpu, ["avg", "average", "mean"]),
    cpuP50Pct: num(cpuPercentiles, ["p50", "p50_pct", "cpu_p50_pct", "median"]),
    cpuP90Pct: num(cpuPercentiles, ["p90", "p90_pct", "cpu_p90_pct"]),
    cpuP95Pct: num(cpuPercentiles, ["p95", "p95_pct", "cpu_p95_pct"]),
    cpuP99Pct: num(cpuPercentiles, ["p99", "p99_pct", "cpu_p99_pct"]),
    memPeakGb: num(mem, ["peak_gb", "peakGb", "max_gb", "peak_memory_gb"]),
    memPeakPct: num(mem, ["peak_pct", "peakPct", "max_pct", "peak_memory_pct", "mem_peak_pct"]),
    memAvgPct: num(mem, ["avg_pct", "average_pct", "avg", "average"]),
    oomEventCount,
  };
}
