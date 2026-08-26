import { spawn } from "node:child_process";
import { runBlacksmithRaw } from "./client";
import { NotAuthenticatedError } from "./errors";
import { resolveExecutable } from "./executable";
import { AuthStatus, parseAuthStatus } from "./schemas/auth";
import { Json } from "./schemas/common";

/**
 * Run `blacksmith auth status` and normalize the result.
 *
 * Unlike the data commands, `auth status` has no `--format` flag, prints a
 * plain-text listing on stderr, and exits 0. Asking for JSON here would trip
 * the client's unknown-flag fallback and disable `--format json` for every
 * other command in the session.
 *
 * An unauthenticated CLI may either say so in its output or exit non-zero —
 * both are treated as "not authenticated" rather than errors.
 */
export async function getAuthStatus(): Promise<AuthStatus> {
  try {
    const output = await runBlacksmithRaw(["auth", "status"], {
      timeoutMs: 15_000,
      json: false,
      allowStderrOutput: true,
    });
    return parseAuthStatus(output);
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      return { authenticated: false, organizations: [] };
    }
    throw error;
  }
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

export type { AuthStatus, Organization } from "./schemas/auth";

/** Re-export for consumers that need the raw shape. */
export type { Json };
