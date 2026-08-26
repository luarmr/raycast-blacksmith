import { flagsToArgs, runBlacksmith, runBlacksmithRaw } from "../client";
import { AnalysisPeriod, jobsSince } from "../periods";
import { JobAggregate, normalizeAggregate } from "../schemas/aggregate";
import { JobListPage, normalizeJobList } from "../schemas/job";
import { normalizeRightsize, RightsizeRecommendation } from "../schemas/rightsize";
import { normalizeSamples, RepresentativeRun, SampleAxis } from "../schemas/sample";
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

export interface RightsizeParams {
  org: string;
  period: AnalysisPeriod;
  repo?: string;
  workflow?: string;
  jobName?: string;
  runnerLabel?: string;
}

export async function getRightsizeRecommendations(params: RightsizeParams): Promise<RightsizeRecommendation[]> {
  const args = [
    "jobs",
    "diagnose",
    "rightsize",
    ...flagsToArgs({
      since: jobsSince(params.period),
      repo: params.repo,
      workflow: params.workflow,
      "job-name": params.jobName,
      "runner-label": params.runnerLabel,
    }),
  ];
  const root = await runBlacksmith(args, { org: params.org, timeoutMs: 90_000 });
  return normalizeRightsize(root);
}

export interface AggregateParams {
  org: string;
  period: AnalysisPeriod;
  repo?: string;
  workflow?: string;
  jobName?: string;
  runnerLabel?: string;
  groupBy?: string;
}

export async function aggregateJobs(params: AggregateParams): Promise<JobAggregate[]> {
  const args = [
    "jobs",
    "aggregate",
    ...flagsToArgs({
      since: jobsSince(params.period),
      repo: params.repo,
      workflow: params.workflow,
      "job-name": params.jobName,
      "runner-label": params.runnerLabel,
      "group-by": params.groupBy,
    }),
  ];
  const root = await runBlacksmith(args, { org: params.org, timeoutMs: 90_000 });
  return normalizeAggregate(root);
}

export interface SampleParams {
  org: string;
  axis: SampleAxis;
  period?: AnalysisPeriod;
  repo?: string;
  workflow?: string;
  jobName?: string;
  runnerLabel?: string;
}

export async function sampleJobs(params: SampleParams): Promise<RepresentativeRun[]> {
  const args = [
    "jobs",
    "sample",
    ...flagsToArgs({
      axis: params.axis,
      since: params.period ? jobsSince(params.period) : undefined,
      repo: params.repo,
      workflow: params.workflow,
      "job-name": params.jobName,
      "runner-label": params.runnerLabel,
    }),
  ];
  const root = await runBlacksmith(args, { org: params.org, timeoutMs: 90_000 });
  return normalizeSamples(root);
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
