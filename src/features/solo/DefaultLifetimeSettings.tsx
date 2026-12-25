// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiShown } from "../../shared/i18n/uiShown";
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { useState } from "react";
import {
  CHANNEL_DURATIONS,
  channelDurationLabel,
} from "../../bundled/channels/ChannelDurationField";
import { Select } from "../../shared/design-system/ui/Select";
import { SettingsGroup } from "../../shared/design-system/ui/SettingsGroup";
import { useDefaultLifetime, writeDefaultLifetime } from "./default-lifetime";

/** The lifetime New chat starts Solo chats with, saved as soon as it
 * changes. The same choices as a chat's own lifetime setting. */
export function DefaultLifetimeSettings({ scope }: { scope: string }) {
  useUiLanguage();

  const ttlSeconds = useDefaultLifetime(scope);
  const [error, setError] = useState("");
  return (
    <SettingsGroup>
      <Select
        variant="preference"
        label={uiT("New Solo chats")}
        description={uiT("Chats you start with New chat in this community begin with this lifetime. You can change it in a chat’s settings.")}
        value={ttlSeconds === undefined ? "ongoing" : String(ttlSeconds)}
        valueLabel={
          ttlSeconds === undefined
            ? uiT("Ongoing")
            : uiT("Temporary, {0}", { p0: channelDurationLabel(ttlSeconds) })
        }
        error={uiShown(error || undefined)}
        groups={[
          {
            label: "",
            options: [
              {
                value: "ongoing",
                get label() { return uiT("Ongoing"); },
                get description() { return uiT("No automatic archive."); },
              },
              ...CHANNEL_DURATIONS.map((seconds) => ({
                value: String(seconds),
                label: uiT("Temporary, {0}", { p0: channelDurationLabel(seconds) }),
                description: uiT("Archives after {0} without activity.", { p0: channelDurationLabel(seconds) }),
              })),
            ],
          },
        ]}
        onValueChange={(value) => {
          setError(
            writeDefaultLifetime(
              scope,
              value === "ongoing" ? undefined : Number(value),
            )
              ? ""
              : "Couldn’t save this on this device. Try again.",
          );
        }}
      />
    </SettingsGroup>
  );
}
