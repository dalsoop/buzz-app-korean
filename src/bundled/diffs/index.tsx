// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiT } from "../../shared/i18n/uiTranslation";
import type { Context } from "@deepseek-ai/cordis";
import { DiffMessage } from "./DiffMessage";

export const inject = ["conversation"];
export function apply(ctx: Context) {
  ctx.conversation.registerMessage({
    id: "diff",
    get title() { return uiT("Code diff"); },
    matches: (message) => !!message.diff,
    component: DiffMessage,
  });
}
