import { Action, ActionPanel, Color, Icon, List, Keyboard } from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";
import { useMemo, useState } from "react";
import { getRightsizeRecommendations } from "./blacksmith/commands/jobs";
import { getUsage } from "./blacksmith/commands/usage";
import { AnalysisPeriod, ANALYSIS_PERIODS, DEFAULT_ANALYSIS_PERIOD, periodLabel } from "./blacksmith/periods";
import { RightsizeRecommendation } from "./blacksmith/schemas/rightsize";
import { CostOverviewView } from "./components/CostOverviewView";
import { RecommendationDetail, RepresentativeRunsView } from "./components/RecommendationDetail";
import { RecommendationListItem } from "./components/RecommendationListItem";
import { SetupGuard } from "./components/SetupView";
import { useSetup } from "./hooks/useSetup";
import { formatCount, formatMoney } from "./utils/format";

export default function OptimizeCiCommand() {
  const setup = useSetup();
  return <SetupGuard setup={setup}>{(org) => <OptimizeCi org={org} />}</SetupGuard>;
}

interface Buckets {
  savings: RightsizeRecommendation[];
  scaleUps: RightsizeRecommendation[];
  lowerConfidence: RightsizeRecommendation[];
  correctlySized: RightsizeRecommendation[];
}

function bucketRecommendations(recommendations: RightsizeRecommendation[]): Buckets {
  const buckets: Buckets = { savings: [], scaleUps: [], lowerConfidence: [], correctlySized: [] };
  for (const rec of recommendations) {
    switch (rec.direction) {
      case "scale_down":
        if (rec.confidence === "high" || rec.confidence === "medium") buckets.savings.push(rec);
        else buckets.lowerConfidence.push(rec);
        break;
      case "scale_up":
        buckets.scaleUps.push(rec);
        break;
      case "correctly_sized":
        buckets.correctlySized.push(rec);
        break;
      default:
        buckets.lowerConfidence.push(rec);
    }
  }
  const bySavings = (a: RightsizeRecommendation, b: RightsizeRecommendation) =>
    (b.estimatedMonthlySavings ?? 0) - (a.estimatedMonthlySavings ?? 0);
  buckets.savings.sort(bySavings);
  buckets.lowerConfidence.sort(bySavings);
  return buckets;
}

function OptimizeCi({ org }: { org: string }) {
  const [period, setPeriod] = useState<AnalysisPeriod>(DEFAULT_ANALYSIS_PERIOD);
  const [repo, setRepo] = useState<string | undefined>(undefined);

  const rightsizeResult = useCachedPromise(
    (orgSlug: string, since: AnalysisPeriod, repoFilter: string | undefined) =>
      getRightsizeRecommendations({ org: orgSlug, period: since, repo: repoFilter }),
    [org, period, repo],
    { keepPreviousData: true },
  );

  const usageResult = useCachedPromise(
    (orgSlug: string, since: AnalysisPeriod, repoFilter: string | undefined) =>
      getUsage({ org: orgSlug, period: since, repo: repoFilter }),
    [org, period, repo],
    { keepPreviousData: true },
  );

  const recommendations = rightsizeResult.data ?? [];
  const buckets = useMemo(() => bucketRecommendations(recommendations), [recommendations]);

  const totalPotentialSavings = useMemo(() => {
    const values = [...buckets.savings, ...buckets.lowerConfidence]
      .map((rec) => rec.estimatedMonthlySavings)
      .filter((value): value is number => value !== undefined);
    return values.length > 0 ? values.reduce((sum, value) => sum + value, 0) : undefined;
  }, [buckets]);

  const repos = useMemo(() => {
    const set = new Set<string>();
    for (const rec of recommendations) if (rec.repo) set.add(rec.repo);
    return [...set].sort();
  }, [recommendations]);

  const error = rightsizeResult.error;
  const isLoading = rightsizeResult.isLoading || usageResult.isLoading;

  function refresh() {
    rightsizeResult.revalidate();
    usageResult.revalidate();
  }

  const filterActions = (
    <>
      <Action.Push
        title="View Cost Overview"
        icon={Icon.BankNote}
        shortcut={Keyboard.Shortcut.Common.OpenWith}
        target={<CostOverviewView org={org} initialPeriod={period} />}
      />
      <ActionPanel.Submenu title="Filter by Repository" icon={Icon.Folder} shortcut={{ modifiers: ["cmd"], key: "f" }}>
        <Action
          title="All Repositories"
          icon={repo === undefined ? Icon.Checkmark : Icon.Folder}
          onAction={() => setRepo(undefined)}
        />
        {repos.map((repository) => (
          <Action
            key={repository}
            title={repository}
            icon={repo === repository ? Icon.Checkmark : Icon.Folder}
            onAction={() => setRepo(repository)}
          />
        ))}
      </ActionPanel.Submenu>
      <Action
        title="Refresh"
        icon={Icon.ArrowClockwise}
        shortcut={Keyboard.Shortcut.Common.Refresh}
        onAction={refresh}
      />
    </>
  );

  function recommendationActions(rec: RightsizeRecommendation) {
    return (
      <ActionPanel>
        <Action.Push
          title="View Details"
          icon={Icon.Eye}
          target={<RecommendationDetail org={org} rec={rec} period={period} />}
        />
        <Action.Push
          title="View Representative Runs"
          icon={Icon.LineChart}
          target={<RepresentativeRunsView org={org} rec={rec} period={period} />}
        />
        <Action.CopyToClipboard title="Copy Job Name" content={rec.jobName} />
        {filterActions}
      </ActionPanel>
    );
  }

  return (
    <List
      isLoading={isLoading}
      navigationTitle={`Optimize CI — ${periodLabel(period)}`}
      searchBarPlaceholder={repo ? `Search recommendations in ${repo}` : "Search recommendations"}
      searchBarAccessory={
        <List.Dropdown
          tooltip="Analysis Period"
          value={period}
          onChange={(value) => setPeriod(value as AnalysisPeriod)}
        >
          {ANALYSIS_PERIODS.map((entry) => (
            <List.Dropdown.Item key={entry.value} title={entry.label} value={entry.value} />
          ))}
        </List.Dropdown>
      }
    >
      {error && (
        <List.EmptyView
          icon={Icon.Warning}
          title="Couldn't load recommendations"
          description={error.message}
          actions={<ActionPanel>{filterActions}</ActionPanel>}
        />
      )}

      {!error && !isLoading && recommendations.length === 0 && (
        <List.EmptyView
          icon={Icon.CheckCircle}
          title="No right-sizing recommendations found"
          description={`Blacksmith found nothing to optimize${repo ? ` in ${repo}` : ""} over the ${periodLabel(period).toLowerCase()}.`}
          actions={<ActionPanel>{filterActions}</ActionPanel>}
        />
      )}

      {!error && recommendations.length > 0 && (
        <>
          <List.Section title="Summary">
            <List.Item
              icon={{ source: Icon.BankNote, tintColor: Color.Green }}
              title="Potential Savings"
              subtitle={totalPotentialSavings !== undefined ? `${formatMoney(totalPotentialSavings)} / month` : "—"}
              accessories={[
                ...(usageResult.data?.totals.estimatedCost !== undefined
                  ? [
                      {
                        text: `Spend ${formatMoney(usageResult.data.totals.estimatedCost)}`,
                        tooltip: "Estimated cost for the selected period",
                      },
                    ]
                  : []),
                ...(usageResult.data?.totals.billableMinutes !== undefined
                  ? [{ text: `${formatCount(usageResult.data.totals.billableMinutes)} billable min` }]
                  : []),
              ]}
              actions={<ActionPanel>{filterActions}</ActionPanel>}
            />
          </List.Section>

          {buckets.savings.length > 0 && (
            <List.Section title="Recommended Savings" subtitle={`${buckets.savings.length}`}>
              {buckets.savings.map((rec, index) => (
                <RecommendationListItem key={`savings-${index}`} rec={rec} actions={recommendationActions(rec)} />
              ))}
            </List.Section>
          )}

          {buckets.scaleUps.length > 0 && (
            <List.Section title="Performance Risks" subtitle={`${buckets.scaleUps.length}`}>
              {buckets.scaleUps.map((rec, index) => (
                <RecommendationListItem key={`scaleup-${index}`} rec={rec} actions={recommendationActions(rec)} />
              ))}
            </List.Section>
          )}

          {buckets.lowerConfidence.length > 0 && (
            <List.Section title="Potential Savings — Lower Confidence" subtitle={`${buckets.lowerConfidence.length}`}>
              {buckets.lowerConfidence.map((rec, index) => (
                <RecommendationListItem key={`lower-${index}`} rec={rec} actions={recommendationActions(rec)} />
              ))}
            </List.Section>
          )}

          {buckets.correctlySized.length > 0 && (
            <List.Section title="Correctly Sized" subtitle={`${buckets.correctlySized.length}`}>
              {buckets.correctlySized.map((rec, index) => (
                <RecommendationListItem key={`ok-${index}`} rec={rec} actions={recommendationActions(rec)} />
              ))}
            </List.Section>
          )}
        </>
      )}
    </List>
  );
}
