import { Json, nextCursor, num, payloadArray, str } from "./common";

export type JobConclusion = "success" | "failure" | "cancelled" | "skipped" | "timed_out" | "unknown";

export interface JobRun {
  /** Numeric GitHub job ID — the handle for per-job CLI commands. */
  jobId: string;
  jobName: string;
  repo?: string;
  workflow?: string;
  runnerLabel?: string;
  conclusion: JobConclusion;
  durationSeconds?: number;
  billableMinutes?: number;
  jobUrl?: string;
  completedAt?: string;
  startedAt?: string;
  branch?: string;
}

export interface JobListPage {
  jobs: JobRun[];
  nextCursor?: string;
}

function normalizeConclusion(value: string | undefined): JobConclusion {
  switch (value?.toLowerCase()) {
    case "success":
      return "success";
    case "failure":
    case "failed":
      return "failure";
    case "cancelled":
    case "canceled":
      return "cancelled";
    case "skipped":
      return "skipped";
    case "timed_out":
    case "timeout":
      return "timed_out";
    default:
      return "unknown";
  }
}

export function normalizeJob(raw: Json): JobRun | undefined {
  const jobId = str(raw, ["job_id", "jobId", "github_job_id", "id"]);
  if (!jobId) return undefined;
  return {
    jobId,
    jobName: str(raw, ["job_name", "jobName", "name", "job"]) ?? "Unnamed job",
    repo: str(raw, ["repo", "repository", "repo_full_name", "repo_name", "repository_name", "repositoryName"]),
    workflow: str(raw, ["workflow", "workflow_name", "workflow_file"]),
    runnerLabel: str(raw, ["runner_label", "runnerLabel", "runner", "labels", "runner_sku"]),
    conclusion: normalizeConclusion(str(raw, ["conclusion", "status", "result"])),
    durationSeconds: num(raw, ["duration_seconds", "durationSeconds", "duration_secs", "duration"]),
    billableMinutes: num(raw, ["billable_minutes", "billableMinutes"]),
    jobUrl: str(raw, ["job_url", "jobUrl", "url", "html_url", "github_url"]),
    completedAt: str(raw, ["completed_at", "completedAt", "finished_at", "ended_at"]),
    startedAt: str(raw, ["started_at", "startedAt", "created_at"]),
    branch: str(raw, ["branch", "head_branch", "ref"]),
  };
}

export function normalizeJobList(root: unknown): JobListPage {
  const jobs = payloadArray(root, ["jobs", "runs", "items", "results", "data"])
    .map(normalizeJob)
    .filter((job): job is JobRun => job !== undefined);
  return { jobs, nextCursor: nextCursor(root) };
}
