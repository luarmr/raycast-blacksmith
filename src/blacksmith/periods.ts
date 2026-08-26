/**
 * Time-window compatibility between CLI command groups.
 *
 * Not every Blacksmith command accepts every relative window:
 * - `usage`:      24h, 7d, 30d, 90d
 * - `jobs list`:  24h, 7d, 14d, 30d
 * - `logs *`:     1h, 6h, 24h, 7d, 14d, 30d
 */

export type AnalysisPeriod = "24h" | "7d" | "30d" | "90d";
export type LogPeriod = "1h" | "6h" | "24h" | "7d" | "14d" | "30d";

export const ANALYSIS_PERIODS: { value: AnalysisPeriod; label: string }[] = [
  { value: "24h", label: "Last 24 hours" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
];

export const LOG_PERIODS: { value: LogPeriod; label: string }[] = [
  { value: "1h", label: "Last hour" },
  { value: "6h", label: "Last 6 hours" },
  { value: "24h", label: "Last 24 hours" },
  { value: "7d", label: "Last 7 days" },
  { value: "14d", label: "Last 14 days" },
  { value: "30d", label: "Last 30 days" },
];

export const DEFAULT_ANALYSIS_PERIOD: AnalysisPeriod = "30d";
export const DEFAULT_LOG_PERIOD: LogPeriod = "24h";

/** `usage` supports the full analysis-range set. */
export function usageSince(period: AnalysisPeriod): string {
  return period;
}

export function periodLabel(period: AnalysisPeriod): string {
  return ANALYSIS_PERIODS.find((entry) => entry.value === period)?.label ?? period;
}
