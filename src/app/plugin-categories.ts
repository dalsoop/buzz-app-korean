// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiT } from "../shared/i18n/uiTranslation";

export const pluginCategoryDefinitions = [
  { id: "communication", get label() { return uiT("Communication"); } },
  { id: "agents", get label() { return uiT("Agents"); } },
  { id: "agent-tools", get label() { return uiT("Agent tools"); } },
  {
    id: "developer-tools-and-integrations",
    get label() { return uiT("Developer tools & integrations"); },
  },
  { id: "people-and-communities", get label() { return uiT("People & communities"); } },
  { id: "productivity", get label() { return uiT("Productivity"); } },
] as const;
