// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import { MentionCompletion } from "./MentionCompletion";
import { mentionQuery } from "./mention-query";
import type { PluginModule } from "../../plugins/api";
import { MENTION_END_KEYS } from "../../features/messages/mention-draft";
import { MentionPicker } from "./MentionPicker";
import { FolderCompletion, folderQuery } from "./FolderCompletion";
import { SkillCompletion, skillQuery } from "./SkillCompletion";

export const inject = ["conversation"];
export const apply: PluginModule["apply"] = (ctx) => {
  ctx.conversation.registerCompletion({
    id: "typeahead",
    get title() { return uiT("Mention"); },
    order: -10,
    endKeys: MENTION_END_KEYS,
    match: ({ text, start }) => mentionQuery(text, start),
    component: MentionCompletion,
  });
  ctx.conversation.registerCompletion({
    id: "folders",
    get title() { return uiT("Folders"); },
    endKeys: MENTION_END_KEYS,
    match: ({ text, start }) => folderQuery(text, start),
    component: FolderCompletion,
  });
  ctx.conversation.registerCompletion({
    id: "skills",
    get title() { return uiT("Skills"); },
    endKeys: MENTION_END_KEYS,
    match: ({ text, start }) => skillQuery(text, start),
    component: SkillCompletion,
  });
  ctx.conversation.registerTool({
    id: "picker",
    get title() { return uiT("Mentions"); },
    order: -10,
    component: ({
      session,
      scope,
      channelId,
      disabled,
      insertMention,
      insertMentions,
      inviteAgents,
      audience,
      focus,
    }) => (
      <MentionPicker
        session={session}
        scope={scope}
        channelId={channelId}
        disabled={disabled}
        inviteAgents={inviteAgents}
        audience={audience}
        select={insertMention}
        selectTeam={insertMentions}
        focusDraft={focus}
      />
    ),
  });
};
