// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiShown } from "../../shared/i18n/uiShown";
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import type { AudioSettingsState } from "../../features/huddle/audio-settings";
import { Button } from "../../shared/design-system/ui/Button";
import { GearIcon } from "../../shared/design-system/icons";
import { IconButton } from "../../shared/design-system/ui/IconButton";
import { Select } from "../../shared/design-system/ui/Select";
import {
  PopoverRoot,
  PopoverTrigger,
  PopoverPopup,
  PopoverTitle,
} from "../../shared/design-system/ui/Popover";

export function HuddleAudioSettings({
  state,
  compact = false,
  quiet = false,
  refresh,
  select,
}: {
  state: AudioSettingsState | undefined;
  compact?: boolean;
  quiet?: boolean;
  refresh(): void;
  select(kind: "input" | "output", id: string): void;
}) {
  useUiLanguage();

  return (
    <PopoverRoot>
      <PopoverTrigger
        render={
          <IconButton
            size={compact ? "toolbar" : "large"}
            shape={compact ? "control" : "round"}
            variant={compact || quiet ? "ghost" : "subtle"}
            aria-label={uiT("Audio settings")}
            title={uiT("Audio settings")}
            icon={
              <GearIcon
                size={compact ? 16 : 22}
                className={quiet ? "text-secondary" : undefined}
              />
            }
          />
        }
      />
      <PopoverPopup align="start" size="compact">
        <div className="flex flex-col gap-3">
          <PopoverTitle>{uiT("Audio settings")}</PopoverTitle>
          {state ? (
            <>
              {(["input", "output"] as const).map((kind) => {
                const devices = kind === "input" ? state.inputs : state.outputs;
                const selected = state[kind];
                const unavailable =
                  selected && !devices.some((device) => device.id === selected);
                return (
                  <Select
                    key={kind}
                    label={kind === "input" ? uiT("Microphone") : uiT("Speakers")}
                    variant="field"
                    value={selected}
                    readOnly={state.busy}
                    disabled={kind === "output" && !state.outputSupported}
                    description={
                      kind === "output" && !state.outputSupported
                        ? uiT("Uses your system’s selected speakers.")
                        : undefined
                    }
                    groups={[
                      {
                        label: "",
                        options: [
                          { value: "", get label() { return uiT("System default"); } },
                          ...devices.map((device) => ({
                            value: device.id,
                            label: device.label,
                          })),
                          ...(unavailable
                            ? [
                                {
                                  value: selected,
                                  label: "Unavailable device",
                                  disabled: true,
                                },
                              ]
                            : []),
                        ],
                      },
                    ]}
                    onValueChange={(id) => select(kind, id)}
                  />
                );
              })}
              {state.busy && (
                <p role="status" className="text-caption text-secondary">{uiT("Switching device…")}</p>
              )}
              {state.error && (
                <>
                  <p role="alert" className="text-caption text-secondary">
                    {uiShown(state.error)}
                  </p>
                  <Button size="sm" loading={state.loading} onClick={refresh}>{uiT("Refresh audio devices")}</Button>
                </>
              )}
            </>
          ) : (
            <p role="status" className="text-body-sm text-secondary">{uiT("Audio settings aren’t available for this call.")}</p>
          )}
        </div>
      </PopoverPopup>
    </PopoverRoot>
  );
}
