import { Json, num, payloadArray, rec, str } from "./common";

export type RightsizeDirection = "scale_down" | "scale_up" | "correctly_sized" | "unknown";
export type Confidence = "high" | "medium" | "low" | "unknown";

export interface RightsizeRecommendation {
  repo?: string;
  workflow?: string;
  jobName: string;
  currentRunner?: string;
  recommendedRunner?: string;
  direction: RightsizeDirection;
  confidence: Confidence;
  estimatedMonthlySavings?: number;
  reason?: string;
  /** Metrics the CLI attached to the recommendation, if any. */
  cpuAvgPct?: number;
  cpuP95Pct?: number;
  memPeakPct?: number;
  oomEvents?: number;
  runs?: number;
  billableMinutes?: number;
  estimatedCost?: number;
}

function normalizeDirection(raw: Json): RightsizeDirection {
  const direction = str(raw, ["direction", "action", "recommendation_type", "type"])?.toLowerCase();
  if (direction) {
    if (direction.includes("down")) return "scale_down";
    if (direction.includes("up")) return "scale_up";
    if (
      direction.includes("correct") ||
      direction.includes("right") ||
      direction.includes("keep") ||
      direction.includes("none")
    ) {
      return "correctly_sized";
    }
  }
  return "unknown";
}

function normalizeConfidence(value: string | undefined): Confidence {
  switch (value?.toLowerCase()) {
    case "high":
      return "high";
    case "medium":
    case "med":
      return "medium";
    case "low":
      return "low";
    default:
      return "unknown";
  }
}

function extractVcpus(label: string | undefined): number | undefined {
  const match = label?.match(/(\d+)\s*vcpu/i);
  return match ? Number(match[1]) : undefined;
}

export function normalizeRecommendation(raw: Json): RightsizeRecommendation | undefined {
  const jobName = str(raw, ["job_name", "jobName", "job", "name"]);
  if (!jobName) return undefined;

  const currentRunner = str(raw, [
    "current_runner",
    "currentRunner",
    "current_label",
    "runner_label",
    "current_sku",
    "runner",
  ]);
  const recommendedRunner = str(raw, [
    "recommended_runner",
    "recommendedRunner",
    "recommended_label",
    "recommendation",
    "recommended_sku",
    "target_runner",
  ]);

  let direction = normalizeDirection(raw);
  // Infer direction from the SKU vCPU counts when the CLI doesn't state it.
  if (direction === "unknown") {
    const current = extractVcpus(currentRunner);
    const recommended = extractVcpus(recommendedRunner);
    if (current !== undefined && recommended !== undefined) {
      direction = recommended < current ? "scale_down" : recommended > current ? "scale_up" : "correctly_sized";
    } else if (!recommendedRunner || recommendedRunner === currentRunner) {
      direction = "correctly_sized";
    }
  }

  const metrics = rec(raw, ["metrics", "usage", "stats"]) ?? raw;

  return {
    repo: str(raw, ["repo", "repository", "repo_full_name"]),
    workflow: str(raw, ["workflow", "workflow_name", "workflow_file"]),
    jobName,
    currentRunner,
    recommendedRunner,
    direction,
    confidence: normalizeConfidence(str(raw, ["confidence", "confidence_score", "confidence_level"])),
    estimatedMonthlySavings: num(raw, [
      "estimated_monthly_savings",
      "estimated_savings_monthly",
      "estimated_savings",
      "monthly_savings",
      "savings_per_month",
      "savings",
    ]),
    reason: str(raw, ["reason", "rationale", "explanation", "note"]),
    cpuAvgPct: num(metrics, ["cpu_avg_pct", "cpu_avg", "cpu_average", "avg_cpu_pct"]),
    cpuP95Pct: num(metrics, ["cpu_p95_pct", "cpu_p95", "p95_cpu_pct"]),
    memPeakPct: num(metrics, ["mem_peak_pct", "memory_peak_pct", "mem_peak_p95_pct", "peak_memory_pct"]),
    oomEvents: num(metrics, ["oom_events", "oom_total", "ooms"]),
    runs: num(metrics, ["runs", "run_count", "total_runs"]),
    billableMinutes: num(metrics, ["billable_minutes", "billableMinutes"]),
    estimatedCost: num(metrics, ["estimated_cost", "estimatedCost", "cost"]),
  };
}

export function normalizeRightsize(root: unknown): RightsizeRecommendation[] {
  return payloadArray(root, ["recommendations", "results", "items", "jobs", "data"])
    .map(normalizeRecommendation)
    .filter((recommendation): recommendation is RightsizeRecommendation => recommendation !== undefined);
}
