import { describe, expect, it } from "vitest";
import cacheListFixture from "../fixtures/cache-list.json";
import histogramFixture from "../fixtures/logs-histogram.json";
import stickyDiskFixture from "../fixtures/stickydisk-list.json";
import storageFixture from "../fixtures/usage-storage.json";
import { normalizeCacheEntries, normalizeStickyDisks } from "../schemas/cache";
import { pageInfo } from "../schemas/common";
import { detectSpike, normalizeHistogram } from "../schemas/histogram";
import { normalizeStorage } from "../schemas/storage";

describe("normalizeHistogram", () => {
  it("normalizes buckets with `_count`-suffixed levels and a log_count total", () => {
    const buckets = normalizeHistogram(histogramFixture);
    expect(buckets).toHaveLength(4);
    expect(buckets[0]).toEqual({
      start: "2026-08-19T00:00:00Z",
      counts: { error: 39, warn: 120, info: 8400, debug: 0 },
      total: 8559,
    });
  });

  it("accepts a nested counts object", () => {
    const buckets = normalizeHistogram([
      { start: "2026-08-22T00:00:00Z", counts: { error: 39, warn: 120 }, total: 159 },
    ]);
    expect(buckets[0]).toEqual({ start: "2026-08-22T00:00:00Z", counts: { error: 39, warn: 120 }, total: 159 });
  });

  it("accepts a flat level-count shape and sums the total", () => {
    const buckets = normalizeHistogram([{ day: "2026-08-22", error: 12, warn: 3 }]);
    expect(buckets[0]).toEqual({ start: "2026-08-22", counts: { error: 12, warn: 3 }, total: 15 });
  });
});

describe("detectSpike", () => {
  it("flags the latest bucket when it dwarfs the earlier average", () => {
    expect(detectSpike(normalizeHistogram(histogramFixture))).toBe(true);
  });

  it("does not flag flat series or short histories", () => {
    expect(
      detectSpike(
        normalizeHistogram([
          { start: "2026-08-20", total: 40 },
          { start: "2026-08-21", total: 44 },
          { start: "2026-08-22", total: 48 },
        ]),
      ),
    ).toBe(false);
    expect(detectSpike(normalizeHistogram([{ start: "2026-08-22", total: 500 }]))).toBe(false);
  });
});

describe("normalizeStorage", () => {
  it("normalizes totals and the dimension-keyed breakdown", () => {
    const storage = normalizeStorage(storageFixture);
    expect(storage.totals).toEqual({
      currentGb: 812.4,
      peakGb: 1024.7,
      averageGb: 760.2,
      gbHours: 547344,
      estimatedCost: 164,
    });
    expect(storage.breakdown).toHaveLength(2);
    expect(storage.breakdown[0]).toMatchObject({ key: "example-org/backend", estimatedCost: 91 });
  });

  it("still reads a flat breakdown array", () => {
    const storage = normalizeStorage({
      total: { current_gb: 10, gb_hours: 20, estimated_cost: 5 },
      breakdown: [{ key: "example-org/api", current_gb: 10, gb_hours: 20, estimated_cost: 5 }],
    });
    expect(storage.totals).toMatchObject({ currentGb: 10, estimatedCost: 5 });
    expect(storage.breakdown[0]).toMatchObject({ key: "example-org/api", estimatedCost: 5 });
  });
});

describe("normalizeCacheEntries", () => {
  it("normalizes actions entries", () => {
    const entries = normalizeCacheEntries(cacheListFixture);
    expect(entries[0]).toMatchObject({
      key: "node-modules-a1b2c3",
      type: "actions",
      scope: "main",
      transparent: false,
      createdAt: "2026-08-20T09:15:00.000000Z",
    });
    expect(entries[0].sizeMb).toBeCloseTo(412.3, 1);
    expect(entries[1].transparent).toBe(true);
  });

  it("appends the separate bazel_entries array", () => {
    const entries = normalizeCacheEntries(cacheListFixture);
    expect(entries).toHaveLength(3);
    expect(entries[2]).toMatchObject({ key: "bazel", type: "bazel", sizeMb: 10240 });
  });
});

describe("pageInfo", () => {
  it("reads the has_more_pages flag and total", () => {
    expect(pageInfo({ pagination: { current_page: 1, total: 713, last_page: 8, has_more_pages: true } })).toEqual({
      hasMore: true,
      total: 713,
    });
  });

  it("falls back to comparing current and last page", () => {
    expect(pageInfo({ pagination: { current_page: 8, last_page: 8 } })).toMatchObject({ hasMore: false });
    expect(pageInfo({ pagination: { current_page: 2, last_page: 8 } })).toMatchObject({ hasMore: true });
  });

  it("reports no further pages when metadata is absent", () => {
    expect(pageInfo({ entries: [] })).toEqual({ hasMore: false, total: undefined });
  });
});

describe("normalizeStickyDisks", () => {
  it("normalizes sticky disks returned under `entries`", () => {
    const disks = normalizeStickyDisks(stickyDiskFixture);
    expect(disks).toHaveLength(2);
    expect(disks[0]).toEqual({
      key: "example-org-api",
      type: "git_mirror",
      sizeMb: 8192,
      architecture: "amd64",
      region: "us-east-1",
      lastUsedAt: "2026-08-24T18:02:11Z",
      createdAt: "2026-08-17T23:22:25.000000Z",
    });
    expect(disks[1]).toEqual({
      key: "example-org/api-bazel-cache",
      type: "stickydisk",
      sizeMb: 4096,
      architecture: "arm64",
      region: "us-east-1",
      lastUsedAt: "2026-08-24T14:40:03Z",
      createdAt: "2026-08-16T09:11:02.000000Z",
    });
  });

  it("still reads a `disks` array", () => {
    const disks = normalizeStickyDisks({
      disks: [{ key: "example-org/api", type: "dockerfile", size_mb: 4096, arch: "amd64" }],
    });
    expect(disks[0]).toMatchObject({ key: "example-org/api", type: "dockerfile", sizeMb: 4096 });
  });
});
