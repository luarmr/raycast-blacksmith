import { Color, Icon, Image, List } from "@raycast/api";
import { ReactNode } from "react";
import { Confidence, RightsizeDirection, RightsizeRecommendation } from "../blacksmith/schemas/rightsize";
import { formatMoney } from "../utils/format";

export function directionIcon(direction: RightsizeDirection): Image.ImageLike {
  switch (direction) {
    case "scale_down":
      return { source: Icon.ArrowDownCircle, tintColor: Color.Green };
    case "scale_up":
      return { source: Icon.ArrowUpCircle, tintColor: Color.Orange };
    case "correctly_sized":
      return { source: Icon.CheckCircle, tintColor: Color.SecondaryText };
    default:
      return { source: Icon.QuestionMarkCircle, tintColor: Color.SecondaryText };
  }
}

export function confidenceColor(confidence: Confidence): Color {
  switch (confidence) {
    case "high":
      return Color.Green;
    case "medium":
      return Color.Yellow;
    case "low":
      return Color.Orange;
    default:
      return Color.SecondaryText;
  }
}

export function confidenceLabel(confidence: Confidence): string {
  return confidence === "unknown" ? "—" : confidence.charAt(0).toUpperCase() + confidence.slice(1);
}

export function runnerTransition(rec: RightsizeRecommendation): string | undefined {
  if (!rec.currentRunner || !rec.recommendedRunner || rec.currentRunner === rec.recommendedRunner) return undefined;
  const shorten = (label: string) => {
    const match = label.match(/(\d+)\s*vcpu/i);
    return match ? `${match[1]} vCPU` : label;
  };
  return `${shorten(rec.currentRunner)} → ${shorten(rec.recommendedRunner)}`;
}

export function RecommendationListItem({ rec, actions }: { rec: RightsizeRecommendation; actions?: ReactNode }) {
  const accessories: List.Item.Accessory[] = [];
  if (rec.estimatedMonthlySavings !== undefined && rec.direction === "scale_down") {
    accessories.push({
      tag: { value: `Save ${formatMoney(rec.estimatedMonthlySavings, { perMonth: true })}`, color: Color.Green },
    });
  }
  if (rec.direction === "scale_up") {
    accessories.push({ tag: { value: rec.reason ?? "CPU constrained", color: Color.Orange } });
  }
  if (rec.confidence !== "unknown" && rec.direction !== "correctly_sized") {
    accessories.push({
      tag: { value: confidenceLabel(rec.confidence), color: confidenceColor(rec.confidence) },
      tooltip: "Confidence",
    });
  }

  const transition = runnerTransition(rec);
  const subtitleParts = [rec.workflow, transition].filter(Boolean);

  return (
    <List.Item
      icon={{ value: directionIcon(rec.direction), tooltip: rec.direction.replace("_", " ") }}
      title={rec.jobName}
      subtitle={subtitleParts.join(" · ")}
      keywords={[rec.repo, rec.workflow, rec.currentRunner, rec.recommendedRunner].filter(
        (keyword): keyword is string => Boolean(keyword),
      )}
      accessories={accessories}
      actions={actions}
    />
  );
}
