import { Action, ActionPanel, Detail, Icon, List, Keyboard } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { useState } from "react";
import { aggregateJobs, listJobs, sampleJobs } from "../blacksmith/commands/jobs";
import { findRunner, getRunnerCatalog } from "../blacksmith/commands/runners";
import { AnalysisPeriod, jobsSince } from "../blacksmith/periods";
import { JobAggregate } from "../blacksmith/schemas/aggregate";
import { RightsizeRecommendation } from "../blacksmith/schemas/rightsize";
import { SampleAxis } from "../blacksmith/schemas/sample";
import { RunnerSku } from "../blacksmith/schemas/runner";
import { formatCount, formatDuration, formatMemory, formatMoney, formatPercent } from "../utils/format";
import { JobActions, JobDetail } from "./JobDetail";
import { JobListItem } from "./JobListItem";
import { confidenceLabel, runnerTransition } from "./RecommendationListItem";

function copyableSummary(rec: RightsizeRecommendation): string {
  const parts = [
    `Job: ${rec.jobName}`,
    rec.workflow ? `Workflow: ${rec.workflow}` : undefined,
    rec.repo ? `Repository: ${rec.repo}` : undefined,
    rec.currentRunner && rec.recommendedRunner
      ? `Recommendation: ${rec.currentRunner} → ${rec.recommendedRunner}`
      : undefined,
    rec.estimatedMonthlySavings !== undefined
      ? `Estimated savings: ${formatMoney(rec.estimatedMonthlySavings, { perMonth: true })}`
      : undefined,
    `Confidence: ${confidenceLabel(rec.confidence)}`,
    rec.reason ? `Reason: ${rec.reason}` : undefined,
  ];
  return parts.filter(Boolean).join("\n");
}

function runnerSection(title: string, runner: RunnerSku | undefined, label: string | undefined): string {
  if (!label) return "";
  const lines = [`## ${title}`, "", `\`${label}\``, ""];
  if (runner) {
    if (runner.vcpus !== undefined) lines.push(`- ${runner.vcpus} vCPU`);
    if (runner.memoryGb !== undefined) lines.push(`- ${formatMemory(runner.memoryGb)} RAM`);
    if (runner.architecture) lines.push(`- ${runner.architecture}`);
    if (runner.os) lines.push(`- ${runner.os}`);
    if (runner.costPerMinute !== undefined) lines.push(`- ${formatMoney(runner.costPerMinute)}/minute`);
  }
  lines.push("");
  return lines.join("\n");
}

/** Pick the aggregate row matching this recommendation, or the only row. */
function matchAggregate(rows: JobAggregate[] | undefined, rec: RightsizeRecommendation): JobAggregate | undefined {
  if (!rows || rows.length === 0) return undefined;
  return (
    rows.find((row) => (row.jobName ?? "") === rec.jobName && (!rec.workflow || row.workflow === rec.workflow)) ??
    rows[0]
  );
}

export function RecommendationDetail({
  org,
  rec,
  period,
}: {
  org: string;
  rec: RightsizeRecommendation;
  period: AnalysisPeriod;
}) {
  const aggregateResult = useCachedPromise(
    (orgSlug: string, repo: string | undefined, workflow: string | undefined, jobName: string, since: AnalysisPeriod) =>
      aggregateJobs({ org: orgSlug, repo, workflow, jobName, period: since }),
    [org, rec.repo, rec.workflow, rec.jobName, period],
  );
  const catalogResult = useCachedPromise(getRunnerCatalog, [org]);

  const aggregate = matchAggregate(aggregateResult.data, rec);
  const catalog = catalogResult.data ?? [];
  const currentRunner = findRunner(catalog, rec.currentRunner);
  const recommendedRunner = findRunner(catalog, rec.recommendedRunner);

  const transition = runnerTransition(rec);
  const isLoading = aggregateResult.isLoading || catalogResult.isLoading;

  const markdownParts: string[] = [`# ${rec.jobName}`, "", rec.workflow ? `${rec.workflow}\n` : ""];

  if (rec.direction !== "correctly_sized") {
    markdownParts.push("## Recommendation", "");
    if (transition) markdownParts.push(`**${transition}**`, "");
    if (rec.reason) markdownParts.push(rec.reason, "");
  } else {
    markdownParts.push("## Correctly Sized", "", "Blacksmith found no better runner for this job.", "");
  }

  markdownParts.push(
    runnerSection("Current Runner", currentRunner, rec.currentRunner),
    runnerSection("Recommended Runner", recommendedRunner, rec.recommendedRunner),
  );

  return (
    <Detail
      navigationTitle={rec.jobName}
      isLoading={isLoading}
      markdown={markdownParts.filter((part) => part !== "").join("\n")}
      metadata={
        <Detail.Metadata>
          {rec.estimatedMonthlySavings !== undefined && (
            <Detail.Metadata.Label
              title="Estimated Savings"
              text={formatMoney(rec.estimatedMonthlySavings, { perMonth: true })}
            />
          )}
          <Detail.Metadata.Label title="Confidence" text={confidenceLabel(rec.confidence)} />
          {rec.repo && <Detail.Metadata.Label title="Repository" text={rec.repo} />}
          <Detail.Metadata.Separator />
          <Detail.Metadata.Label title="Runs" text={formatCount(aggregate?.runs ?? rec.runs)} />
          <Detail.Metadata.Label
            title="Billable Minutes"
            text={formatCount(aggregate?.billableMinutes ?? rec.billableMinutes)}
          />
          {rec.estimatedCost !== undefined && (
            <Detail.Metadata.Label title="Estimated Cost" text={formatMoney(rec.estimatedCost)} />
          )}
          <Detail.Metadata.Separator />
          <Detail.Metadata.Label title="CPU Average" text={formatPercent(aggregate?.cpuAvgPct ?? rec.cpuAvgPct)} />
          <Detail.Metadata.Label title="CPU p95" text={formatPercent(aggregate?.cpuP95Pct ?? rec.cpuP95Pct)} />
          <Detail.Metadata.Label
            title="Memory Peak p95"
            text={formatPercent(aggregate?.memPeakP95Pct ?? rec.memPeakPct)}
          />
          <Detail.Metadata.Label title="Duration p50" text={formatDuration(aggregate?.durationP50Seconds)} />
          <Detail.Metadata.Label title="Duration p95" text={formatDuration(aggregate?.durationP95Seconds)} />
          <Detail.Metadata.Label title="OOM Events" text={formatCount(aggregate?.oomTotal ?? rec.oomEvents ?? 0)} />
        </Detail.Metadata>
      }
      actions={
        <ActionPanel>
          <Action.Push
            title="View Representative Runs"
            icon={Icon.LineChart}
            target={<RepresentativeRunsView org={org} rec={rec} period={period} />}
          />
          <Action.Push
            title="View Recent Runs"
            icon={Icon.List}
            target={<RecentRunsView org={org} rec={rec} period={period} />}
          />
          <Action.CopyToClipboard
            title="Copy Recommendation"
            content={copyableSummary(rec)}
            shortcut={{ modifiers: ["cmd"], key: "c" }}
          />
          <Action.CopyToClipboard title="Copy Job Name" content={rec.jobName} />
          {rec.currentRunner && <Action.CopyToClipboard title="Copy Runner Name" content={rec.currentRunner} />}
          {rec.recommendedRunner && (
            <Action.CopyToClipboard title="Copy Recommended Runner Name" content={rec.recommendedRunner} />
          )}
          <Action
            title="Refresh"
            icon={Icon.ArrowClockwise}
            shortcut={Keyboard.Shortcut.Common.Refresh}
            onAction={() => {
              aggregateResult.revalidate();
              catalogResult.revalidate();
            }}
          />
        </ActionPanel>
      }
    />
  );
}

const SAMPLE_AXES: { value: SampleAxis; label: string }[] = [
  { value: "duration", label: "Duration" },
  { value: "cpu_avg", label: "CPU Average" },
  { value: "mem_peak_pct", label: "Peak Memory" },
  { value: "billable_minutes", label: "Billable Minutes" },
  { value: "oom_events", label: "OOM Events" },
];

export function RepresentativeRunsView({
  org,
  rec,
  period,
}: {
  org: string;
  rec: RightsizeRecommendation;
  period: AnalysisPeriod;
}) {
  const [axis, setAxis] = useState<SampleAxis>("duration");
  const { data, isLoading, error, revalidate } = useCachedPromise(
    (
      orgSlug: string,
      sampleAxis: SampleAxis,
      repo: string | undefined,
      workflow: string | undefined,
      jobName: string,
      since: AnalysisPeriod,
    ) => sampleJobs({ org: orgSlug, axis: sampleAxis, repo, workflow, jobName, period: since }),
    [org, axis, rec.repo, rec.workflow, rec.jobName, period],
  );

  const axisLabel = SAMPLE_AXES.find((entry) => entry.value === axis)?.label ?? axis;

  function formatValue(value: number | undefined): string {
    if (value === undefined) return "—";
    if (axis === "duration") return formatDuration(value);
    if (axis === "cpu_avg" || axis === "mem_peak_pct") return formatPercent(value);
    return formatCount(value);
  }

  return (
    <List
      navigationTitle={`Representative Runs — ${rec.jobName}`}
      isLoading={isLoading}
      searchBarAccessory={
        <List.Dropdown tooltip="Sample Axis" value={axis} onChange={(value) => setAxis(value as SampleAxis)}>
          {SAMPLE_AXES.map((entry) => (
            <List.Dropdown.Item key={entry.value} title={entry.label} value={entry.value} />
          ))}
        </List.Dropdown>
      }
    >
      {error && <List.EmptyView icon={Icon.Warning} title="Couldn't load samples" description={error.message} />}
      {!error && (
        <List.Section title={`Representative Runs — ${axisLabel}`}>
          {data?.map((sample, index) => (
            <List.Item
              key={`${index}-${sample.percentile}`}
              icon={Icon.Gauge}
              title={sample.percentile.toUpperCase()}
              subtitle={sample.job?.jobName}
              accessories={[{ text: formatValue(sample.value) }]}
              actions={
                <ActionPanel>
                  {sample.job && (
                    <Action.Push
                      title="View Run Details"
                      icon={Icon.Eye}
                      target={<JobDetail org={org} job={sample.job} />}
                    />
                  )}
                  {sample.jobUrl && <Action.OpenInBrowser title="Open GitHub Job" url={sample.jobUrl} />}
                  <Action
                    title="Refresh"
                    icon={Icon.ArrowClockwise}
                    shortcut={Keyboard.Shortcut.Common.Refresh}
                    onAction={revalidate}
                  />
                </ActionPanel>
              }
            />
          ))}
        </List.Section>
      )}
      {!error && !isLoading && (data?.length ?? 0) === 0 && (
        <List.EmptyView icon={Icon.Gauge} title="No representative runs found" />
      )}
    </List>
  );
}

function RecentRunsView({ org, rec, period }: { org: string; rec: RightsizeRecommendation; period: AnalysisPeriod }) {
  const { data, isLoading, error, revalidate } = useCachedPromise(
    (orgSlug: string, repo: string | undefined, workflow: string | undefined, jobName: string, since: string) =>
      listJobs({ org: orgSlug, repo, workflow, jobName, since, limit: 50 }),
    [org, rec.repo, rec.workflow, rec.jobName, jobsSince(period)],
  );

  return (
    <List navigationTitle={`Recent Runs — ${rec.jobName}`} isLoading={isLoading}>
      {error && <List.EmptyView icon={Icon.Warning} title="Couldn't load runs" description={error.message} />}
      {!error &&
        data?.jobs.map((job) => (
          <JobListItem
            key={job.jobId}
            job={job}
            actions={
              <ActionPanel>
                <Action.Push title="View Details" icon={Icon.Eye} target={<JobDetail org={org} job={job} />} />
                <JobActions org={org} job={job} />
                <Action
                  title="Refresh"
                  icon={Icon.ArrowClockwise}
                  shortcut={Keyboard.Shortcut.Common.Refresh}
                  onAction={revalidate}
                />
              </ActionPanel>
            }
          />
        ))}
      {!error && !isLoading && (data?.jobs.length ?? 0) === 0 && (
        <List.EmptyView icon={Icon.List} title="No recent runs found" />
      )}
    </List>
  );
}
