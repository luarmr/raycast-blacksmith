import { describe, expect, it } from "vitest";
import cacheListFixture from "../fixtures/cache-list.json";
import histogramFixture from "../fixtures/logs-histogram.json";
import stickyDiskFixture from "../fixtures/stickydisk-list.json";
import storageFixture from "../fixtures/usage-storage.json";
import { normalizeCacheEntries, normalizeStickyDisks } from "../schemas/cache";
import { detectSpike, normalizeHistogram } from "../schemas/histogram";
import { normalizeStorage } from "../schemas/storage";

describe("normalizeHistogram", () => {
  it("normalizes buckets with per-level counts", () => {
    const buckets = normalizeHistogram(histogramFixture);
    expect(buckets).toHaveLength(4);
    expect(buckets[0]).toEqual({
      start: "2026-08-19T00:00:00Z",
      counts: { error: 39, warn: 120, info: 8400 },
      total: 39,
    });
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
  it("normalizes totals and breakdown", () => {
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
});

describe("normalizeCacheEntries", () => {
  it("normalizes actions and bazel entries", () => {
    const entries = normalizeCacheEntries(cacheListFixture);
    expect(entries).toHaveLength(3);
    expect(entries[0]).toMatchObject({
      key: "node-modules-a1b2c3",
      type: "actions",
      sizeMb: 412.3,
      scope: "main",
      transparent: false,
    });
    expect(entries[1].transparent).toBe(true);
  });

  it("converts size_bytes to megabytes", () => {
    const entries = normalizeCacheEntries(cacheListFixture);
    expect(entries[2].sizeMb).toBe(10240);
  });
});

describe("normalizeStickyDisks", () => {
  it("normalizes sticky disk metadata", () => {
    const disks = normalizeStickyDisks(stickyDiskFixture);
    expect(disks).toHaveLength(2);
    expect(disks[1]).toEqual({
      key: "example-org/api-bazel-cache",
      type: "stickydisk",
      sizeMb: 4096,
      architecture: "arm64",
      region: "us-east-1",
      lastUsedAt: "2026-08-24T14:40:03Z",
    });
  });
});
