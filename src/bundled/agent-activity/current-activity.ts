// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import type { ActivityRecord } from "../../features/agents/activity-records";
import {
  activityTranscript,
  type TranscriptItem,
} from "../../features/agents/activity-transcript";
import { activityPresentation } from "./activity-presentation";

/** Compact preview of an agent's current turn from its activity records. */
export function currentActivity(
  records: readonly ActivityRecord[],
  turns: readonly { turnId: string; state: string }[],
) {
  const agent = records[0]?.agent;
  if (!agent) return;
  const live = new Set(
    turns.filter((turn) => turn.state === "working").map((turn) => turn.turnId),
  );
  const entries = activityTranscript(records, { agent })
    .turns.filter((turn) => live.has(turn.turnId))
    .flatMap((turn) => turn.items)
    .filter((item) =>
      ["tool", "thought", "message", "plan"].includes(item.type),
    )
    .sort((a, b) => b.at - a.at);
  const latest = entries.find((item) => item.type === "tool") ?? entries[0];
  if (!latest) return;
  const presentation =
    latest.type === "tool" ? activityPresentation(latest) : undefined;
  const title =
    presentation?.title ??
    (latest.type === "thought"
      ? uiT("Thinking")
      : latest.type === "plan"
        ? uiT("Plan")
        : uiT("Response"));
  const status =
    latest.type === "tool"
      ? presentation?.shellOutput?.failed || latest.status === "failed"
        ? uiT("Failed")
        : latest.status === "completed"
          ? uiT("Completed")
          : latest.status === "pending"
            ? uiT("Pending")
            : latest.status === "in_progress"
              ? uiT("Running")
              : ""
      : "";
  const detail = presentation?.target ?? text(latest);
  return {
    title: status ? `${title} · ${status}` : title,
    detail: detail.length > 240 ? `${detail.slice(0, 240)}…` : detail,
  };
}

function text(item: TranscriptItem): string {
  if (item.type === "message" || item.type === "thought") return item.text;
  if (item.type === "plan")
    return item.entries.map((entry) => entry.content).join("\n");
  return "";
}
