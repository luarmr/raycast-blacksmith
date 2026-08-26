import { Action, ActionPanel, Color, Icon, List, Keyboard } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { useState } from "react";
import { getStorageUsage, getUsage } from "../blacksmith/commands/usage";
import { AnalysisPeriod, ANALYSIS_PERIODS, periodLabel } from "../blacksmith/periods";
import { formatCount, formatMoney, formatSizeMb } from "../utils/format";

const DIMENSIONS: { value: string; label: string }[] = [
  { value: "repo", label: "By Repository" },
  { value: "workflow", label: "By Workflow" },
  { value: "job", label: "By Job" },
  { value: "runner_type", label: "By Runner Type" },
  { value: "day", label: "By Day" },
];

/**
 * High-level CI spend: totals, the most expensive slices along a chosen
 * dimension, and sticky disk storage costs.
 */
export function CostOverviewView({ org, initialPeriod }: { org: string; initialPeriod: AnalysisPeriod }) {
  const [period, setPeriod] = useState<AnalysisPeriod>(initialPeriod);
  const [dimension, setDimension] = useState("repo");

  const usageResult = useCachedPromise(
    (orgSlug: string, since: AnalysisPeriod, breakdownBy: string) =>
      getUsage({ org: orgSlug, period: since, breakdownBy }),
    [org, period, dimension],
    { keepPreviousData: true },
  );
  const storageResult = useCachedPromise(
    (orgSlug: string, since: AnalysisPeriod) => getStorageUsage({ org: orgSlug, period: since, breakdownBy: "repo" }),
    [org, period],
    { keepPreviousData: true },
  );

  const usage = usageResult.data;
  const storage = storageResult.data;
  const error = usageResult.error;

  const breakdown = [...(usage?.breakdown ?? [])].sort((a, b) => (b.estimatedCost ?? 0) - (a.estimatedCost ?? 0));
  const dimensionLabel = DIMENSIONS.find((entry) => entry.value === dimension)?.label ?? dimension;

  function refresh() {
    usageResult.revalidate();
    storageResult.revalidate();
  }

  const sharedActions = (
    <ActionPanel>
      <ActionPanel.Submenu title="Analysis Period" icon={Icon.Clock} shortcut={{ modifiers: ["cmd"], key: "f" }}>
        {ANALYSIS_PERIODS.map((entry) => (
          <Action
            key={entry.value}
            title={entry.label}
            icon={period === entry.value ? Icon.Checkmark : Icon.Clock}
            onAction={() => setPeriod(entry.value)}
          />
        ))}
      </ActionPanel.Submenu>
      <Action
        title="Refresh"
        icon={Icon.ArrowClockwise}
        shortcut={Keyboard.Shortcut.Common.Refresh}
        onAction={refresh}
      />
    </ActionPanel>
  );

  return (
    <List
      navigationTitle={`CI Spend — ${periodLabel(period)}`}
      isLoading={usageResult.isLoading || storageResult.isLoading}
      searchBarAccessory={
        <List.Dropdown tooltip="Breakdown" value={dimension} onChange={setDimension}>
          {DIMENSIONS.map((entry) => (
            <List.Dropdown.Item key={entry.value} title={entry.label} value={entry.value} />
          ))}
        </List.Dropdown>
      }
    >
      {error && (
        <List.EmptyView
          icon={Icon.Warning}
          title="Couldn't load usage"
          description={error.message}
          actions={sharedActions}
        />
      )}

      {!error && usage && (
        <List.Section title={`Totals — ${periodLabel(period)}`}>
          <List.Item
            icon={{ source: Icon.BankNote, tintColor: Color.Green }}
            title="Estimated Cost"
            subtitle={formatMoney(usage.totals.estimatedCost)}
            actions={sharedActions}
          />
          <List.Item
            icon={Icon.Clock}
            title="Minutes"
            subtitle={`${formatCount(usage.totals.billableMinutes)} billable · ${formatCount(usage.totals.runtimeMinutes)} runtime`}
            actions={sharedActions}
          />
          <List.Item
            icon={Icon.Hammer}
            title="Jobs"
            subtitle={formatCount(usage.totals.jobs)}
            actions={sharedActions}
          />
        </List.Section>
      )}

      {!error && breakdown.length > 0 && (
        <List.Section title={`Most Expensive — ${dimensionLabel.replace("By ", "")}`}>
          {breakdown.map((row) => (
            <List.Item
              key={row.key}
              icon={Icon.Coins}
              title={row.key}
              accessories={[
                ...(row.billableMinutes !== undefined ? [{ text: `${formatCount(row.billableMinutes)} min` }] : []),
                { text: formatMoney(row.estimatedCost), tooltip: "Estimated cost" },
              ]}
              actions={sharedActions}
            />
          ))}
        </List.Section>
      )}

      {!error && storage && (storage.totals.currentGb !== undefined || storage.breakdown.length > 0) && (
        <List.Section title="Sticky Disk Storage">
          <List.Item
            icon={Icon.HardDrive}
            title="Storage"
            subtitle={`${storage.totals.currentGb !== undefined ? `${Number(storage.totals.currentGb.toFixed(1))} GB current` : "—"} · ${
              storage.totals.peakGb !== undefined ? `${Number(storage.totals.peakGb.toFixed(1))} GB peak` : "—"
            }`}
            accessories={[{ text: formatMoney(storage.totals.estimatedCost), tooltip: "Estimated storage cost" }]}
            actions={sharedActions}
          />
          {storage.breakdown.map((row) => (
            <List.Item
              key={row.key}
              icon={Icon.HardDrive}
              title={row.key}
              accessories={[
                ...(row.currentGb !== undefined ? [{ text: formatSizeMb(row.currentGb * 1024) }] : []),
                { text: formatMoney(row.estimatedCost), tooltip: "Estimated storage cost" },
              ]}
              actions={sharedActions}
            />
          ))}
        </List.Section>
      )}
    </List>
  );
}
