import { Action, ActionPanel, Detail, Icon, List, Keyboard } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { getJobLogs, getJobStats, getJobSteps, getJobTests } from "../blacksmith/commands/jobs";
import { JobRun } from "../blacksmith/schemas/job";
import { formatDuration, formatMemory, formatPercent } from "../utils/format";
import { conclusionLabel } from "./JobListItem";

/** Shared actions for anything that references a job. */
export function JobActions({ org, job }: { org: string; job: JobRun }) {
  return (
    <>
      {job.jobUrl && <Action.OpenInBrowser title="Open GitHub Job" url={job.jobUrl} />}
      <Action.Push
        title="View Logs"
        icon={Icon.Paragraph}
        shortcut={{ modifiers: ["cmd", "shift"], key: "l" }}
        target={<JobLogsView org={org} job={job} />}
      />
      <Action.Push
        title="View Steps"
        icon={Icon.List}
        shortcut={Keyboard.Shortcut.Common.Duplicate}
        target={<JobStepsView org={org} job={job} />}
      />
      <Action.Push
        title="View Performance"
        icon={Icon.LineChart}
        shortcut={{ modifiers: ["cmd", "shift"], key: "p" }}
        target={<JobStatsView org={org} job={job} />}
      />
      <Action.Push
        title="View Slow Tests"
        icon={Icon.Stopwatch}
        shortcut={{ modifiers: ["cmd", "shift"], key: "t" }}
        target={<JobTestsView org={org} job={job} />}
      />
      <Action.CopyToClipboard title="Copy Job Name" content={job.jobName} />
      {job.jobUrl && <Action.CopyToClipboard title="Copy GitHub URL" content={job.jobUrl} />}
    </>
  );
}

export function JobDetail({ org, job }: { org: string; job: JobRun }) {
  const markdown = `# ${job.jobName}\n\n${job.workflow ?? ""}\n\nUse the actions to open the GitHub job, or inspect logs, steps, performance, and tests.`;

  return (
    <Detail
      navigationTitle={job.jobName}
      markdown={markdown}
      metadata={
        <Detail.Metadata>
          <Detail.Metadata.Label title="Status" text={conclusionLabel(job.conclusion)} />
          {job.repo && <Detail.Metadata.Label title="Repository" text={job.repo} />}
          {job.workflow && <Detail.Metadata.Label title="Workflow" text={job.workflow} />}
          {job.runnerLabel && <Detail.Metadata.Label title="Runner" text={job.runnerLabel} />}
          <Detail.Metadata.Label title="Duration" text={formatDuration(job.durationSeconds)} />
          {job.billableMinutes !== undefined && (
            <Detail.Metadata.Label title="Billable Minutes" text={String(job.billableMinutes)} />
          )}
          {job.branch && <Detail.Metadata.Label title="Branch" text={job.branch} />}
          <Detail.Metadata.Separator />
          <Detail.Metadata.Label title="GitHub Job" text={`#${job.jobId}`} />
        </Detail.Metadata>
      }
      actions={
        <ActionPanel>
          <JobActions org={org} job={job} />
        </ActionPanel>
      }
    />
  );
}

const MAX_LOG_CHARS = 60_000;

export function JobLogsView({ org, job }: { org: string; job: JobRun }) {
  const { data, isLoading, error, revalidate } = useCachedPromise(
    (orgSlug: string, jobId: string) => getJobLogs({ org: orgSlug, jobId }),
    [org, job.jobId],
  );

  let markdown: string;
  if (error) {
    markdown = `**Couldn't load logs**\n\n${error.message}`;
  } else if (data === undefined) {
    markdown = "Loading logs…";
  } else if (data.trim() === "") {
    markdown = "_No log output for this job._";
  } else {
    // Keep the tail — failures live at the end.
    const truncated = data.length > MAX_LOG_CHARS;
    const text = truncated ? data.slice(-MAX_LOG_CHARS) : data;
    markdown = `${truncated ? "_Showing the last portion of the logs. Copy or open GitHub for the full output._\n\n" : ""}\`\`\`\n${text}\n\`\`\``;
  }

  return (
    <Detail
      navigationTitle={`Logs — ${job.jobName}`}
      isLoading={isLoading}
      markdown={markdown}
      actions={
        <ActionPanel>
          {data && <Action.CopyToClipboard title="Copy Logs" content={data} />}
          {job.jobUrl && <Action.OpenInBrowser title="Open GitHub Job" url={job.jobUrl} />}
          <Action
            title="Refresh"
            icon={Icon.ArrowClockwise}
            shortcut={Keyboard.Shortcut.Common.Refresh}
            onAction={revalidate}
          />
        </ActionPanel>
      }
    />
  );
}

export function JobStepsView({ org, job }: { org: string; job: JobRun }) {
  const { data, isLoading, error, revalidate } = useCachedPromise(getJobSteps, [org, job.jobId]);

  return (
    <List navigationTitle={`Steps — ${job.jobName}`} isLoading={isLoading}>
      {error && <List.EmptyView icon={Icon.Warning} title="Couldn't load steps" description={error.message} />}
      {!error &&
        data?.map((step, index) => (
          <List.Item
            key={`${index}-${step.name}`}
            icon={Icon.Dot}
            title={step.name}
            subtitle={step.status}
            accessories={[
              ...(step.lineCount !== undefined ? [{ text: `${step.lineCount} lines` }] : []),
              { text: formatDuration(step.durationSeconds) },
            ]}
            actions={
              <ActionPanel>
                <Action.Push
                  title="View Step Logs"
                  icon={Icon.Paragraph}
                  target={<JobStepLogsView org={org} job={job} step={step.name} />}
                />
                <Action.CopyToClipboard title="Copy Step Name" content={step.name} />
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
      {!error && !isLoading && data?.length === 0 && (
        <List.EmptyView icon={Icon.List} title="No steps reported for this job" />
      )}
    </List>
  );
}

function JobStepLogsView({ org, job, step }: { org: string; job: JobRun; step: string }) {
  const { data, isLoading, error } = useCachedPromise(
    (orgSlug: string, jobId: string, stepName: string) => getJobLogs({ org: orgSlug, jobId, step: stepName }),
    [org, job.jobId, step],
  );

  const markdown = error
    ? `**Couldn't load step logs**\n\n${error.message}`
    : data === undefined
      ? "Loading logs…"
      : data.trim() === ""
        ? "_No log output for this step._"
        : `\`\`\`\n${data.length > MAX_LOG_CHARS ? data.slice(-MAX_LOG_CHARS) : data}\n\`\`\``;

  return (
    <Detail
      navigationTitle={`${step} — ${job.jobName}`}
      isLoading={isLoading}
      markdown={markdown}
      actions={<ActionPanel>{data && <Action.CopyToClipboard title="Copy Logs" content={data} />}</ActionPanel>}
    />
  );
}

export function JobStatsView({ org, job }: { org: string; job: JobRun }) {
  const { data, isLoading, error, revalidate } = useCachedPromise(getJobStats, [org, job.jobId]);

  const markdown = error ? `**Couldn't load performance data**\n\n${error.message}` : `# Performance\n\n${job.jobName}`;

  return (
    <Detail
      navigationTitle={`Performance — ${job.jobName}`}
      isLoading={isLoading}
      markdown={markdown}
      metadata={
        !error && data ? (
          <Detail.Metadata>
            <Detail.Metadata.Label title="CPU Average" text={formatPercent(data.cpuAvgPct)} />
            <Detail.Metadata.Label title="CPU p50" text={formatPercent(data.cpuP50Pct)} />
            <Detail.Metadata.Label title="CPU p90" text={formatPercent(data.cpuP90Pct)} />
            <Detail.Metadata.Label title="CPU p95" text={formatPercent(data.cpuP95Pct)} />
            <Detail.Metadata.Label title="CPU p99" text={formatPercent(data.cpuP99Pct)} />
            <Detail.Metadata.Separator />
            <Detail.Metadata.Label
              title="Memory Peak"
              text={
                data.memPeakGb !== undefined
                  ? formatMemory(data.memPeakGb)
                  : data.memPeakPct !== undefined
                    ? formatPercent(data.memPeakPct)
                    : "—"
              }
            />
            {data.memAvgPct !== undefined && (
              <Detail.Metadata.Label title="Memory Average" text={formatPercent(data.memAvgPct)} />
            )}
            <Detail.Metadata.Separator />
            <Detail.Metadata.Label
              title="OOM Events"
              text={data.oomEventCount !== undefined ? String(data.oomEventCount) : "—"}
            />
          </Detail.Metadata>
        ) : undefined
      }
      actions={
        <ActionPanel>
          {job.jobUrl && <Action.OpenInBrowser title="Open GitHub Job" url={job.jobUrl} />}
          <Action
            title="Refresh"
            icon={Icon.ArrowClockwise}
            shortcut={Keyboard.Shortcut.Common.Refresh}
            onAction={revalidate}
          />
        </ActionPanel>
      }
    />
  );
}

export function JobTestsView({ org, job }: { org: string; job: JobRun }) {
  const { data, isLoading, error, revalidate } = useCachedPromise(getJobTests, [org, job.jobId]);

  return (
    <List navigationTitle={`Slow Tests — ${job.jobName}`} isLoading={isLoading}>
      {error && <List.EmptyView icon={Icon.Warning} title="Couldn't load tests" description={error.message} />}
      {!error &&
        data?.map((test, index) => (
          <List.Item
            key={`${index}-${test.name}`}
            icon={test.status?.toLowerCase().includes("fail") ? Icon.XMarkCircle : Icon.Stopwatch}
            title={test.name}
            subtitle={test.suite}
            accessories={[{ text: formatDuration(test.durationSeconds) }]}
            actions={
              <ActionPanel>
                <Action.CopyToClipboard title="Copy Test Name" content={test.name} />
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
      {!error && !isLoading && data?.length === 0 && (
        <List.EmptyView
          icon={Icon.Stopwatch}
          title="No structured test timings"
          description="Blacksmith didn't find structured test output for this job."
        />
      )}
    </List>
  );
}
