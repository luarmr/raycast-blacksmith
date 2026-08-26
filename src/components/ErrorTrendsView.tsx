import { Action, ActionPanel, Color, Icon, List, Keyboard } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { useState } from "react";
import { histogramLogs } from "../blacksmith/commands/logs";
import { LOG_PERIODS, LogPeriod } from "../blacksmith/periods";
import { detectSpike, HistogramBucket } from "../blacksmith/schemas/histogram";
import { formatCount } from "../utils/format";

function bucketLabel(start: string): string {
  const time = Date.parse(start);
  if (!Number.isFinite(time)) return start;
  const date = new Date(time);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  // Sub-daily buckets keep the time; daily buckets show the weekday.
  const sameDayBuckets = date.getHours() !== 0 || date.getMinutes() !== 0;
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
    ...(sameDayBuckets ? { hour: "numeric", minute: "2-digit" } : {}),
  });
}

/**
 * Time-bucketed error counts from `blacksmith logs histogram` — a first pass
 * for spotting elevated-error windows before drilling into log search.
 */
export function ErrorTrendsView({
  org,
  query,
  initialSince,
}: {
  org: string;
  /** Blacksmith query to bucket, e.g. "level:error". */
  query: string;
  initialSince?: LogPeriod;
}) {
  const [since, setSince] = useState<LogPeriod>(initialSince ?? "7d");

  const { data, isLoading, error, revalidate } = useCachedPromise(
    (orgSlug: string, bucketQuery: string, window: LogPeriod) =>
      histogramLogs({ org: orgSlug, query: bucketQuery, since: window }),
    [org, query, since],
  );

  const buckets: HistogramBucket[] = [...(data ?? [])].sort((a, b) => b.start.localeCompare(a.start));
  const spike = detectSpike(data ?? []);
  const maxTotal = Math.max(1, ...buckets.map((bucket) => bucket.total));

  return (
    <List
      navigationTitle={`Error Trends — ${query}`}
      isLoading={isLoading}
      searchBarAccessory={
        <List.Dropdown tooltip="Time Window" value={since} onChange={(value) => setSince(value as LogPeriod)}>
          {LOG_PERIODS.map((entry) => (
            <List.Dropdown.Item key={entry.value} title={entry.label} value={entry.value} />
          ))}
        </List.Dropdown>
      }
    >
      {error && (
        <List.EmptyView
          icon={Icon.Warning}
          title="Couldn't load histogram"
          description={error.message}
          actions={
            <ActionPanel>
              <Action title="Retry" icon={Icon.ArrowClockwise} onAction={revalidate} />
            </ActionPanel>
          }
        />
      )}

      {!error && spike && (
        <List.Section title="Alert">
          <List.Item
            icon={{ source: Icon.ExclamationMark, tintColor: Color.Red }}
            title="Error spike detected"
            subtitle="The most recent bucket is well above the preceding average"
          />
        </List.Section>
      )}

      {!error && buckets.length > 0 && (
        <List.Section title={`Matches for "${query}"`}>
          {buckets.map((bucket) => {
            const bar = "█".repeat(Math.max(1, Math.round((bucket.total / maxTotal) * 20)));
            const levelBreakdown = Object.entries(bucket.counts)
              .filter(([, count]) => count > 0)
              .map(([level, count]) => `${level}: ${formatCount(count)}`)
              .join(" · ");
            return (
              <List.Item
                key={bucket.start}
                icon={
                  bucket.total === maxTotal && spike ? { source: Icon.ArrowUp, tintColor: Color.Red } : Icon.BarChart
                }
                title={bucketLabel(bucket.start)}
                subtitle={bar}
                accessories={[{ text: formatCount(bucket.total), tooltip: levelBreakdown || undefined }]}
                actions={
                  <ActionPanel>
                    <Action.CopyToClipboard title="Copy Query" content={query} />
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
          })}
        </List.Section>
      )}

      {!error && !isLoading && buckets.length === 0 && (
        <List.EmptyView
          icon={Icon.BarChart}
          title="No log activity found"
          description={`No matches for "${query}" in the selected window.`}
        />
      )}
    </List>
  );
}
