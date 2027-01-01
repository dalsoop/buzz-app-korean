// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiShown } from "../../shared/i18n/uiShown";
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
import { STORE_PAGE, STORE_UPDATES } from "./store-updates";
import { Input } from "../../shared/design-system/ui/Input";
import { PreferenceRow } from "../../shared/design-system/ui/PreferenceRow";
import { SwitchPreferenceRow } from "../../shared/design-system/ui/SwitchPreferenceRow";
import { SettingsSectionLink } from "../navigation/SettingsSectionLink";
import { autoResumes } from "../agents/auto-resume";
import type { AgentStore } from "../agents/store";
import { blockedUpdateMessage, type Updates } from "./updates";
import {
  DEFAULT_INSTALL_TIME,
  validInstallTime,
  type InstallSchedule,
} from "./schedule";

const noSchedule = () => () => {};
const noScheduleState = () => null;

export function UpdateSettings({
  updates,
  schedule,
  agentStorage,
  onSection,
  draftsListed = true,
  active,
}: {
  updates: Updates;
  schedule?: InstallSchedule | undefined;
  agentStorage?: AgentStore | undefined;
  onSection?: ((section: string) => void) | undefined;
  /** Whether Drafts & sent is on, to list unsent drafts after a restart. */
  draftsListed?: boolean;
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
  const refresh = useSyncExternalStore(
    updates.subscribe,
    updates.refreshSnapshot,
    updates.refreshSnapshot,
  );
  const scheduled = useSyncExternalStore(
    schedule?.subscribe ?? noSchedule,
    schedule?.snapshot ?? noScheduleState,
    schedule?.snapshot ?? noScheduleState,
  );
  // Read again each time the section opens, after a change in Agent setup.
  const [resumes, setResumes] = useState(() =>
    agentStorage ? autoResumes(agentStorage) : true,
  );
  useEffect(() => {
    if (active && agentStorage) setResumes(autoResumes(agentStorage));
  }, [active, agentStorage]);
  const [draftTime, setDraftTime] = useState<string | null>(null);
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
      : uiT("Check if a new version is available."),
    checking: uiT("Checking for updates…"),
    "up-to-date": selected
      ? uiT("You're on the current version for {0}.", { p0: selected.label })
      : uiT("You're on the latest version."),
    blocked:
      status.state === "blocked"
        ? uiShown(blockedUpdateMessage(status.version))
        : "",
    unavailable: uiT(STORE_UPDATES),
    available: uiT("Preparing update…"),
    downloading: uiT("Downloading update…"),
    installing:
      status.state === "installing"
        ? {
            checking: uiT("Checking for updates…"),
            downloading: uiT("Downloading {0}…", { p0: status.version }),
            installing: uiT("Installing update…"),
            restarting: uiT(
              "Version {0} is installed. GUJO Chat will restart when it's idle.",
              { p0: status.version },
            ),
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
  // The installed update can wait a long time for agents to go idle, so
  // there is no action to show, not even a busy one.
  const awaitingRestart =
    status.state === "installing" && status.step === "restarting";
  const label =
    status.state === "ready" || status.state === "installing"
      ? status.isOlder
        ? uiT("Install older version")
        : uiT("Update now")
      : status.state === "error"
        ? uiT("Retry")
        : status.state === "up-to-date" || status.state === "blocked"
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
        {isTauri() &&
          schedule &&
          scheduled &&
          status.state !== "unavailable" && (
            <SettingsGroup>
              <SwitchPreferenceRow
                label={uiT("Install updates automatically")}
                description={uiT(
                  "Every day at the time you choose, GUJO Chat installs the latest update and restarts.",
                )}
                checked={scheduled.time !== null}
                onCheckedChange={(on) =>
                  schedule.setTime(on ? DEFAULT_INSTALL_TIME : null)
                }
                feedback={
                  scheduled.error ? (
                    <p role="alert" className="error text-body-sm">
                      {uiShown(scheduled.error)}
                    </p>
                  ) : scheduled.time !== null && !resumes ? (
                    <p className="text-body-sm text-subtle">
                      {uiT(
                        "Interrupted agents will wait for you to resume them after the update. Turn on automatic resume in ",
                      )}
                      <SettingsSectionLink section="agents" open={onSection}>
                        {uiT("Agent setup")}
                      </SettingsSectionLink>
                      .
                    </p>
                  ) : undefined
                }
              />
              {scheduled.time !== null && (
                <PreferenceRow
                  title={uiT("Install time")}
                  subtitle={uiT(
                    "If your computer is asleep then, GUJO Chat installs when it wakes, up to 2 hours later.",
                  )}
                  controlId="update-install-time"
                  feedback={
                    draftsListed ? undefined : (
                      <p className="text-body-sm text-subtle">
                        {uiT(
                          "Updates are skipped while you have unsent drafts. Turn on Drafts & sent in ",
                        )}
                        <SettingsSectionLink section="plugins" open={onSection}>
                          {uiT("Manage plugins")}
                        </SettingsSectionLink>
                        .
                      </p>
                    )
                  }
                  trailing={(labelProps) => (
                    <Input
                      {...labelProps}
                      id="update-install-time"
                      type="time"
                      controlSize="sm"
                      value={draftTime ?? scheduled.time ?? ""}
                      onChange={(event) => {
                        const next = event.target.value;
                        // Only a partly typed time waits as a draft.
                        if (validInstallTime(next)) {
                          schedule.setTime(next);
                          setDraftTime(null);
                        } else setDraftTime(next);
                      }}
                      onBlur={() => setDraftTime(null)}
                    />
                  )}
                />
              )}
            </SettingsGroup>
          )}
        <EmptyState
          icon={<ArrowsClockwiseIcon />}
          title={version ? uiT("Version {0}", { p0: version }) : uiT("Update status")}
          description={
            <span role="status">
              {status.state === "error" ? (
                <span className="error">{uiT("Update failed: {0}", { p0: uiShown(status.message) })}</span>
              ) : (
                messages[status.state]
              )}
              {status.state === "ready" && refresh && (
                <>
                  {" "}
                  {refresh.state === "error" ? (
                    <span className="error">
                      {uiT("Update check failed: {0}", {
                        p0: uiShown(refresh.message),
                      })}
                    </span>
                  ) : (
                    {
                      checking: uiT("Checking for a newer update…"),
                      downloading: uiT("Downloading {0}…", {
                        p0: refresh.state === "downloading" ? refresh.version : "",
                      }),
                      newest: uiT("It's the newest release."),
                    }[refresh.state]
                  )}
                </>
              )}
            </span>
          }
          action={
            status.state === "unavailable" ? (
              <Button
                nativeButton={false}
                render={<a href={STORE_PAGE} target="_blank" rel="noreferrer" />}
              >
                {uiT("See the latest version in the store")}
              </Button>
            ) : (
              !awaitingRestart && (
                <>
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
                  {status.state === "ready" && (
                    <Button
                      type="button"
                      loading={
                        refresh?.state === "checking" ||
                        refresh?.state === "downloading"
                      }
                      onClick={() => void updates.checkForUpdate()}
                    >
                      {uiT("Check for updates")}
                    </Button>
                  )}
                </>
              )
            )
          }
        />
      </div>
      {isTauri() && (
        <Accordion
          variant="settings"
          items={[
            {
              value: "Build details",
              triggerLabel: uiT("Build details"),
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
