// Modified by dalsoop for the unofficial Buzz KO port; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { type RefObject, useRef, useState } from "react";
import {
  ChatCircleIcon,
  ChatsCircleIcon,
  HashIcon,
} from "../../shared/design-system/icons";
import type { ButtonProps } from "../../shared/design-system/ui/Button";
import { MenuItem } from "../../shared/design-system/ui/Menu";
import { SplitButton } from "../../shared/design-system/ui/SplitButton";
import { readView, writeView } from "../../shared/view-state";

const labels = {
  chat: "New chat",
  channel: "New channel",
  dm: "New DM",
} as const;

const inLabels: Record<WorkspaceNewAction, string> = {
  chat: "New chat in {0}",
  channel: "New channel in {0}",
  dm: "New DM in {0}",
};

export type WorkspaceNewAction = keyof typeof labels;
const actions = ["chat", "channel", "dm"] as const;
const icons = { chat: ChatCircleIcon, channel: HashIcon, dm: ChatsCircleIcon };

export function WorkspaceNewMenu({
  scope,
  id,
  name,
  channelAvailable,
  dmAvailable,
  menuAnchor,
  choose,
}: {
  scope: string;
  /** What the remembered action is saved under: a workspace, or Favorites. */
  id: string;
  name: string;
  channelAvailable: boolean;
  dmAvailable: boolean;
  menuAnchor?: RefObject<HTMLButtonElement | null> | undefined;
  choose: (action: WorkspaceNewAction, trigger: HTMLButtonElement) => void;
}) {
  useUiLanguage();

  const key = `workspace-new-action:${id}`;
  const [action, setAction] = useState<WorkspaceNewAction>(() => {
    const saved = readView<unknown>(scope, key, "chat");
    return saved === "channel" || saved === "dm" ? saved : "chat";
  });
  const primary = useRef<HTMLButtonElement>(null);
  const enabled = (choice: WorkspaceNewAction) =>
    choice === "chat" ||
    (choice === "channel" ? channelAvailable : dmAvailable);
  const items = actions.map((choice) => (
    <MenuItem
      key={choice}
      disabled={!enabled(choice)}
      onClick={() => {
        const trigger = (menuAnchor ?? primary).current;
        if (!trigger) return;
        setAction(choice);
        writeView(scope, key, choice);
        choose(choice, trigger);
      }}
    >
      {uiT(labels[choice])}
    </MenuItem>
  ));
  if (menuAnchor) return <>{items}</>;
  // An unavailable remembered action falls back to New chat, always enabled.
  const shown = enabled(action) ? action : "chat";
  const Icon = icons[shown];
  const label = uiT(inLabels[shown], { p0: name });
  const primaryProps = {
    ref: primary,
    "aria-label": label,
    title: label,
    onClick: (event) => choose(shown, event.currentTarget),
    children: <Icon aria-hidden="true" />,
  } satisfies ButtonProps;
  return (
    <SplitButton
      {...primaryProps}
      variant="ghost"
      size="sm"
      icon
      menuLabel={uiT("New options in {0}", { p0: name })}
      menu={items}
    />
  );
}
