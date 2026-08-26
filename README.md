# Blacksmith for Raycast

Inspect Blacksmith CI jobs, search logs, understand CI spend, and review cache usage directly from Raycast.

**Find expensive CI. Understand why. Fix it faster.**

## Commands

- **CI Jobs** — browse recent job executions and drill into logs, workflow steps, CPU/memory performance, and slow tests.
- **CI Costs** — review spend totals, breakdowns by repository/workflow/job/runner type/day, and sticky disk storage costs.
- **Search CI Logs** — organization-wide full-text log search using the [Blacksmith query syntax](https://docs.blacksmith.sh/blacksmith-cli/observability) (`level:error`, `repo:org/repo`, `"connection refused"`, boolean composition, …). Includes time-bucketed Error Trends and spike detection.
- **Cache** — read-only inspector for Actions/Bazel cache entries and sticky disks per repository. Toggle a detail panel with `⌘⇧D` for the full key, version hash, size, architecture, scope/region, and exact created/last-used timestamps; the list pages as you scroll.

The extension intentionally does not expose `jobs diagnose rightsize` as a root command. On large installations that endpoint can take tens of seconds or time out; CI Costs provides the fast usage and spend workflow without waiting for right-sizing analysis.

## Requirements

The extension uses the official [Blacksmith CLI](https://docs.blacksmith.sh/blacksmith-cli/overview) as its data and authentication layer:

```bash
curl -fsSL https://get.blacksmith.sh | sh
blacksmith auth login
```

The extension never asks for or stores tokens — authentication lives entirely in the CLI (`~/.blacksmith/credentials`). If the CLI is installed somewhere unusual, set the **Blacksmith CLI Path** extension preference.

Tokens are organization-scoped. If you're authenticated against multiple organizations, the extension prompts you to pick one and persists the selection; every CLI call passes `--org` explicitly.

## Development

```bash
npm install
npm run dev      # develop in Raycast
npm run build    # type-check + build
npm run lint     # eslint + prettier
npm test         # vitest unit tests
```

Requires Node ≥ 18.18 (the Raycast `ray` CLI uses newer stream APIs).

### Architecture

The CLI is treated as an external API. All invocations flow through one abstraction:

- `src/blacksmith/client.ts` — locates the executable, appends `--org` and `--format json`, enforces timeouts, and maps failures to typed errors (`src/blacksmith/errors.ts`).
- `src/blacksmith/commands/` — typed wrappers (`listJobs`, `getUsage`, `searchLogs`, …). UI code never sees CLI flag syntax.
- `src/blacksmith/schemas/` — defensive normalizers. The CLI auto-updates in the background, so parsers read from candidate key lists, tolerate unknown fields, and raise a compatibility error only when required data is missing.
- `src/blacksmith/fixtures/` — sanitized JSON examples used by the unit tests; refresh them from real CLI output when available (see the README in that folder).

V1 is intentionally read-only: no cache deletion, sticky-disk management, org tokens, or Testboxes.
