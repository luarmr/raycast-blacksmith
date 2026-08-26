import { Json, nextCursor, payloadArray, str } from "./common";

export interface LogMatch {
  message: string;
  repo?: string;
  workflow?: string;
  jobName?: string;
  stepName?: string;
  branch?: string;
  level?: string;
  timestamp?: string;
  jobId?: string;
  jobUrl?: string;
  pr?: string;
}

export interface LogSearchPage {
  matches: LogMatch[];
  nextCursor?: string;
}

export function normalizeLogSearch(root: unknown): LogSearchPage {
  const matches = payloadArray(root, ["matches", "results", "lines", "hits", "items", "data"])
    .map((raw: Json): LogMatch | undefined => {
      const message = str(raw, ["message", "line", "text", "log_line", "content"]);
      if (!message) return undefined;
      return {
        message,
        repo: str(raw, ["repo", "repository", "repo_full_name"]),
        workflow: str(raw, ["workflow", "workflow_name", "workflow_file"]),
        jobName: str(raw, ["job_name", "jobName", "job"]),
        stepName: str(raw, ["step_name", "stepName", "step"]),
        branch: str(raw, ["branch", "head_branch", "ref"]),
        level: str(raw, ["level", "log_level", "severity"]),
        timestamp: str(raw, ["timestamp", "time", "ts", "logged_at"]),
        jobId: str(raw, ["job_id", "jobId", "github_job_id"]),
        jobUrl: str(raw, ["job_url", "jobUrl", "url", "html_url"]),
        pr: str(raw, ["pr", "pr_number", "pull_request"]),
      };
    })
    .filter((match): match is LogMatch => match !== undefined);

  return { matches, nextCursor: nextCursor(root) };
}
