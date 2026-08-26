import { execFile } from "node:child_process";
import { buildCliArgs } from "./args";
import { BlacksmithError, classifyCliFailure, CliNotFoundError, CompatibilityError, detectUnknownFlag } from "./errors";
import { resolveExecutable } from "./executable";

export { buildCliArgs, flagsToArgs } from "./args";

const DEFAULT_TIMEOUT_MS = 45_000;

export interface RunOptions {
  /** Organization slug, passed as --org (or BLACKSMITH_ORG if --org is unsupported). */
  org?: string;
  /** Timeout in milliseconds. Defaults to 45s. */
  timeoutMs?: number;
  /** Set false for commands whose output is plain text (e.g. jobs logs). */
  json?: boolean;
  /**
   * Some commands (notably `auth status`) print their human-readable report on
   * stderr and still exit 0. Set true to read stderr when stdout is empty.
   */
  allowStderrOutput?: boolean;
}

/**
 * The CLI auto-updates, and installed versions don't always match the docs
 * (e.g. some builds reject `--format` even though JSON is the default output).
 * When the CLI reports one of *our* injected flags as unknown, we retry
 * without it and remember that for the rest of the session.
 * `--org` falls back to the documented BLACKSMITH_ORG environment variable.
 */
const unsupportedFlags = { format: false, org: false };

/** For tests / troubleshooting: forget learned flag support. */
export function resetFlagSupport(): void {
  unsupportedFlags.format = false;
  unsupportedFlags.org = false;
}

interface ExecFailure {
  exitCode: number | null;
  stderr: string;
  killed: boolean;
  notFound: boolean;
}

interface ExecResult {
  stdout: string;
  stderr: string;
}

function execOnce(executable: string, args: string[], env: NodeJS.ProcessEnv, timeoutMs: number): Promise<ExecResult> {
  return new Promise<ExecResult>((resolve, reject) => {
    execFile(executable, args, { timeout: timeoutMs, maxBuffer: 32 * 1024 * 1024, env }, (error, stdout, stderr) => {
      if (error) {
        const nodeError = error as NodeJS.ErrnoException & { killed?: boolean; code?: string | number };
        const failure: ExecFailure = {
          exitCode: typeof nodeError.code === "number" ? nodeError.code : null,
          stderr: stderr || nodeError.message || "",
          killed: Boolean(nodeError.killed),
          notFound: nodeError.code === "ENOENT",
        };
        reject(failure);
        return;
      }
      resolve({ stdout, stderr });
    });
  });
}

/**
 * Central entry point for every Blacksmith CLI invocation.
 * Locates the executable, appends --org/--format json where supported,
 * enforces a timeout, and converts failures into typed errors.
 *
 * Never call the CLI from UI components directly — go through the wrappers
 * in `src/blacksmith/commands/`.
 */
export async function runBlacksmithRaw(args: string[], options: RunOptions = {}): Promise<string> {
  const executable = await resolveExecutable();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  // One initial attempt plus at most one retry per adaptive flag.
  for (let attempt = 0; attempt < 3; attempt++) {
    const orgViaFlag = options.org && !unsupportedFlags.org ? options.org : undefined;
    const finalArgs = buildCliArgs(args, {
      org: orgViaFlag,
      json: options.json !== false && !unsupportedFlags.format,
    });
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      NO_COLOR: "1",
      ...(options.org && unsupportedFlags.org ? { BLACKSMITH_ORG: options.org } : {}),
    };

    try {
      const { stdout, stderr } = await execOnce(executable, finalArgs, env, timeoutMs);
      return options.allowStderrOutput && stdout.trim() === "" ? stderr : stdout;
    } catch (failure) {
      if (failure instanceof BlacksmithError || failure instanceof Error) throw failure;
      const { exitCode, stderr, killed, notFound } = failure as ExecFailure;

      if (notFound) throw new CliNotFoundError();
      if (killed) throw classifyCliFailure(null, "timed out waiting for the Blacksmith CLI", options.org);

      const unknownFlag = detectUnknownFlag(stderr);
      if (unknownFlag === "--format" && !unsupportedFlags.format) {
        unsupportedFlags.format = true;
        continue;
      }
      if (unknownFlag === "--org" && !unsupportedFlags.org) {
        unsupportedFlags.org = true;
        continue;
      }
      if (unknownFlag) {
        // A flag from a command wrapper — a real CLI/extension mismatch.
        throw new CompatibilityError(`the installed CLI does not support ${unknownFlag}`);
      }

      throw classifyCliFailure(exitCode, stderr, options.org);
    }
  }

  throw new CompatibilityError("could not find a compatible way to invoke the CLI");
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
