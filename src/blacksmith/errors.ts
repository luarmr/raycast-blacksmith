/**
 * Typed errors for the Blacksmith integration layer.
 *
 * UI code should branch on these classes (via `classifyError`) instead of
 * inspecting raw CLI stderr strings.
 */

export class BlacksmithError extends Error {
  /** Short user-facing title for error views/toasts. */
  readonly title: string = "Blacksmith Error";
}

export class CliNotFoundError extends BlacksmithError {
  readonly title = "Blacksmith CLI Required";
  constructor() {
    super("Blacksmith CLI could not be found.");
  }
}

export class NotAuthenticatedError extends BlacksmithError {
  readonly title = "Not Authenticated";
  constructor() {
    super("Authenticate Blacksmith to continue.");
  }
}

export class OrganizationAccessError extends BlacksmithError {
  readonly title = "Organization Unavailable";
  constructor(org?: string) {
    super(
      org
        ? `You don't have access to the Blacksmith organization "${org}".`
        : "You don't have access to this Blacksmith organization.",
    );
  }
}

export class PermissionError extends BlacksmithError {
  readonly title = "Permission Denied";
  constructor(detail?: string) {
    super(detail || "Blacksmith denied access to this resource.");
  }
}

export class NetworkError extends BlacksmithError {
  readonly title = "Network Error";
  constructor() {
    super("Couldn't reach Blacksmith.");
  }
}

export class CompatibilityError extends BlacksmithError {
  readonly title = "CLI Incompatibility";
  constructor(detail?: string) {
    super(
      "This version of the Blacksmith CLI returned data the extension doesn't understand." +
        (detail ? ` (${detail})` : ""),
    );
  }
}

export class QuerySyntaxError extends BlacksmithError {
  readonly title = "Invalid Query";
  constructor(detail?: string) {
    super(detail || "The log query syntax is invalid.");
  }
}

export class CliExecutionError extends BlacksmithError {
  readonly title = "Blacksmith CLI Error";
  constructor(
    message: string,
    readonly exitCode: number | null,
    readonly stderr: string,
  ) {
    super(message);
  }
}

/**
 * Extract the offending flag name when the CLI rejects an argument.
 * Covers the phrasings of common CLI frameworks (cobra, clap, getopt, …).
 */
export function detectUnknownFlag(stderr: string): string | undefined {
  const patterns = [
    /unknown flag[:\s]+['"]?(--[\w-]+)/i,
    /flag provided but not defined[:\s]+['"]?(--[\w-]+)/i,
    /unexpected argument\s+['"]?(--[\w-]+)/i,
    /unrecognized (?:option|flag|argument)[:\s]+['"]?(--[\w-]+)/i,
    /invalid (?:option|flag)[:\s]+['"]?(--[\w-]+)/i,
    /(--[\w-]+)[^\n]{0,40}\bis not (?:recognized|a valid|supported)/i,
    /(--[\w-]+)[^\n]{0,40}\b(?:unknown|unrecognized|not recognized)/i,
  ];
  for (const pattern of patterns) {
    const match = stderr.match(pattern);
    if (match) return match[1];
  }
  return undefined;
}

/**
 * Map a raw CLI failure (exit code + stderr) to the most specific typed error.
 * Matching is intentionally loose because stderr wording may change between
 * auto-updated CLI versions.
 */
export function classifyCliFailure(exitCode: number | null, stderr: string, org?: string): BlacksmithError {
  const text = stderr.toLowerCase();

  if (
    text.includes("not authenticated") ||
    text.includes("not logged in") ||
    text.includes("auth login") ||
    text.includes("no credentials") ||
    text.includes("credentials not found") ||
    text.includes("unauthorized") ||
    text.includes("401")
  ) {
    return new NotAuthenticatedError();
  }
  if (
    text.includes("organization") &&
    (text.includes("not found") || text.includes("no access") || text.includes("access denied"))
  ) {
    return new OrganizationAccessError(org);
  }
  if (text.includes("permission") || text.includes("forbidden") || text.includes("403")) {
    return new PermissionError(stderr.trim() || undefined);
  }
  if (
    text.includes("network") ||
    text.includes("connection refused") ||
    text.includes("no such host") ||
    text.includes("timeout") ||
    text.includes("timed out") ||
    text.includes("dial tcp") ||
    text.includes("could not reach") ||
    text.includes("enotfound") ||
    text.includes("econnrefused")
  ) {
    return new NetworkError();
  }
  if (text.includes("query") && (text.includes("invalid") || text.includes("parse") || text.includes("syntax"))) {
    return new QuerySyntaxError(stderr.trim() || undefined);
  }

  const firstLine = stderr.trim().split("\n")[0] || `Blacksmith CLI exited with code ${exitCode ?? "unknown"}.`;
  return new CliExecutionError(firstLine, exitCode, stderr);
}
