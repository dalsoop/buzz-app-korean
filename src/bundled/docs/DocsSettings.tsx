// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiShown } from "../../shared/i18n/uiShown";
import { useUiLanguage, uiT } from "../../shared/i18n/uiTranslation";
import { useSyncExternalStore } from "react";
import { Header } from "../../shared/design-system/ui/Header";
import { SettingsGroup } from "../../shared/design-system/ui/SettingsGroup";
import { SwitchPreferenceRow } from "../../shared/design-system/ui/SwitchPreferenceRow";
import type { ImagePreference } from "./image-preference";

export function DocsSettings({
  preference,
  active,
}: {
  preference: ImagePreference;
  active(): boolean;
}) {
  useUiLanguage();

  const { loadExternal, error } = useSyncExternalStore(
    preference.subscribe,
    preference.snapshot,
  );
  return (
    <section aria-label={uiT("Docs settings")}>
      <Header title={uiT("Docs")} />
      <SettingsGroup>
        <SwitchPreferenceRow
          label={uiT("Load external images automatically")}
          description={uiT("Load images hosted outside GUJO Chat in all Docs.")}
          checked={loadExternal}
          onCheckedChange={(checked) => {
            if (active()) preference.set(checked);
          }}
          feedback={error && <span role="alert">{uiShown(error)}</span>}
        />
      </SettingsGroup>
    </section>
  );
}
