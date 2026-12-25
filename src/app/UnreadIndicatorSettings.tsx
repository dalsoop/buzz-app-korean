// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../shared/i18n/uiTranslation";
import { SettingsGroup } from "../shared/design-system/ui/SettingsGroup";
import { InlineHeader } from "../shared/design-system/ui/Header";
import { ToastNotice } from "../shared/design-system/ui/Toast";
import { useSyncExternalStore } from "react";
import type { UnreadIndicator } from "../features/notifications/indicator";
import { Button } from "../shared/design-system/ui/Button";
import { SwitchPreferenceRow } from "../shared/design-system/ui/SwitchPreferenceRow";
import { usePermissionCheck } from "./usePermissionCheck";

export function UnreadIndicatorSettings({
  indicator,
  active = true,
}: {
  indicator: UnreadIndicator;
  active?: boolean;
}) {
  useUiLanguage();

  const state = useSyncExternalStore(indicator.subscribe, indicator.snapshot);
  const [checking, checkPermission] = usePermissionCheck(indicator.refresh);
  if (!indicator.available) return null;
  return (
    <div className="space-y-3">
      <InlineHeader title={uiT("Dock unread badge")} />
      <SettingsGroup>
        <SwitchPreferenceRow
          label={uiT("Show a dot for other unread messages")}
          description={uiT("The badge counts Activity. This adds a dot for everything else.")}
          checked={state.unreadDot}
          onCheckedChange={indicator.setUnreadDot}
        />
      </SettingsGroup>
      <SettingsGroup layout="form">
        {state.permission === "unavailable" && (
          <p className="text-body-sm text-subtle">{uiT("Dock badges require a bundled macOS app and aren’t available from the development server.")}</p>
        )}
        {state.permission !== "unavailable" && (
          <p role="status" className="text-body-sm text-muted">
            {state.requesting
              ? uiT("Waiting for system permission…")
              : {
                  default:
                    uiT("Allow notifications and badges to show the unread dot."),
                  setup: uiT("Set up Dock badges to show the unread dot."),
                  enabled: uiT("GUJO Chat can show Dock badges."),
                  disabled: uiT("Dock badges for GUJO Chat are off in System Settings."),
                  denied: uiT("Notifications for GUJO Chat are off in System Settings."),
                }[state.permission]}
          </p>
        )}
        {state.permission !== "unavailable" && (
          <div className="flex flex-wrap gap-2">
            {(state.permission === "default" ||
              state.permission === "setup") && (
              <Button
                type="button"
                disabled={state.requesting}
                onClick={() => void indicator.request()}
              >
                {state.permission === "setup"
                  ? uiT("Set up Dock badges")
                  : uiT("Allow notifications and badges")}
              </Button>
            )}
            {(state.permission === "disabled" ||
              state.permission === "denied") && (
              <Button type="button" onClick={indicator.openSettings}>{uiT("Open System Settings")}</Button>
            )}
            <Button
              type="button"
              disabled={state.requesting}
              loading={checking}
              onClick={checkPermission}
            >{uiT("Check Dock permission")}</Button>
          </div>
        )}
      </SettingsGroup>
      {active && state.error && (
        <ToastNotice title={uiT("Dock badge unavailable")} description={state.error} />
      )}
    </div>
  );
}
