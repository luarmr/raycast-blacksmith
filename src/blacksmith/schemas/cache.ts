import { Json, num, payloadArray, str } from "./common";

export interface CacheEntry {
  key: string;
  /** "actions" or "bazel" */
  type: string;
  version?: string;
  sizeMb?: number;
  architecture?: string;
  scope?: string;
  transparent?: boolean;
  lastUsedAt?: string;
}

function sizeMbFrom(raw: Json): number | undefined {
  const mb = num(raw, ["size_mb", "sizeMb"]);
  if (mb !== undefined) return mb;
  const bytes = num(raw, ["size_bytes", "sizeBytes", "size"]);
  return bytes !== undefined ? bytes / (1024 * 1024) : undefined;
}

export function normalizeCacheEntries(root: unknown): CacheEntry[] {
  return payloadArray(root, ["entries", "caches", "results", "items", "data"])
    .map((raw: Json): CacheEntry | undefined => {
      const key = str(raw, ["key", "cache_key", "name"]);
      if (!key) return undefined;
      return {
        key,
        type: str(raw, ["type", "cache_type"]) ?? "actions",
        version: str(raw, ["version"]),
        sizeMb: sizeMbFrom(raw),
        architecture: str(raw, ["arch", "architecture"]),
        scope: str(raw, ["scope", "branch_scope"]),
        transparent:
          typeof raw["transparent"] === "boolean"
            ? (raw["transparent"] as boolean)
            : typeof raw["transparent_cache"] === "boolean"
              ? (raw["transparent_cache"] as boolean)
              : undefined,
        lastUsedAt: str(raw, ["last_used_at", "lastUsedAt", "last_used"]),
      };
    })
    .filter((entry): entry is CacheEntry => entry !== undefined);
}

export interface StickyDisk {
  key: string;
  type?: string;
  sizeMb?: number;
  architecture?: string;
  region?: string;
  lastUsedAt?: string;
}

export function normalizeStickyDisks(root: unknown): StickyDisk[] {
  return payloadArray(root, ["disks", "sticky_disks", "stickydisks", "results", "items", "data"])
    .map((raw: Json): StickyDisk | undefined => {
      const key = str(raw, ["key", "name"]);
      if (!key) return undefined;
      return {
        key,
        type: str(raw, ["type", "disk_type"]),
        sizeMb: sizeMbFrom(raw),
        architecture: str(raw, ["arch", "architecture"]),
        region: str(raw, ["region"]),
        lastUsedAt: str(raw, ["last_used_at", "lastUsedAt", "last_used"]),
      };
    })
    .filter((disk): disk is StickyDisk => disk !== undefined);
}
