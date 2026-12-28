// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiT } from "../shared/i18n/uiTranslation";
import type { PluginInfo } from "./types";

/** A plugin's name as the reader sees it: one that ships with the app in the
 * app's language, any other as its author named it. */
export const pluginName = ({
  manifest,
  source,
}: Pick<PluginInfo, "manifest" | "source">) =>
  source === "bundled" ? uiT(manifest.name) : manifest.name;

/** What a plugin says it does, in the same language as its name. */
export const pluginDescription = ({
  manifest,
  source,
}: Pick<PluginInfo, "manifest" | "source">) =>
  source === "bundled" && manifest.description
    ? uiT(manifest.description)
    : manifest.description;
