import { describe, expect, it } from "vitest";
import {
  classifyCliFailure,
  CliExecutionError,
  detectUnknownFlag,
  NetworkError,
  NotAuthenticatedError,
  OrganizationAccessError,
  PermissionError,
  QuerySyntaxError,
} from "../errors";

describe("classifyCliFailure", () => {
  it("detects authentication failures", () => {
    expect(classifyCliFailure(1, "Error: not authenticated. Run `blacksmith auth login`.")).toBeInstanceOf(
      NotAuthenticatedError,
    );
    expect(classifyCliFailure(1, "401 Unauthorized")).toBeInstanceOf(NotAuthenticatedError);
  });

  it("detects organization access failures", () => {
    const error = classifyCliFailure(1, "organization not found or no access", "example-org");
    expect(error).toBeInstanceOf(OrganizationAccessError);
    expect(error.message).toContain("example-org");
  });

  it("detects permission failures", () => {
    expect(classifyCliFailure(1, "403 Forbidden: repository access denied")).toBeInstanceOf(PermissionError);
  });

  it("detects network failures", () => {
    expect(classifyCliFailure(1, "dial tcp: lookup api.blacksmith.sh: no such host")).toBeInstanceOf(NetworkError);
  });

  it("detects query syntax failures", () => {
    expect(classifyCliFailure(1, "invalid query: unexpected token near AND")).toBeInstanceOf(QuerySyntaxError);
  });

  it("falls back to a generic execution error with the first stderr line", () => {
    const error = classifyCliFailure(2, "something odd happened\nmore detail");
    expect(error).toBeInstanceOf(CliExecutionError);
    expect(error.message).toBe("something odd happened");
  });
});

describe("detectUnknownFlag", () => {
  it("detects cobra-style unknown flag errors", () => {
    expect(detectUnknownFlag("Error: unknown flag: --format")).toBe("--format");
  });

  it("detects go flag package errors", () => {
    expect(detectUnknownFlag("flag provided but not defined: --format")).toBe("--format");
  });

  it("detects clap-style unexpected argument errors", () => {
    expect(detectUnknownFlag("error: unexpected argument '--format' found")).toBe("--format");
  });

  it("detects 'is not recognized' phrasings", () => {
    expect(detectUnknownFlag("--format is not recognized")).toBe("--format");
    expect(detectUnknownFlag("the option --org is not supported")).toBe("--org");
  });

  it("returns undefined for unrelated errors", () => {
    expect(detectUnknownFlag("connection refused")).toBeUndefined();
    expect(detectUnknownFlag("organization not found")).toBeUndefined();
  });
});
