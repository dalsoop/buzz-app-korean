// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import type { PluginModule } from "../../plugins/api";
import { uiT } from "../../shared/i18n/uiTranslation";
import { GroupsPage, isGroupsRoute } from "./GroupsPage";

export const inject = ["pages", "relay", "navigation"];

/** The Groups page, on by default: lists of people in the active community, kept out of
 * the channel list. Listed beside Agents and Workflows. */
export const apply: PluginModule["apply"] = (ctx) => {
  const { relay, navigation: navigator } = ctx;
  ctx.pages.register({
    id: "groups",
    get title() {
      return uiT("Groups");
    },
    layout: "workspace",
    primary: true,
    route: { version: 1, validate: isGroupsRoute },
    component: ({ navigation }) => (
      <GroupsPage relay={relay} navigator={navigator} navigation={navigation} />
    ),
  });
};
