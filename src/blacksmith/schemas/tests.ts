import { Json, num, payloadArray, str } from "./common";

export interface TestTiming {
  name: string;
  durationSeconds?: number;
  status?: string;
  suite?: string;
}

export function normalizeTests(root: unknown): TestTiming[] {
  return payloadArray(root, ["tests", "test_timings", "results", "items", "data"])
    .map((raw: Json): TestTiming | undefined => {
      const name = str(raw, ["name", "test_name", "test", "full_name"]);
      if (!name) return undefined;
      const durationSeconds =
        num(raw, ["duration_seconds", "durationSeconds", "duration_secs", "duration"]) ??
        (num(raw, ["duration_ms", "durationMs"]) !== undefined
          ? num(raw, ["duration_ms", "durationMs"])! / 1000
          : undefined);
      return {
        name,
        durationSeconds,
        status: str(raw, ["status", "result", "conclusion"]),
        suite: str(raw, ["suite", "test_suite", "class_name", "file"]),
      };
    })
    .filter((test): test is TestTiming => test !== undefined)
    .sort((a, b) => (b.durationSeconds ?? 0) - (a.durationSeconds ?? 0));
}

export interface WorkflowStep {
  name: string;
  status?: string;
  startedAt?: string;
  completedAt?: string;
  durationSeconds?: number;
  lineCount?: number;
}

export function normalizeSteps(root: unknown): WorkflowStep[] {
  return payloadArray(root, ["steps", "workflow_steps", "results", "items", "data"])
    .map((raw: Json): WorkflowStep | undefined => {
      const name = str(raw, ["name", "step_name", "step"]);
      if (!name) return undefined;
      const startedAt = str(raw, ["started_at", "startedAt", "start_time"]);
      const completedAt = str(raw, ["completed_at", "completedAt", "end_time", "finished_at"]);
      let durationSeconds = num(raw, ["duration_seconds", "durationSeconds", "duration"]);
      if (durationSeconds === undefined && startedAt && completedAt) {
        const elapsed = (Date.parse(completedAt) - Date.parse(startedAt)) / 1000;
        if (Number.isFinite(elapsed) && elapsed >= 0) durationSeconds = elapsed;
      }
      return {
        name,
        status: str(raw, ["status", "conclusion", "result"]),
        startedAt,
        completedAt,
        durationSeconds,
        lineCount: num(raw, ["line_count", "lineCount", "lines", "log_lines"]),
      };
    })
    .filter((step): step is WorkflowStep => step !== undefined);
}
