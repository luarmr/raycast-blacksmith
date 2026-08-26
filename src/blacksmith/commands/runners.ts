import { runBlacksmith } from "../client";
import { normalizeRunnerCatalog, RunnerSku } from "../schemas/runner";

/** Global endpoint — same catalog for every caller, safe to cache for hours. */
export async function getRunnerCatalog(org: string): Promise<RunnerSku[]> {
  const root = await runBlacksmith(["runners", "catalog"], { org });
  return normalizeRunnerCatalog(root);
}

export function findRunner(catalog: RunnerSku[], label: string | undefined): RunnerSku | undefined {
  if (!label) return undefined;
  return catalog.find((runner) => runner.label === label);
}
