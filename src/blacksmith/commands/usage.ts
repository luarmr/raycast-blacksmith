import { flagsToArgs, runBlacksmith } from "../client";
import { AnalysisPeriod, usageSince } from "../periods";
import { normalizeUsage, UsageReport } from "../schemas/usage";

export interface UsageParams {
  org: string;
  period: AnalysisPeriod;
  repo?: string;
  workflow?: string;
  jobName?: string;
  runnerLabel?: string;
  breakdownBy?: string;
}

export async function getUsage(params: UsageParams): Promise<UsageReport> {
  const args = [
    "usage",
    ...flagsToArgs({
      since: usageSince(params.period),
      repo: params.repo,
      workflow: params.workflow,
      "job-name": params.jobName,
      "runner-label": params.runnerLabel,
      "breakdown-by": params.breakdownBy,
    }),
  ];
  const root = await runBlacksmith(args, { org: params.org });
  return normalizeUsage(root);
}
