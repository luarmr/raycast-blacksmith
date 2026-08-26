import { asRecord, Json, num, payloadArray, rec, str } from "./common";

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

/**
 * `logs search` paginates on a composite position rather than an opaque
 * string, and takes the three parts back as separate flags.
 */
export interface LogCursor {
  timestamp?: string;
  recordId?: string;
  lineNumber?: number;
}

export interface LogSearchPage {
  matches: LogMatch[];
  nextCursor?: LogCursor;
  hasMore: boolean;
}

export function sameCursor(a: LogCursor | undefined, b: LogCursor | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  return a.timestamp === b.timestamp && a.recordId === b.recordId && a.lineNumber === b.lineNumber;
}

// Log lines keep whatever ANSI colour codes the build tool emitted.
// eslint-disable-next-line no-control-regex
const ANSI_ESCAPE = /\u001B\[[0-9;?]*[ -/]*[@-~]/g;

function githubJobUrl(repo: string | undefined, runId: string | undefined, jobId: string | undefined) {
  if (!repo || !runId || !jobId) return undefined;
  return `https://github.com/${repo}/actions/runs/${runId}/job/${jobId}`;
}

function normalizeCursor(root: Json): LogCursor | undefined {
  const raw = rec(root, ["next_cursor", "nextCursor", "cursor"]);
  if (!raw) return undefined;
  const cursor: LogCursor = {
    timestamp: str(raw, ["cursor_timestamp", "timestamp"]),
    recordId: str(raw, ["cursor_record_id", "record_id"]),
    lineNumber: num(raw, ["cursor_log_line_number", "log_line_number", "line_number"]),
  };
  const usable = cursor.timestamp !== undefined || cursor.recordId !== undefined || cursor.lineNumber !== undefined;
  return usable ? cursor : undefined;
}

export function normalizeLogSearch(root: unknown): LogSearchPage {
  const matches = payloadArray(root, ["logs", "matches", "results", "lines", "hits", "items", "data"])
    .map((raw: Json): LogMatch | undefined => {
      const message = str(raw, ["message", "line", "text", "log_line", "content"]);
      if (!message) return undefined;

      const repo = str(raw, ["repo", "repository", "repo_full_name", "repository_name"]);
      const jobId = str(raw, ["job_id", "jobId", "github_job_id"]);

      return {
        message: message.replace(ANSI_ESCAPE, ""),
        repo,
        workflow: str(raw, ["workflow", "workflow_name", "workflow_file"]),
        jobName: str(raw, ["job_name", "jobName", "job"]),
        stepName: str(raw, ["step_name", "stepName", "step", "record_name"]),
        branch: str(raw, ["branch", "head_branch", "ref"]),
        level: str(raw, ["level", "log_level", "severity"]),
        timestamp: str(raw, ["timestamp", "log_timestamp", "time", "ts", "logged_at"]),
        jobId,
        jobUrl:
          str(raw, ["job_url", "jobUrl", "url", "html_url"]) ??
          githubJobUrl(repo, str(raw, ["run_id", "runId"]), jobId),
        pr: str(raw, ["pr", "pr_number", "pull_request"]),
      };
    })
    .filter((match): match is LogMatch => match !== undefined);

  const record = asRecord(root) ?? {};
  const nextCursor = normalizeCursor(record);
  const hasMore = record["has_more"] === true || (record["has_more"] === undefined && nextCursor !== undefined);

  return { matches, nextCursor, hasMore };
}
