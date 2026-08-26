/** Pure CLI-argument construction, kept free of Raycast imports for testability. */

export interface ArgOptions {
  org?: string;
  json?: boolean;
}

/**
 * Build the final argv for a blacksmith invocation.
 * Always requests explicit JSON output (unless json: false) and passes the
 * organization explicitly rather than relying on ambient configuration.
 */
export function buildCliArgs(args: string[], options: ArgOptions = {}): string[] {
  const finalArgs = [...args];
  if (options.org) {
    finalArgs.push("--org", options.org);
  }
  if (options.json !== false) {
    finalArgs.push("--format", "json");
  }
  return finalArgs;
}

/** Convert a flag map into CLI args, skipping undefined/null/empty values. */
export function flagsToArgs(flags: Record<string, string | number | undefined | null>): string[] {
  const args: string[] = [];
  for (const [flag, value] of Object.entries(flags)) {
    if (value === undefined || value === null || value === "") continue;
    args.push(`--${flag}`, String(value));
  }
  return args;
}
