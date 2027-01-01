// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import type { DeviceSetting } from "../../shared/device-settings";
import { devicePreference } from "./device-preference";

/** Device-local choice to start drafts with remembered agents. On by default,
 * but off while storage is unreadable, where a saved opt-out would be missed. */
const preference = devicePreference(
  "buzz-remember-mentioned-agents.v1",
  "buzz-remember-mentioned-agents-changed",
  true,
  false,
);
export const {
  read: rememberAgentsPreference,
  usePreference: useRememberAgentsPreference,
  set: setRememberAgentsPreference,
} = preference;

/** Remembering mentioned agents as a device setting. */
export const rememberAgentsSetting = {
  key: "agents.remember_mentioned",
  get description() {
    return uiT(
      "Start your next message with the agents you last mentioned, or your agent whose message you're replying to.",
    );
  },
  schema: { type: "boolean" },
  ...preference.setting,
} as const satisfies DeviceSetting;
