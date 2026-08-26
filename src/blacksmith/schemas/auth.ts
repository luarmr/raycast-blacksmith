import { asRecord, str } from "./common";

export interface Organization {
  slug: string;
  name: string;
}

export interface AuthStatus {
  authenticated: boolean;
  organizations: Organization[];
}

function normalizeOrganization(value: unknown): Organization | undefined {
  if (typeof value === "string" && value !== "") return { slug: value, name: value };
  const record = asRecord(value);
  if (!record) return undefined;
  const slug = str(record, ["slug", "org", "organization", "login", "id", "name"]);
  if (!slug) return undefined;
  return { slug, name: str(record, ["name", "display_name", "title"]) ?? slug };
}

const UNAUTHENTICATED_HINTS = ["not authenticated", "not logged in", "no authenticated", "auth login"];

/**
 * Parse the human-readable `auth status` listing:
 *
 *   Authenticated organizations:
 *     * example-org (current)
 *
 * Only bulleted lines are organizations; indented detail lines (such as the
 * "Authenticated N minutes ago" that `auth whoami` adds) are skipped.
 */
export function parseAuthStatusText(text: string): AuthStatus {
  const lower = text.toLowerCase();
  if (UNAUTHENTICATED_HINTS.some((hint) => lower.includes(hint))) {
    return { authenticated: false, organizations: [] };
  }

  const organizations: Organization[] = [];
  for (const line of text.split("\n")) {
    const match = line.trim().match(/^[*\-•]\s+([A-Za-z0-9][A-Za-z0-9._-]*)/);
    if (!match) continue;
    const slug = match[1];
    if (!organizations.some((org) => org.slug === slug)) {
      organizations.push({ slug, name: slug });
    }
  }

  return { authenticated: organizations.length > 0, organizations };
}

/** Structured `auth status` output, should a future CLI version emit it. */
export function parseAuthStatusJson(root: unknown): AuthStatus {
  const record = asRecord(root) ?? {};
  const statusText = str(record, ["status", "state"])?.toLowerCase();
  const authenticated =
    record["authenticated"] === true ||
    record["logged_in"] === true ||
    statusText === "authenticated" ||
    statusText === "logged_in" ||
    // If the payload names an org/user, assume we're authenticated.
    (record["authenticated"] === undefined &&
      record["logged_in"] === undefined &&
      Boolean(str(record, ["organization", "org", "user", "login", "email"])));

  const organizations: Organization[] = [];
  const rawOrgs = record["organizations"] ?? record["orgs"];
  if (Array.isArray(rawOrgs)) {
    for (const entry of rawOrgs) {
      const org = normalizeOrganization(entry);
      if (org) organizations.push(org);
    }
  }
  // Single-org payload shapes.
  if (organizations.length === 0) {
    const single = normalizeOrganization(record["organization"] ?? record["org"]);
    if (single) organizations.push(single);
  }

  return { authenticated, organizations };
}

/**
 * Interpret `auth status` output regardless of whether the installed CLI
 * prints text or JSON.
 */
export function parseAuthStatus(stdout: string): AuthStatus {
  const trimmed = stdout.trim();
  if (!trimmed) return { authenticated: false, organizations: [] };

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return parseAuthStatusJson(JSON.parse(trimmed));
    } catch {
      // Not JSON after all — fall through to text parsing.
    }
  }
  return parseAuthStatusText(trimmed);
}
