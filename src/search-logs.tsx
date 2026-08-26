import { Action, ActionPanel, Detail, Icon, LaunchProps, List } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { useState } from "react";
import { searchLogs } from "./blacksmith/commands/logs";
import { QuerySyntaxError } from "./blacksmith/errors";
import { DEFAULT_LOG_PERIOD, LOG_PERIODS, LogPeriod } from "./blacksmith/periods";
import { JobRun } from "./blacksmith/schemas/job";
import { LogCursor, LogMatch, sameCursor } from "./blacksmith/schemas/log";
import { ErrorTrendsView } from "./components/ErrorTrendsView";
import { JobActions } from "./components/JobDetail";
import { SetupGuard } from "./components/SetupView";
import { useSetup } from "./hooks/useSetup";

const PAGE_SIZE = 50;

const QUERY_EXAMPLES: { query: string; description: string }[] = [
  { query: '"connection refused"', description: "Exact phrase match" },
  { query: "level:error", description: "Only error-level lines" },
  { query: "repo:my-org/my-repo error", description: "Errors in one repository" },
  { query: "workflow:ci.yml AND timeout", description: "Boolean composition" },
  { query: 'step_name:"Run tests" -flaky', description: "Filter by step, exclude a term" },
  { query: "(error OR warn) AND db", description: "Grouping with parentheses" },
];

export default function SearchLogsCommand(props: LaunchProps<{ arguments: { query?: string } }>) {
  const setup = useSetup();
  return (
    <SetupGuard setup={setup}>
      {(org) => <SearchLogs org={org} initialQuery={props.arguments?.query ?? ""} />}
    </SetupGuard>
  );
}

function SearchLogs({ org, initialQuery }: { org: string; initialQuery: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [since, setSince] = useState<LogPeriod>(DEFAULT_LOG_PERIOD);
  const trimmedQuery = query.trim();

  const { data, isLoading, error, revalidate, pagination } = useCachedPromise(
    (orgSlug: string, searchQuery: string, window: LogPeriod) =>
      async ({ cursor }: { page: number; cursor?: LogCursor }) => {
        const page = await searchLogs({ org: orgSlug, query: searchQuery, since: window, limit: PAGE_SIZE, cursor });
        // Some CLI builds ignore the cursor flags and keep replying with the
        // first page. Stop paging rather than appending the same lines forever.
        const advanced = page.nextCursor !== undefined && !sameCursor(cursor, page.nextCursor);
        return { data: page.matches, hasMore: page.hasMore && advanced, cursor: page.nextCursor };
      },
    [org, trimmedQuery, since],
    { execute: trimmedQuery.length > 0, keepPreviousData: false },
  );

  const matches: LogMatch[] = trimmedQuery.length > 0 ? (data ?? []) : [];
  const sinceLabel = LOG_PERIODS.find((entry) => entry.value === since)?.label ?? since;

  const trendsAction = (
    <Action.Push
      title="View Error Trends"
      icon={Icon.BarChart}
      shortcut={{ modifiers: ["cmd", "shift"], key: "e" }}
      target={
        <ErrorTrendsView org={org} query={trimmedQuery.length > 0 ? trimmedQuery : "level:error"} initialSince="7d" />
      }
    />
  );

  return (
    <List
      isLoading={trimmedQuery.length > 0 && isLoading}
      navigationTitle={`Search CI Logs — ${sinceLabel}`}
      searchBarPlaceholder='Search logs, e.g. "connection refused" or level:error'
      searchText={query}
      onSearchTextChange={setQuery}
      throttle
      pagination={trimmedQuery.length > 0 ? pagination : undefined}
      searchBarAccessory={
        <List.Dropdown tooltip="Time Window" value={since} onChange={(value) => setSince(value as LogPeriod)}>
          {LOG_PERIODS.map((entry) => (
            <List.Dropdown.Item key={entry.value} title={entry.label} value={entry.value} />
          ))}
        </List.Dropdown>
      }
    >
      {trimmedQuery.length === 0 && (
        <>
          <List.Section title="Analysis">
            <List.Item
              icon={Icon.BarChart}
              title="Error Trends"
              subtitle="Time-bucketed error counts across all CI logs"
              actions={
                <ActionPanel>
                  <Action.Push
                    title="View Error Trends"
                    icon={Icon.BarChart}
                    target={<ErrorTrendsView org={org} query="level:error" initialSince="7d" />}
                  />
                </ActionPanel>
              }
            />
          </List.Section>
          <List.Section title="Query Examples">
            {QUERY_EXAMPLES.map((example) => (
              <List.Item
                key={example.query}
                icon={Icon.MagnifyingGlass}
                title={example.query}
                subtitle={example.description}
                actions={
                  <ActionPanel>
                    <Action title="Use This Query" icon={Icon.ArrowRight} onAction={() => setQuery(example.query)} />
                    {trendsAction}
                  </ActionPanel>
                }
              />
            ))}
          </List.Section>
        </>
      )}

      {trimmedQuery.length > 0 && error && (
        <List.EmptyView
          icon={error instanceof QuerySyntaxError ? Icon.QuestionMarkCircle : Icon.Warning}
          title={error instanceof QuerySyntaxError ? "Invalid query syntax" : "Search failed"}
          description={error.message}
          actions={
            <ActionPanel>
              <Action title="Retry" icon={Icon.ArrowClockwise} onAction={revalidate} />
            </ActionPanel>
          }
        />
      )}

      {trimmedQuery.length > 0 && !error && (
        <List.Section title="Matches">
          {matches.map((match, index) => (
            <LogMatchItem key={index} org={org} match={match} />
          ))}
        </List.Section>
      )}

      {trimmedQuery.length > 0 && !error && !isLoading && matches.length === 0 && (
        <List.EmptyView
          icon={Icon.MagnifyingGlass}
          title="No log matches found"
          description={`No matches for the ${sinceLabel.toLowerCase()}. Try a longer time window.`}
          actions={<ActionPanel>{trendsAction}</ActionPanel>}
        />
      )}
    </List>
  );
}

/** Build a minimal JobRun so job drill-down actions work from a log match. */
function jobFromMatch(match: LogMatch): JobRun | undefined {
  if (!match.jobId) return undefined;
  return {
    jobId: match.jobId,
    jobName: match.jobName ?? "CI Job",
    repo: match.repo,
    workflow: match.workflow,
    conclusion: "unknown",
    jobUrl: match.jobUrl,
    branch: match.branch,
  };
}

function LogMatchItem({ org, match }: { org: string; match: LogMatch }) {
  const job = jobFromMatch(match);
  const accessories: List.Item.Accessory[] = [];
  if (match.level) accessories.push({ tag: match.level });
  if (match.branch) accessories.push({ text: match.branch, tooltip: "Branch" });

  return (
    <List.Item
      icon={match.level?.toLowerCase() === "error" ? Icon.XMarkCircle : Icon.Paragraph}
      title={match.message.trim()}
      subtitle={[match.repo, match.jobName, match.stepName].filter(Boolean).join(" · ")}
      accessories={accessories}
      actions={
        <ActionPanel>
          <Action.Push title="View Match" icon={Icon.Eye} target={<LogMatchDetail org={org} match={match} />} />
          {job && <JobActions org={org} job={job} />}
          {/* A match can carry a job URL without the job id JobActions needs. */}
          {!job && match.jobUrl && <Action.OpenInBrowser title="Open GitHub Job" url={match.jobUrl} />}
          <Action.CopyToClipboard title="Copy Log Line" content={match.message} />
        </ActionPanel>
      }
    />
  );
}

function LogMatchDetail({ org, match }: { org: string; match: LogMatch }) {
  const job = jobFromMatch(match);
  const markdown = `\`\`\`\n${match.message}\n\`\`\``;

  return (
    <Detail
      navigationTitle={match.jobName ?? "Log Match"}
      markdown={markdown}
      metadata={
        <Detail.Metadata>
          {match.repo && <Detail.Metadata.Label title="Repository" text={match.repo} />}
          {match.workflow && <Detail.Metadata.Label title="Workflow" text={match.workflow} />}
          {match.jobName && <Detail.Metadata.Label title="Job" text={match.jobName} />}
          {match.stepName && <Detail.Metadata.Label title="Step" text={match.stepName} />}
          {match.branch && <Detail.Metadata.Label title="Branch" text={match.branch} />}
          {match.pr && <Detail.Metadata.Label title="Pull Request" text={`#${match.pr}`} />}
          {match.level && <Detail.Metadata.Label title="Level" text={match.level} />}
          {match.timestamp && <Detail.Metadata.Label title="Timestamp" text={match.timestamp} />}
        </Detail.Metadata>
      }
      actions={
        <ActionPanel>
          {job && <JobActions org={org} job={job} />}
          {!job && match.jobUrl && <Action.OpenInBrowser title="Open GitHub Job" url={match.jobUrl} />}
          <Action.CopyToClipboard title="Copy Log Line" content={match.message} />
        </ActionPanel>
      }
    />
  );
}
