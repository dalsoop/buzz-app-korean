// Modified by dalsoop for the unofficial Buzz KO port; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { LinkIcon } from "../../shared/design-system/icons";
import { MenuIcon, MenuItem } from "../../shared/design-system/ui/Menu";
import { useToastNotification } from "../../shared/design-system/ui/Toast";
import { writeClipboardText } from "../../shared/clipboard";

/** The link carries no community; it opens in the recipient's selected one. */
export function ChannelCopyLinkMenuItem({ channelId }: { channelId: string }) {
  useUiLanguage();

  const notify = useToastNotification();
  return (
    <MenuItem
      onClick={() =>
        writeClipboardText(
          `buzz://channel/${encodeURIComponent(channelId)}`,
        ).then(
          () => notify("Link copied.", "success"),
          () => notify("Couldn’t copy the link.", "error"),
        )
      }
    >
      <MenuIcon>
        <LinkIcon size={14} />
      </MenuIcon>{uiT("Copy link")}</MenuItem>
  );
}
