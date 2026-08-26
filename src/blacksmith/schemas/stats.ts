import { asRecord, Json, num, payloadArray, rec } from "./common";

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

function seriesValues(container: Json | undefined): number[] {
  return payloadArray(container?.["timeseries"], [])
    .map((point) => num(point, ["value", "pct", "percent", "gb", "bytes"]))
    .filter((value): value is number => value !== undefined);
}

function average(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function normalizeStats(root: unknown): JobStats {
  const record = asRecord(root) ?? {};
  const metrics = rec(record, ["vm_metrics", "metrics"]) ?? record;
  const cpu = rec(metrics, ["cpu", "cpu_stats", "cpu_utilization"]) ?? metrics;
  const cpuPercentiles = rec(cpu, ["aggregates", "percentiles"]) ?? cpu;
  const cpuValues = seriesValues(cpu);
  const mem = rec(metrics, ["memory", "mem", "memory_stats"]) ?? metrics;
  const usedValues = seriesValues(rec(mem, ["used"]));
  const totalValues = seriesValues(rec(mem, ["total_phys", "total", "capacity"]));
  const memoryPercentages = usedValues
    .map((used, index) => {
      const total = totalValues[index] ?? totalValues[0];
      return total && total > 0 ? (used / total) * 100 : undefined;
    })
    .filter((value): value is number => value !== undefined);
  const oom = rec(metrics, ["oom"]) ?? metrics;

  const oomList = payloadArray(oom["events"] ?? record["oom_events"] ?? record["ooms"] ?? [], []);
  const oomEventCount =
    num(oom, ["count", "oom_event_count", "oom_count", "oom_total"]) ??
    num(record, ["oom_event_count", "oom_count", "oom_total"]) ??
    (Array.isArray(record["oom_events"]) || Array.isArray(record["ooms"]) ? oomList.length : undefined);

  return {
    cpuAvgPct:
      num(cpuPercentiles, ["avg", "average", "cpu_avg_pct", "cpu_avg", "mean"]) ??
      num(cpu, ["avg", "average", "mean"]) ??
      average(cpuValues),
    cpuP50Pct: num(cpuPercentiles, ["p50", "p50_pct", "cpu_p50_pct", "median"]),
    cpuP90Pct: num(cpuPercentiles, ["p90", "p90_pct", "cpu_p90_pct"]),
    cpuP95Pct: num(cpuPercentiles, ["p95", "p95_pct", "cpu_p95_pct"]),
    cpuP99Pct: num(cpuPercentiles, ["p99", "p99_pct", "cpu_p99_pct"]),
    memPeakGb:
      num(mem, ["peak_gb", "peakGb", "max_gb", "peak_memory_gb"]) ??
      (usedValues.length > 0 ? Math.max(...usedValues) / 1024 ** 3 : undefined),
    memPeakPct:
      num(mem, ["peak_pct", "peakPct", "max_pct", "peak_memory_pct", "mem_peak_pct"]) ??
      (memoryPercentages.length > 0 ? Math.max(...memoryPercentages) : undefined),
    memAvgPct: num(mem, ["avg_pct", "average_pct", "avg", "average"]) ?? average(memoryPercentages),
    oomEventCount,
  };
}
