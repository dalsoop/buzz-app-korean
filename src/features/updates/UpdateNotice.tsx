// Modified by dalsoop for the unofficial Buzz KO port; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { useSyncExternalStore } from "react";
import { Button } from "../../shared/design-system/ui/Button";
import { ToastNotice } from "../../shared/design-system/ui/Toast";
import { blockedUpdateMessage, type Updates } from "./updates";

/** Reports a failed install and its retry outside Settings; the top-bar action offers ready updates. */
export function UpdateNotice({ updates }: { updates: Updates }) {
  useUiLanguage();

  const status = useSyncExternalStore(
    updates.subscribe,
    updates.snapshot,
    updates.snapshot,
  );
  const inline = useSyncExternalStore(
    updates.subscribe,
    updates.inlineVisible,
    updates.inlineVisible,
  );
  const recovery = useSyncExternalStore(
    updates.subscribe,
    updates.noticeRecovery,
    updates.noticeRecovery,
  );
  const channel = useSyncExternalStore(
    updates.subscribe,
    updates.channelSnapshot,
    updates.channelSnapshot,
  );
  if (!recovery || inline) return null;
  const { state } = status;
  const descriptions = {
    idle: "",
    ready: "",
    installing: "",
    checking: "Checking for updates...",
    available: "Preparing update...",
    downloading: "Downloading update...",
    "up-to-date": channel.selected
      ? "You're on the current version for your update channel."
      : "You're on the latest version.",
    blocked: state === "blocked" ? blockedUpdateMessage(status.version) : "",
    unavailable:
      "Automatic updates aren't available on this build. Download the latest release manually.",
    error: "",
  };
  return (
    <ToastNotice
      title={state === "error" ? "Update failed" : uiT("Software Updates")}
      description={
        status.state === "error" ? status.message : descriptions[state]
      }
      tone={state === "error" ? "error" : "info"}
      onDismiss={updates.dismissNotice}
      closeLabel={uiT("Dismiss update notification")}
    >
      <Button
        type="button"
        size="sm"
        loading={["checking", "available", "downloading"].includes(state)}
        onClick={() => void updates.checkForUpdate()}
      >{uiT("Retry")}</Button>
    </ToastNotice>
  );
}
