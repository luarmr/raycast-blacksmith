import { flagsToArgs, runBlacksmith } from "../client";
import { LogPeriod } from "../periods";
import { HistogramBucket, normalizeHistogram } from "../schemas/histogram";
import { LogSearchPage, normalizeLogSearch } from "../schemas/log";

export interface LogSearchParams {
  org: string;
  /** Raw Blacksmith query syntax — passed through unchanged. */
  query: string;
  since: LogPeriod;
  limit?: number;
  cursor?: string;
}

export async function searchLogs(params: LogSearchParams): Promise<LogSearchPage> {
  const args = [
    "logs",
    "search",
    ...flagsToArgs({
      query: params.query,
      since: params.since,
      limit: params.limit,
      cursor: params.cursor,
    }),
  ];
  const root = await runBlacksmith(args, { org: params.org });
  return normalizeLogSearch(root);
}

export interface LogHistogramParams {
  org: string;
  /** Raw Blacksmith query syntax, e.g. `level:error`. */
  query: string;
  since: LogPeriod;
}

export async function histogramLogs(params: LogHistogramParams): Promise<HistogramBucket[]> {
  const args = [
    "logs",
    "histogram",
    ...flagsToArgs({
      query: params.query,
      since: params.since,
    }),
  ];
  const root = await runBlacksmith(args, { org: params.org });
  return normalizeHistogram(root);
}
