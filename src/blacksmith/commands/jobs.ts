import { flagsToArgs, runBlacksmith, runBlacksmithRaw } from "../client";
import { JobListPage, normalizeJobList } from "../schemas/job";
import { JobStats, normalizeStats } from "../schemas/stats";
import { normalizeSteps, normalizeTests, TestTiming, WorkflowStep } from "../schemas/tests";

export interface JobListParams {
  org: string;
  repo?: string;
  workflow?: string;
  jobName?: string;
  runnerLabel?: string;
  conclusion?: string;
  since?: string;
  limit?: number;
  cursor?: string;
}

export async function listJobs(params: JobListParams): Promise<JobListPage> {
  const args = [
    "jobs",
    "list",
    ...flagsToArgs({
      repo: params.repo,
      workflow: params.workflow,
      "job-name": params.jobName,
      "runner-label": params.runnerLabel,
      conclusion: params.conclusion,
      since: params.since,
      limit: params.limit,
      cursor: params.cursor,
    }),
  ];
  const root = await runBlacksmith(args, { org: params.org });
  return normalizeJobList(root);
}

export async function getJobStats(org: string, jobId: string): Promise<JobStats> {
  const root = await runBlacksmith(["jobs", "stats", jobId], { org });
  return normalizeStats(root);
}

export async function getJobTests(org: string, jobId: string): Promise<TestTiming[]> {
  const root = await runBlacksmith(["jobs", "tests", jobId], { org });
  return normalizeTests(root);
}

export async function getJobSteps(org: string, jobId: string): Promise<WorkflowStep[]> {
  const root = await runBlacksmith(["jobs", "steps", jobId], { org });
  return normalizeSteps(root);
}

export interface JobLogsParams {
  org: string;
  jobId: string;
  step?: string;
  search?: string;
}

/** Job logs are plain text — not parsed as JSON. */
export async function getJobLogs(params: JobLogsParams): Promise<string> {
  const args = [
    "jobs",
    "logs",
    params.jobId,
    ...flagsToArgs({
      step: params.step,
      search: params.search,
    }),
  ];
  return runBlacksmithRaw(args, { org: params.org, json: false, timeoutMs: 90_000 });
}
