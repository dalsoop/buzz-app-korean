// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import type { DeviceSetting } from "../../shared/device-settings";
import { deviceChoicePreference } from "./device-preference";

export type FollowUpBehavior = "immediate" | "queue";

/** Device-local Solo follow-up behavior; immediate sending remains the default. */
const preference = deviceChoicePreference<FollowUpBehavior>(
  "buzz-follow-up-behavior.v1",
  "buzz-follow-up-behavior-changed",
  "immediate",
  (saved) => (saved === "queue" ? saved : "immediate"),
);
export const {
  read: followUpBehaviorPreference,
  set: setFollowUpBehaviorPreference,
} = preference;
export function useFollowUpBehaviorPreference() {
  return {
    behavior: preference.usePreference(),
    unsaved: preference.useSaveError() !== null,
  };
}

/** Solo follow-up behavior as a device setting. */
export const followUpBehaviorSetting = {
  key: "conversations.follow_up_behavior",
  get description() { return uiT("In Solo, send follow-ups immediately or queue them until the agent finishes its previous response."); },
  schema: { type: "string", enum: ["immediate", "queue"] },
  ...preference.setting,
} as const satisfies DeviceSetting;
