import { Json, num, payloadArray, rec, str } from "./common";
import { JobRun, normalizeJob } from "./job";

export type SampleAxis =
  "duration" | "cpu_avg" | "cpu_busy_frac_80" | "mem_peak_pct" | "billable_minutes" | "oom_events";

export interface RepresentativeRun {
  /** e.g. "min", "p25", "p50", "p75", "p90", "max" */
  percentile: string;
  /** Value along the sampled axis. */
  value?: number;
  job?: JobRun;
  jobUrl?: string;
}

export function normalizeSamples(root: unknown): RepresentativeRun[] {
  return payloadArray(root, ["samples", "runs", "results", "items", "data"])
    .map((raw: Json): RepresentativeRun | undefined => {
      const percentile = str(raw, ["percentile", "quantile", "point", "bucket", "label"]);
      if (!percentile) return undefined;
      const nested = rec(raw, ["job", "run"]);
      const job = normalizeJob(nested ?? raw);
      return {
        percentile,
        value: num(raw, ["value", "axis_value", "metric_value", "duration_seconds", "duration"]),
        job,
        jobUrl: str(raw, ["job_url", "jobUrl", "url"]) ?? job?.jobUrl,
      };
    })
    .filter((sample): sample is RepresentativeRun => sample !== undefined);
}
