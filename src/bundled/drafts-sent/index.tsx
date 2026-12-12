// Modified by dalsoop for the unofficial Buzz KO port; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import type { PluginModule } from "../../plugins/api";
import { DraftsSentBadge } from "../../features/drafts-sent/DraftsSentBadge";
import { DraftsSentPage } from "../../features/drafts-sent/DraftsSentPage";

export const inject = [
  "pages",
  "relay",
  "panels",
  "conversation",
  "navigation",
];

/** Opt-in Drafts & sent page, listed in the Messages sidebar. */
export const apply: PluginModule["apply"] = (ctx) => {
  const { relay, panels, navigation: navigator } = ctx;
  ctx.pages.register({
    id: "drafts-sent",
    get title() { return uiT("Drafts & sent"); },
    layout: "workspace",
    primary: true,
    companion: true,
    handlesNavigation: true,
    badge: () => <DraftsSentBadge relay={relay} />,
    component: ({ companion, navigation }) => (
      <DraftsSentPage
        relay={relay}
        navigator={navigator}
        navigation={navigation}
        companion={companion}
        panels={panels}
        extensions={ctx.conversation}
      />
    ),
  });
};
