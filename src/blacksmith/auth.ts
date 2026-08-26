import { spawn } from "node:child_process";
import { runBlacksmith } from "./client";
import { NotAuthenticatedError } from "./errors";
import { resolveExecutable } from "./executable";
import { asRecord, Json, str } from "./schemas/common";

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

/**
 * Run `blacksmith auth status` and normalize the result.
 * An unauthenticated CLI may either return a JSON payload saying so, or exit
 * non-zero — both are treated as "not authenticated" rather than errors.
 */
export async function getAuthStatus(): Promise<AuthStatus> {
  let root: unknown;
  try {
    root = await runBlacksmith(["auth", "status"], { timeoutMs: 15_000 });
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      return { authenticated: false, organizations: [] };
    }
    throw error;
  }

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
 * Launch `blacksmith auth login` detached. It opens a browser OAuth flow and
 * writes credentials to ~/.blacksmith/credentials on completion; the
 * extension never reads or stores the token itself.
 */
export async function launchLogin(): Promise<void> {
  const executable = await resolveExecutable();
  const child = spawn(executable, ["auth", "login"], {
    detached: true,
    stdio: "ignore",
    env: { ...process.env, NO_COLOR: "1" },
  });
  child.unref();
}

/** Re-export for consumers that need the raw shape. */
export type { Json };
