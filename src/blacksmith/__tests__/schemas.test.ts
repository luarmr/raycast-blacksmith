import { describe, expect, it } from "vitest";
import aggregateFixture from "../fixtures/aggregate.json";
import jobsListFixture from "../fixtures/jobs-list.json";
import logsSearchFixture from "../fixtures/logs-search.json";
import rightsizeFixture from "../fixtures/rightsize.json";
import runnersFixture from "../fixtures/runners-catalog.json";
import sampleFixture from "../fixtures/sample.json";
import statsFixture from "../fixtures/stats.json";
import stepsFixture from "../fixtures/steps.json";
import testsFixture from "../fixtures/tests.json";
import usageFixture from "../fixtures/usage.json";
import { normalizeAggregate } from "../schemas/aggregate";
import { normalizeJobList } from "../schemas/job";
import { normalizeLogSearch, sameCursor } from "../schemas/log";
import { normalizeRightsize } from "../schemas/rightsize";
import { normalizeRunnerCatalog } from "../schemas/runner";
import { normalizeSamples } from "../schemas/sample";
import { normalizeStats } from "../schemas/stats";
import { normalizeSteps, normalizeTests } from "../schemas/tests";
import { normalizeUsage } from "../schemas/usage";

describe("normalizeJobList", () => {
  it("normalizes jobs and pagination cursor", () => {
    const page = normalizeJobList(jobsListFixture);
    expect(page.jobs).toHaveLength(2);
    expect(page.jobs[0]).toMatchObject({
      jobId: "12345678",
      jobName: "Web UI Tests",
      repo: "example-org/api",
      conclusion: "failure",
      durationSeconds: 522,
      jobUrl: "https://github.com/example-org/api/actions/runs/111/job/12345678",
    });
    expect(page.nextCursor).toBe("eyJvZmZzZXQiOjUwfQ==");
  });

  it("accepts a bare array payload", () => {
    const page = normalizeJobList([{ id: 42, name: "Job", conclusion: "success" }]);
    expect(page.jobs[0]).toMatchObject({ jobId: "42", jobName: "Job", conclusion: "success" });
    expect(page.nextCursor).toBeUndefined();
  });

  it("reads the CLI's repository_name/workflow_name/created_at fields", () => {
    const page = normalizeJobList({
      jobs: [
        {
          job_id: "12345678",
          repository_name: "example-org/api",
          workflow_name: "pr-tests-on-ready",
          job_name: "Web UI Tests / ui-test-shard (9/9)",
          runner_label: "blacksmith-8vcpu-ubuntu-2204",
          conclusion: "success",
          created_at: "2026-08-26T04:26:38Z",
        },
      ],
    });
    expect(page.jobs[0]).toMatchObject({
      repo: "example-org/api",
      workflow: "pr-tests-on-ready",
      startedAt: "2026-08-26T04:26:38Z",
    });
  });

  it("drops rows without a job id", () => {
    const page = normalizeJobList({ jobs: [{ job_name: "No ID" }] });
    expect(page.jobs).toHaveLength(0);
  });
});

describe("normalizeRightsize", () => {
  const recommendations = normalizeRightsize(rightsizeFixture);

  it("normalizes scale-down recommendations with metrics", () => {
    expect(recommendations[0]).toMatchObject({
      jobName: "Web UI Tests / ui-test-shard",
      direction: "scale_down",
      confidence: "high",
      estimatedMonthlySavings: 518,
      runs: 4403,
      cpuAvgPct: 31,
      cpuP95Pct: 38,
      oomEvents: 0,
    });
  });

  it("normalizes scale-up recommendations", () => {
    expect(recommendations[1]).toMatchObject({ direction: "scale_up", confidence: "medium" });
  });

  it("treats a missing recommended runner as correctly sized", () => {
    expect(recommendations[2].direction).toBe("correctly_sized");
  });

  it("infers direction from vCPU counts when the CLI omits it", () => {
    const [inferred] = normalizeRightsize([
      {
        job_name: "Inferred",
        current_runner: "blacksmith-16vcpu-ubuntu-2204",
        recommended_runner: "blacksmith-8vcpu-ubuntu-2204",
      },
    ]);
    expect(inferred.direction).toBe("scale_down");
  });
});

describe("normalizeUsage", () => {
  it("normalizes totals and the dimension-keyed breakdown", () => {
    const usage = normalizeUsage(usageFixture);
    expect(usage.totals).toEqual({
      jobs: 18240,
      billableMinutes: 71230,
      runtimeMinutes: 92412,
      estimatedCost: 8493,
    });
    expect(usage.breakdown).toHaveLength(3);
    expect(usage.breakdown[0]).toMatchObject({ key: "example-org/backend", estimatedCost: 3124 });
  });

  it("falls back to daily totals when no breakdown was requested", () => {
    const withoutBreakdowns = { ...(usageFixture as Record<string, unknown>) };
    delete withoutBreakdowns.breakdowns;
    const usage = normalizeUsage(withoutBreakdowns);
    expect(usage.breakdown.map((row) => row.key)).toEqual(["2026-08-25", "2026-08-24"]);
    expect(usage.breakdown[0].estimatedCost).toBe(4246.5);
  });

  it("still reads a flat breakdown array", () => {
    const usage = normalizeUsage({
      total: { jobs: 10, billable_minutes: 20, estimated_cost: 30 },
      breakdown: [{ key: "example-org/api", jobs: 10, billable_minutes: 20, estimated_cost: 30 }],
    });
    expect(usage.totals).toMatchObject({ jobs: 10, estimatedCost: 30 });
    expect(usage.breakdown[0]).toMatchObject({ key: "example-org/api", estimatedCost: 30 });
  });
});

describe("normalizeRunnerCatalog", () => {
  it("normalizes SKU metadata", () => {
    const catalog = normalizeRunnerCatalog(runnersFixture);
    expect(catalog).toHaveLength(3);
    expect(catalog[2]).toEqual({
      label: "blacksmith-16vcpu-ubuntu-2204",
      vcpus: 16,
      memoryGb: 64,
      architecture: "x64",
      os: "ubuntu-22.04",
      costPerMinute: 0.0128,
    });
  });
});

describe("normalizeAggregate", () => {
  it("normalizes cross-run metrics, taking p50 as typical and p95 as tail", () => {
    const [row] = normalizeAggregate(aggregateFixture);
    expect(row).toMatchObject({
      repo: "example-org/api",
      workflow: "pr-tests",
      jobName: "Web UI Tests / ui-test-shard",
      runnerLabel: "blacksmith-16vcpu-ubuntu-2204",
      runs: 4403,
      cpuAvgPct: 31,
      cpuP95Pct: 38,
      memPeakP95Pct: 42,
      oomTotal: 0,
      durationP50Seconds: 363,
      durationP95Seconds: 512,
      billableMinutes: 33380,
    });
  });

  it("still reads flat metric names without percentile suffixes", () => {
    const [row] = normalizeAggregate({
      aggregates: [
        {
          repo: "example-org/api",
          job_name: "Backend Tests",
          runs: 12,
          cpu_avg_pct: 31,
          cpu_p95_pct: 38,
          mem_peak_p95_pct: 42,
          duration_p50_seconds: 363,
          billable_minutes: 90,
        },
      ],
    });
    expect(row).toMatchObject({
      repo: "example-org/api",
      runs: 12,
      cpuAvgPct: 31,
      cpuP95Pct: 38,
      memPeakP95Pct: 42,
      durationP50Seconds: 363,
      billableMinutes: 90,
    });
  });
});

describe("normalizeSamples", () => {
  it("normalizes representative runs with nested jobs", () => {
    const samples = normalizeSamples(sampleFixture);
    expect(samples).toHaveLength(3);
    expect(samples[1].percentile).toBe("p50");
    expect(samples[1].value).toBe(363);
    expect(samples[1].job?.jobId).toBe("22345602");
    expect(samples[1].jobUrl).toContain("job/22345602");
  });
});

describe("normalizeStats", () => {
  it("normalizes the CLI's nested CPU, memory, and OOM metrics", () => {
    const stats = normalizeStats(statsFixture);
    expect(stats).toMatchObject({
      cpuAvgPct: 50,
      cpuP50Pct: 48,
      cpuP90Pct: 74,
      cpuP95Pct: 82,
      cpuP99Pct: 96,
      memPeakGb: 4,
      memPeakPct: 50,
      memAvgPct: 37.5,
      oomEventCount: 0,
    });
  });

  it("still accepts flat performance summaries", () => {
    const stats = normalizeStats({
      cpu: { percentiles: { avg: 51, p50: 48, p90: 74, p95: 82, p99: 96 } },
      memory: { peak_gb: 11.2, peak_pct: 35, avg_pct: 22 },
      oom_events: [],
    });
    expect(stats).toMatchObject({
      cpuAvgPct: 51,
      cpuP50Pct: 48,
      memPeakGb: 11.2,
      memPeakPct: 35,
      memAvgPct: 22,
      oomEventCount: 0,
    });
  });
});

describe("normalizeTests", () => {
  it("sorts slowest-first and converts milliseconds", () => {
    const tests = normalizeTests(testsFixture);
    expect(tests.map((test) => test.name)).toEqual([
      "test_large_dataset_import",
      "test_project_duplication",
      "test_permissions",
    ]);
    expect(tests[1].durationSeconds).toBeCloseTo(19.7);
  });
});

describe("normalizeSteps", () => {
  it("derives duration from timestamps", () => {
    const steps = normalizeSteps(stepsFixture);
    expect(steps).toHaveLength(2);
    expect(steps[1]).toMatchObject({ name: "Run tests", lineCount: 3120 });
    expect(steps[1].durationSeconds).toBe(502);
  });
});

describe("normalizeLogSearch", () => {
  it("normalizes matches with metadata", () => {
    const page = normalizeLogSearch(logsSearchFixture);
    expect(page.matches).toHaveLength(2);
    expect(page.matches[0]).toMatchObject({
      repo: "example-org/api",
      workflow: "pr-tests",
      jobName: "Web UI Tests",
      stepName: "Run tests",
      branch: "main",
      level: "error",
      timestamp: "2026-08-24 17:28:11.222248",
      jobId: "12345678",
    });
  });

  it("strips the ANSI colour codes build tools leave in log lines", () => {
    const page = normalizeLogSearch(logsSearchFixture);
    expect(page.matches[0].message).toBe(
      "Error: connect ECONNREFUSED 127.0.0.1:5432 — connection refused localhost:5432",
    );
  });

  it("derives a GitHub job URL from repo, run, and job ids", () => {
    const page = normalizeLogSearch(logsSearchFixture);
    expect(page.matches[0].jobUrl).toBe("https://github.com/example-org/api/actions/runs/111/job/12345678");
  });

  it("reads the composite pagination cursor", () => {
    const page = normalizeLogSearch(logsSearchFixture);
    expect(page.hasMore).toBe(true);
    expect(page.nextCursor).toEqual({
      timestamp: "2026-08-24 16:02:47.100000",
      recordId: "3c1f9d22-7a51-4a0c-9a2f-0f5c1c4b77aa",
      lineNumber: 92,
    });
  });

  it("reports no further pages when the CLI says so", () => {
    const page = normalizeLogSearch({ logs: [{ message: "done" }], has_more: false, next_cursor: null });
    expect(page.matches).toHaveLength(1);
    expect(page.hasMore).toBe(false);
    expect(page.nextCursor).toBeUndefined();
  });

  it("recognizes a cursor that hasn't advanced", () => {
    const cursor = { timestamp: "2026-08-24 16:02:47.100000", recordId: "abc", lineNumber: 92 };
    expect(sameCursor(cursor, { ...cursor })).toBe(true);
    expect(sameCursor(cursor, { ...cursor, lineNumber: 93 })).toBe(false);
    expect(sameCursor(undefined, cursor)).toBe(false);
    expect(sameCursor(undefined, undefined)).toBe(true);
  });

  it("still reads a flat `matches` array", () => {
    const page = normalizeLogSearch({
      matches: [
        { message: "boom", repo: "example-org/api", step_name: "Run tests", timestamp: "2026-08-24T17:28:11Z" },
      ],
    });
    expect(page.matches[0]).toMatchObject({
      message: "boom",
      repo: "example-org/api",
      stepName: "Run tests",
      timestamp: "2026-08-24T17:28:11Z",
    });
    expect(page.hasMore).toBe(false);
  });
});
