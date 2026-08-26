import { describe, expect, it } from "vitest";
import { buildCliArgs, flagsToArgs } from "../args";

describe("buildCliArgs", () => {
  it("appends --org and --format json", () => {
    expect(buildCliArgs(["jobs", "list"], { org: "example-org" })).toEqual([
      "jobs",
      "list",
      "--org",
      "example-org",
      "--format",
      "json",
    ]);
  });

  it("omits --format json for plain-text commands", () => {
    expect(buildCliArgs(["jobs", "logs", "123"], { org: "example-org", json: false })).toEqual([
      "jobs",
      "logs",
      "123",
      "--org",
      "example-org",
    ]);
  });

  it("omits --org when not provided", () => {
    expect(buildCliArgs(["auth", "status"])).toEqual(["auth", "status", "--format", "json"]);
  });
});

describe("flagsToArgs", () => {
  it("skips undefined, null, and empty values", () => {
    expect(
      flagsToArgs({
        repo: "example-org/api",
        conclusion: "failure",
        since: "7d",
        workflow: undefined,
        "job-name": "",
        limit: 50,
        cursor: null,
      }),
    ).toEqual(["--repo", "example-org/api", "--conclusion", "failure", "--since", "7d", "--limit", "50"]);
  });
});
