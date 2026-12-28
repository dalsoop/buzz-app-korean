// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiT } from "../../shared/i18n/uiTranslation";
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { useUiLanguage } from "../../shared/i18n/uiTranslation";
import { useState } from "react";
import { InlineHeader } from "../../shared/design-system/ui/Header";
import { SettingsGroup } from "../../shared/design-system/ui/SettingsGroup";
import { SwitchPreferenceRow } from "../../shared/design-system/ui/SwitchPreferenceRow";
import {
  setOpenGitHubLinksInBuzz,
  useOpenGitHubLinksInBuzz,
} from "./link-preference";

export function LinkSettings({ active }: { active(): boolean }) {
  useUiLanguage();

  const enabled = useOpenGitHubLinksInBuzz();
  const [error, setError] = useState(false);
  return (
    <section aria-label={uiT("GitHub link settings")}>
      <InlineHeader title={uiT("Links")} />
      <SettingsGroup>
        <SwitchPreferenceRow
          label={uiT("Open GitHub links in GUJO Chat")}
          description={uiT("Open supported GitHub links in a side panel. Turn off to use your browser. This applies to all communities on this device.")}
          checked={enabled}
          onCheckedChange={(next) => {
            if (!active()) return;
            try {
              setOpenGitHubLinksInBuzz(next);
              setError(false);
            } catch {
              setError(true);
            }
          }}
        />
      </SettingsGroup>
      {error && (
        <p role="alert" className="text-body-sm text-danger">{uiT("Your choice could not be saved. Try changing it again.")}</p>
      )}
    </section>
  );
}
