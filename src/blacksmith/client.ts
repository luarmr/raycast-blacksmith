import { execFile } from "node:child_process";
import { buildCliArgs } from "./args";
import { classifyCliFailure, CliNotFoundError, CompatibilityError } from "./errors";
import { resolveExecutable } from "./executable";

export { buildCliArgs, flagsToArgs } from "./args";

const DEFAULT_TIMEOUT_MS = 45_000;

export interface RunOptions {
  /** Organization slug, passed as --org. */
  org?: string;
  /** Timeout in milliseconds. Defaults to 45s. */
  timeoutMs?: number;
  /** Set false for commands whose output is plain text (e.g. jobs logs). */
  json?: boolean;
}

/**
 * Central entry point for every Blacksmith CLI invocation.
 * Locates the executable, appends --org/--format json, enforces a timeout,
 * and converts failures into typed errors.
 *
 * Never call the CLI from UI components directly — go through the wrappers
 * in `src/blacksmith/commands/`.
 */
export async function runBlacksmithRaw(args: string[], options: RunOptions = {}): Promise<string> {
  const executable = await resolveExecutable();
  const finalArgs = buildCliArgs(args, options);

  return new Promise<string>((resolve, reject) => {
    execFile(
      executable,
      finalArgs,
      {
        timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        maxBuffer: 32 * 1024 * 1024,
        env: { ...process.env, NO_COLOR: "1" },
      },
      (error, stdout, stderr) => {
        if (error) {
          const nodeError = error as NodeJS.ErrnoException & { killed?: boolean; code?: string | number };
          if (nodeError.code === "ENOENT") {
            reject(new CliNotFoundError());
            return;
          }
          if (nodeError.killed) {
            reject(classifyCliFailure(null, "timed out waiting for the Blacksmith CLI", options.org));
            return;
          }
          const exitCode = typeof nodeError.code === "number" ? nodeError.code : null;
          reject(classifyCliFailure(exitCode, stderr || nodeError.message || "", options.org));
          return;
        }
        resolve(stdout);
      },
    );
  });
}

/**
 * Run a Blacksmith command and parse its JSON stdout.
 * A parse failure means the CLI returned something unexpected (it auto-updates,
 * so this is a real scenario) and surfaces as a CompatibilityError, distinct
 * from CLI execution errors.
 */
export async function runBlacksmith<T = unknown>(args: string[], options: RunOptions = {}): Promise<T> {
  const stdout = await runBlacksmithRaw(args, { ...options, json: true });
  const trimmed = stdout.trim();
  if (!trimmed) {
    throw new CompatibilityError("empty response");
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new CompatibilityError("response was not valid JSON");
  }
}
