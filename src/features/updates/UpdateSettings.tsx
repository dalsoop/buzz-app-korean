// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { Accordion } from "../../shared/design-system/ui/Accordion";
import {
  buildIdentity,
  describeBuildIdentity,
  type BuildIdentity,
} from "../../shared/build-identity";
import { Button } from "../../shared/design-system/ui/Button";
import { EmptyState } from "../../shared/design-system/ui/EmptyState";
import { ArrowsClockwiseIcon } from "../../shared/design-system/icons";
import { Header } from "../../shared/design-system/ui/Header";
import { SettingsGroup } from "../../shared/design-system/ui/SettingsGroup";
import { Select } from "../../shared/design-system/ui/Select";
import { blockedUpdateMessage, type Updates } from "./updates";

export function UpdateSettings({
  updates,
  active,
}: {
  updates: Updates;
  active: boolean;
}) {
  useUiLanguage();

  const frontendIdentity = buildIdentity(
    import.meta.env.VITE_BUZZ_FRONTEND_SOURCE_REVISION,
    import.meta.env.VITE_BUZZ_FRONTEND_SOURCE_STATE,
  );
  const status = useSyncExternalStore(
    updates.subscribe,
    updates.snapshot,
    updates.snapshot,
  );
  const channel = useSyncExternalStore(
    updates.subscribe,
    updates.channelSnapshot,
    updates.channelSnapshot,
  );
  const selected = channel.channels.find(
    (option) => option.id === channel.selected,
  );
  useEffect(
    () => (active ? updates.showInline() : undefined),
    [active, updates],
  );
  // Browser builds have no native version; leave it unset there.
  const [version, setVersion] = useState<string | null>(null);
  const [nativeIdentity, setNativeIdentity] = useState<BuildIdentity>(() =>
    buildIdentity(null, null),
  );
  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    getVersion()
      .then((found) => {
        if (!cancelled) setVersion(found);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    invoke<BuildIdentity>("get_build_identity")
      .then((identity) => {
        if (!cancelled)
          setNativeIdentity(buildIdentity(identity?.revision, identity?.state));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  const pending = [
    "checking",
    "available",
    "downloading",
    "installing",
  ].includes(status.state);
  const messages = {
    idle: selected
      ? uiT("Check for the current release on {0}.", { p0: selected.label })
      : "Check if a new version is available.",
    checking: "Checking for updates…",
    "up-to-date": selected
      ? uiT("You're on the current version for {0}.", { p0: selected.label })
      : "You're on the latest version.",
    blocked:
      status.state === "blocked" ? blockedUpdateMessage(status.version) : "",
    unavailable:
      "Automatic updates aren't available on this build. Download the latest release manually.",
    available: uiT("Preparing update…"),
    downloading: "Downloading update…",
    installing:
      status.state === "installing"
        ? {
            checking: "Checking for updates…",
            downloading: `Downloading ${status.version}…`,
            installing: "Installing update…",
          }[status.step]
        : "",
    ready:
      status.state === "ready"
        ? status.isOlder
          ? uiT("Version {0} is older than your installed version. GUJO Chat will restart.", { p0: status.version })
          : uiT("Version {0} is ready to install. GUJO Chat will restart.", { p0: status.version })
        : "",
    error: "",
  };
  const label =
    status.state === "ready" || status.state === "installing"
      ? status.isOlder
        ? uiT("Install older version")
        : uiT("Update now")
      : status.state === "error"
        ? uiT("Retry")
        : status.state === "up-to-date" ||
            status.state === "unavailable" ||
            status.state === "blocked"
          ? uiT("Check again")
          : uiT("Check for updates");
  return (
    <section aria-labelledby="update-settings-title">
      <Header id="update-settings-title" title={uiT("Software updates")} />
      <div className="grid gap-section-gap">
        {channel.channels.length > 0 && (
          <SettingsGroup>
            <Select
              label={uiT("Update channel")}
              variant="preference"
              value={channel.selected}
              placeholder={uiT("Choose a channel")}
              description={uiT("Choose a channel, then check for updates. You decide when to install.")}
              error={channel.error}
              disabled={["available", "downloading", "installing"].includes(
                status.state,
              )}
              groups={[
                {
                  label: "",
                  options: channel.channels.map((option) => ({
                    value: option.id,
                    label: option.label,
                  })),
                },
              ]}
              onValueChange={updates.selectChannel}
            />
          </SettingsGroup>
        )}
        <EmptyState
          icon={<ArrowsClockwiseIcon />}
          title={version ? uiT("Version {0}", { p0: version }) : uiT("Update status")}
          description={
            <span role="status">
              {status.state === "error" ? (
                <span className="error">{uiT("Update failed: {0}", { p0: status.message })}</span>
              ) : (
                messages[status.state]
              )}
            </span>
          }
          action={
            <Button
              type="button"
              loading={pending}
              disabled={channel.channels.length > 0 && !channel.selected}
              onClick={() =>
                void (status.state === "ready"
                  ? updates.installAndRelaunch(status)
                  : updates.checkForUpdate())
              }
            >
              {label}
            </Button>
          }
        />
      </div>
      {isTauri() && (
        <Accordion
          variant="settings"
          items={[
            {
              value: "Build details",
              title: uiT("Build details"),
              content: (
                <div className="grid gap-2 text-body-sm wrap-anywhere">
                  <p>{uiT("Native image source: ")}{describeBuildIdentity(nativeIdentity)}
                  </p>
                  <p>{uiT("Loaded frontend source:")}{" "}
                    {describeBuildIdentity(frontendIdentity)}
                  </p>
                </div>
              ),
            },
          ]}
        />
      )}
    </section>
  );
}
