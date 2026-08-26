import { Color, Icon, Image, List } from "@raycast/api";
import { ReactNode } from "react";
import { JobConclusion, JobRun } from "../blacksmith/schemas/job";
import { formatDuration, formatRelativeTime } from "../utils/format";

export function conclusionIcon(conclusion: JobConclusion): Image.ImageLike {
  switch (conclusion) {
    case "success":
      return { source: Icon.CheckCircle, tintColor: Color.Green };
    case "failure":
      return { source: Icon.XMarkCircle, tintColor: Color.Red };
    case "cancelled":
      return { source: Icon.MinusCircle, tintColor: Color.SecondaryText };
    case "skipped":
      return { source: Icon.ArrowRightCircle, tintColor: Color.SecondaryText };
    case "timed_out":
      return { source: Icon.Clock, tintColor: Color.Orange };
    default:
      return { source: Icon.QuestionMarkCircle, tintColor: Color.SecondaryText };
  }
}

export function conclusionLabel(conclusion: JobConclusion): string {
  switch (conclusion) {
    case "timed_out":
      return "Timed out";
    case "unknown":
      return "Unknown";
    default:
      return conclusion.charAt(0).toUpperCase() + conclusion.slice(1);
  }
}

export function JobListItem({ job, actions }: { job: JobRun; actions?: ReactNode }) {
  const accessories: List.Item.Accessory[] = [];
  if (job.runnerLabel) {
    accessories.push({ tag: job.runnerLabel.replace(/^blacksmith-/, ""), tooltip: job.runnerLabel });
  }
  if (job.durationSeconds !== undefined) {
    accessories.push({ text: formatDuration(job.durationSeconds), tooltip: "Duration" });
  }
  const timestamp = job.completedAt ?? job.startedAt;
  if (timestamp) {
    accessories.push({ text: formatRelativeTime(timestamp), tooltip: timestamp });
  }

  return (
    <List.Item
      icon={{ value: conclusionIcon(job.conclusion), tooltip: conclusionLabel(job.conclusion) }}
      title={job.jobName}
      subtitle={[job.repo, job.workflow].filter(Boolean).join(" · ")}
      keywords={[job.repo, job.workflow, job.runnerLabel].filter((keyword): keyword is string => Boolean(keyword))}
      accessories={accessories}
      actions={actions}
    />
  );
}
