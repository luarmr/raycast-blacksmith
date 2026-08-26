import { flagsToArgs, runBlacksmith } from "../client";
import { LogPeriod } from "../periods";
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
