// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiShown } from "../../shared/i18n/uiShown";
import { uiT } from "../../shared/i18n/uiTranslation";
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { useUiLanguage } from "../../shared/i18n/uiTranslation";
import { useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ArrowsOutIcon,
  MinusIcon,
  XIcon,
} from "../../shared/design-system/icons";
import { IconButton } from "../../shared/design-system/ui/IconButton";

declare global {
  interface Window {
    /** Native document-start policy; absent in browser previews. */
    __BUZZ_WINDOW_CONTROLS__?: { minimize: boolean; maximize: boolean };
  }
}

export function hasIntegratedWindowControls() {
  return isTauri() && /^(Linux|Win)/i.test(navigator.platform);
}

/** App-owned chrome shared by the shell and pre-identity screen. */
export function WindowControls() {
  useUiLanguage();

  const [error, setError] = useState<string>();
  if (!hasIntegratedWindowControls()) return null;
  const run = async (action: () => Promise<void>) => {
    setError(undefined);
    try {
      await action();
    } catch {
      setError(uiT("Window action failed. Try again."));
    }
  };
  return (
    <fieldset
      className="flex shrink-0 items-center gap-1"
      aria-label={uiT("Window controls")}
    >
      {error && (
        <span role="alert" className="text-body-sm">
          {uiShown(error)}
        </span>
      )}
      {window.__BUZZ_WINDOW_CONTROLS__?.minimize !== false && (
        <IconButton
          hint="familiar"
          aria-label={uiT("Minimize window")}
          title={uiT("Minimize window")}
          size="toolbar"
          icon={<MinusIcon size={16} />}
          onClick={() => void run(() => getCurrentWindow().minimize())}
        />
      )}
      {window.__BUZZ_WINDOW_CONTROLS__?.maximize !== false && (
        <IconButton
          hint="familiar"
          aria-label={uiT("Maximize or restore window")}
          title={uiT("Maximize or restore window")}
          size="toolbar"
          icon={<ArrowsOutIcon size={16} />}
          onClick={() => void run(() => getCurrentWindow().toggleMaximize())}
        />
      )}
      <IconButton
        hint="familiar"
        aria-label={uiT("Close window")}
        title={uiT("Close window")}
        size="toolbar"
        icon={<XIcon size={16} />}
        onClick={() => void run(() => getCurrentWindow().close())}
      />
    </fieldset>
  );
}
