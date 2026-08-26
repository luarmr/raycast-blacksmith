import { getPreferenceValues } from "@raycast/api";
import { execFile } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { CliNotFoundError } from "./errors";

const execFileAsync = promisify(execFile);

/**
 * Well-known install locations. Raycast does not inherit the user's
 * interactive shell $PATH, so we check these before falling back to a
 * login-shell lookup.
 */
function candidatePaths(): string[] {
  const home = homedir();
  return [
    "/usr/local/bin/blacksmith",
    "/opt/homebrew/bin/blacksmith",
    join(home, ".local", "bin", "blacksmith"),
    join(home, ".blacksmith", "bin", "blacksmith"),
    join(home, "bin", "blacksmith"),
  ];
}

function isExecutable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

let cachedPath: string | null | undefined;

/**
 * Resolve the blacksmith executable. Order:
 * 1. The "Blacksmith CLI Path" extension preference, if set.
 * 2. Well-known install locations.
 * 3. `command -v blacksmith` in a login shell (picks up custom PATH setups).
 *
 * Result is cached for the lifetime of the command process.
 */
export async function resolveExecutable(): Promise<string> {
  const prefs = getPreferenceValues<{ cliPath?: string }>();
  const preferencePath = prefs.cliPath?.trim();
  if (preferencePath) {
    if (isExecutable(preferencePath)) return preferencePath;
    throw new CliNotFoundError();
  }

  if (cachedPath !== undefined) {
    if (cachedPath === null) throw new CliNotFoundError();
    return cachedPath;
  }

  for (const path of candidatePaths()) {
    if (isExecutable(path)) {
      cachedPath = path;
      return path;
    }
  }

  try {
    const shell = process.env.SHELL || "/bin/zsh";
    const { stdout } = await execFileAsync(shell, ["-l", "-c", "command -v blacksmith"], { timeout: 5000 });
    const found = stdout.trim().split("\n")[0];
    if (found && isExecutable(found)) {
      cachedPath = found;
      return found;
    }
  } catch {
    // fall through to not-found
  }

  cachedPath = null;
  throw new CliNotFoundError();
}

/** Returns true if the CLI can be located, without throwing. */
export async function isCliInstalled(): Promise<boolean> {
  try {
    await resolveExecutable();
    return true;
  } catch {
    return false;
  }
}

/** For tests: clear the module-level cache. */
export function resetExecutableCache(): void {
  cachedPath = undefined;
}
