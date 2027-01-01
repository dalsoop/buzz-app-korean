// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { useUiLanguage, uiT } from "../../shared/i18n/uiTranslation";
import { useSyncExternalStore } from "react";
import { Button } from "../../shared/design-system/ui/Button";
import { DownloadIcon } from "../../shared/design-system/icons";
import type { Updates } from "./updates";

/** Top-bar restart action, shown while a downloaded update is ready or installing. */
export function UpdateAction({ updates }: { updates: Updates }) {
  useUiLanguage();

  const status = useSyncExternalStore(
    updates.subscribe,
    updates.snapshot,
    updates.snapshot,
  );
  const { state } = status;
  if (state !== "ready" && state !== "installing") return null;
  const action = status.isOlder
    ? uiT("Install older version {0}", { p0: status.version })
    : uiT("Update to {0}", { p0: status.version });
  // While busy, name the step so a newer release found on click is explained.
  const busy =
    state === "installing"
      ? {
          checking: uiT("Checking for updates"),
          downloading: uiT("Downloading {0}", { p0: status.version }),
          installing: uiT("Updating GUJO Chat"),
          restarting: uiT("GUJO Chat will restart when it's idle"),
        }[status.step]
      : null;
  const label = busy ?? uiT("{0}. GUJO Chat will restart.", { p0: action });
  // The spinner hides the label, so it shows only for the install itself.
  const preparing = state === "installing" && status.step !== "installing";
  return (
    <Button
      type="button"
      size="sm"
      variant="prominent"
      aria-label={label}
      title={label}
      loading={state === "installing" && !preparing}
      disabled={preparing}
      focusableWhenDisabled={preparing || undefined}
      aria-busy={preparing || undefined}
      onClick={() => void updates.installAndRelaunch(status)}
    >
      <DownloadIcon size={16} />
      {busy ? `${busy}…` : action}
    </Button>
  );
}
