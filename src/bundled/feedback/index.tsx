// Modified by dalsoop for the unofficial Buzz KO port; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import type { PluginModule } from "../../plugins/api";
import { ChatCircleIcon } from "../../shared/design-system/icons";
import { FeedbackDialog } from "./FeedbackDialog";

export const inject = ["accountActions", "relay"];
export const apply: PluginModule["apply"] = (ctx) => {
  const relay = ctx.relay;
  ctx.accountActions.register({
    id: "send",
    get title() { return uiT("Send feedback"); },
    icon: <ChatCircleIcon size={17} />,
    component: (props) => <FeedbackDialog {...props} relay={relay} />,
  });
};
