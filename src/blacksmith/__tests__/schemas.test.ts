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
import { normalizeLogSearch } from "../schemas/log";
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
  it("normalizes totals and breakdown", () => {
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
  it("normalizes cross-run metrics", () => {
    const [row] = normalizeAggregate(aggregateFixture);
    expect(row).toMatchObject({
      jobName: "Web UI Tests / ui-test-shard",
      runs: 4403,
      cpuAvgPct: 31,
      cpuP95Pct: 38,
      memPeakP95Pct: 42,
      durationP50Seconds: 363,
      durationP90Seconds: 512,
      billableMinutes: 33380,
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
  it("normalizes CPU percentiles, memory, and OOM count", () => {
    const stats = normalizeStats(statsFixture);
    expect(stats).toMatchObject({
      cpuAvgPct: 51,
      cpuP50Pct: 48,
      cpuP90Pct: 74,
      cpuP95Pct: 82,
      cpuP99Pct: 96,
      memPeakGb: 11.2,
      memPeakPct: 35,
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
      jobName: "Web UI Tests",
      stepName: "Run tests",
      level: "error",
      jobId: "12345678",
    });
    expect(page.matches[1].pr).toBe("8421");
    expect(page.nextCursor).toBeUndefined();
  });
});
