import { Json, num, payloadArray, str } from "./common";

export interface RunnerSku {
  label: string;
  vcpus?: number;
  memoryGb?: number;
  architecture?: string;
  os?: string;
  costPerMinute?: number;
}

export function normalizeRunner(raw: Json): RunnerSku | undefined {
  const label = str(raw, ["label", "name", "sku", "runner_label", "runner"]);
  if (!label) return undefined;
  return {
    label,
    vcpus: num(raw, ["vcpus", "vcpu", "cpus", "cpu_count"]),
    memoryGb: num(raw, ["memory_gb", "memoryGb", "ram_gb", "memory", "ram"]),
    architecture: str(raw, ["architecture", "arch"]),
    os: str(raw, ["os", "operating_system", "platform"]),
    costPerMinute: num(raw, [
      "cost_per_minute",
      "cost_per_minute_usd",
      "costPerMinute",
      "price_per_minute",
      "per_minute_cost",
    ]),
  };
}

export function normalizeRunnerCatalog(root: unknown): RunnerSku[] {
  return payloadArray(root, ["runners", "catalog", "skus", "items", "results", "data"])
    .map(normalizeRunner)
    .filter((runner): runner is RunnerSku => runner !== undefined);
}
