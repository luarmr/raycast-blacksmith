import { Action, ActionPanel, Icon, List, Keyboard } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { useState } from "react";
import { listJobs } from "./blacksmith/commands/jobs";
import { JobRun } from "./blacksmith/schemas/job";
import { JobActions, JobDetail } from "./components/JobDetail";
import { JobListItem } from "./components/JobListItem";
import { SetupGuard } from "./components/SetupView";
import { useSetup } from "./hooks/useSetup";

const PAGE_SIZE = 50;

const CONCLUSION_FILTERS: { value: string; label: string }[] = [
  { value: "all", label: "All Conclusions" },
  { value: "failure", label: "Failures" },
  { value: "success", label: "Successes" },
  { value: "cancelled", label: "Cancelled" },
  { value: "skipped", label: "Skipped" },
  { value: "timed_out", label: "Timed Out" },
];

const LOOKBACKS: { value: string; label: string }[] = [
  { value: "24h", label: "Last 24 hours" },
  { value: "7d", label: "Last 7 days" },
  { value: "14d", label: "Last 14 days" },
  { value: "30d", label: "Last 30 days" },
];

export default function CiJobsCommand() {
  const setup = useSetup();
  return <SetupGuard setup={setup}>{(org) => <CiJobs org={org} />}</SetupGuard>;
}

function CiJobs({ org }: { org: string }) {
  const [conclusion, setConclusion] = useState("all");
  const [lookback, setLookback] = useState("7d");

  const { data, isLoading, error, revalidate, pagination } = useCachedPromise(
    (orgSlug: string, conclusionFilter: string, since: string) =>
      async ({ cursor }: { page: number; cursor?: string }) => {
        const page = await listJobs({
          org: orgSlug,
          conclusion: conclusionFilter === "all" ? undefined : conclusionFilter,
          since,
          limit: PAGE_SIZE,
          cursor,
        });
        return { data: page.jobs, hasMore: Boolean(page.nextCursor), cursor: page.nextCursor };
      },
    [org, conclusion, lookback],
    { keepPreviousData: true },
  );

  const jobs: JobRun[] = data ?? [];

  const sharedActions = (
    <>
      <ActionPanel.Submenu title="Lookback Window" icon={Icon.Clock} shortcut={{ modifiers: ["cmd"], key: "f" }}>
        {LOOKBACKS.map((entry) => (
          <Action
            key={entry.value}
            title={entry.label}
            icon={lookback === entry.value ? Icon.Checkmark : Icon.Clock}
            onAction={() => setLookback(entry.value)}
          />
        ))}
      </ActionPanel.Submenu>
      <Action
        title="Refresh"
        icon={Icon.ArrowClockwise}
        shortcut={Keyboard.Shortcut.Common.Refresh}
        onAction={revalidate}
      />
    </>
  );

  const lookbackLabel = LOOKBACKS.find((entry) => entry.value === lookback)?.label ?? lookback;

  return (
    <List
      isLoading={isLoading}
      navigationTitle={`CI Jobs — ${lookbackLabel}`}
      searchBarPlaceholder="Search by repository, workflow, job, or runner"
      pagination={pagination}
      searchBarAccessory={
        <List.Dropdown tooltip="Conclusion" value={conclusion} onChange={setConclusion}>
          {CONCLUSION_FILTERS.map((entry) => (
            <List.Dropdown.Item key={entry.value} title={entry.label} value={entry.value} />
          ))}
        </List.Dropdown>
      }
    >
      {error && (
        <List.EmptyView
          icon={Icon.Warning}
          title="Couldn't load jobs"
          description={error.message}
          actions={<ActionPanel>{sharedActions}</ActionPanel>}
        />
      )}

      {!error &&
        jobs.map((job) => (
          <JobListItem
            key={job.jobId}
            job={job}
            actions={
              <ActionPanel>
                <Action.Push title="View Details" icon={Icon.Eye} target={<JobDetail org={org} job={job} />} />
                <JobActions org={org} job={job} />
                {sharedActions}
              </ActionPanel>
            }
          />
        ))}

      {!error && !isLoading && jobs.length === 0 && (
        <List.EmptyView
          icon={Icon.List}
          title={
            conclusion === "failure"
              ? `No failed CI jobs in the ${lookbackLabel.toLowerCase()}`
              : `No CI jobs in the ${lookbackLabel.toLowerCase()}`
          }
          description="Try a longer lookback window or a different conclusion filter."
          actions={<ActionPanel>{sharedActions}</ActionPanel>}
        />
      )}
    </List>
  );
}
