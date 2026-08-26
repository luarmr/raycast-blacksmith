import { describe, expect, it } from "vitest";
import { jobsSince, usageSince } from "../periods";
import { formatDuration, formatMemory, formatMoney, formatPercent } from "../../utils/format";

describe("formatDuration", () => {
  it("formats seconds, minutes, and hours", () => {
    expect(formatDuration(42)).toBe("42s");
    expect(formatDuration(363)).toBe("6m 03s");
    expect(formatDuration(5400)).toBe("1h 30m");
  });

  it("handles missing values", () => {
    expect(formatDuration(undefined)).toBe("—");
    expect(formatDuration(-5)).toBe("—");
  });
});

describe("formatMoney", () => {
  it("formats whole dollars and per-month values", () => {
    expect(formatMoney(1284)).toBe("$1,284");
    expect(formatMoney(518, { perMonth: true })).toBe("$518/mo");
  });

  it("keeps precision for sub-dollar per-minute prices", () => {
    expect(formatMoney(0.0064)).toBe("$0.0064");
  });

  it("handles missing values", () => {
    expect(formatMoney(undefined)).toBe("—");
  });
});

describe("formatMemory", () => {
  it("formats GB and MB", () => {
    expect(formatMemory(64)).toBe("64 GB");
    expect(formatMemory(11.24)).toBe("11.2 GB");
    expect(formatMemory(0.5)).toBe("512 MB");
  });
});

describe("formatPercent", () => {
  it("rounds and handles missing values", () => {
    expect(formatPercent(30.6)).toBe("31%");
    expect(formatPercent(undefined)).toBe("—");
  });
});

describe("period compatibility", () => {
  it("usage passes analysis periods through", () => {
    expect(usageSince("90d")).toBe("90d");
  });

  it("jobs commands clamp 90d to 30d", () => {
    expect(jobsSince("90d")).toBe("30d");
    expect(jobsSince("7d")).toBe("7d");
  });
});
