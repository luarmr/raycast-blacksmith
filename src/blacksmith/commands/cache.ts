import { flagsToArgs, runBlacksmith } from "../client";
import { CacheEntry, normalizeCacheEntries, normalizeStickyDisks, StickyDisk } from "../schemas/cache";

/**
 * Read-only cache inspection. The CLI also exposes `cache delete`/`cache clear`
 * and `stickydisk delete`, but the extension deliberately does not wrap them —
 * V1 stays read-only.
 *
 * Note: unlike jobs/logs, these endpoints use page-based (--page/--per-page)
 * pagination rather than cursors.
 */

export interface CacheListParams {
  org: string;
  repo: string;
  search?: string;
  page?: number;
  perPage?: number;
}

export async function listCacheEntries(params: CacheListParams): Promise<CacheEntry[]> {
  const args = [
    "cache",
    "list",
    ...flagsToArgs({
      repo: params.repo,
      search: params.search,
      page: params.page,
      "per-page": params.perPage,
    }),
  ];
  const root = await runBlacksmith(args, { org: params.org });
  return normalizeCacheEntries(root);
}

export async function listStickyDisks(params: CacheListParams): Promise<StickyDisk[]> {
  const args = [
    "stickydisk",
    "list",
    ...flagsToArgs({
      repo: params.repo,
      search: params.search,
      page: params.page,
      "per-page": params.perPage,
    }),
  ];
  const root = await runBlacksmith(args, { org: params.org });
  return normalizeStickyDisks(root);
}
