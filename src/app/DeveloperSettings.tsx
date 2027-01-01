// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiShown } from "../shared/i18n/uiShown";
import { uiT, useUiLanguage } from "../shared/i18n/uiTranslation";
import styles from "./DeveloperSettings.module.css";
import { SettingsGroup } from "../shared/design-system/ui/SettingsGroup";
import { Header, InlineHeader } from "../shared/design-system/ui/Header";
import { PreferenceRow } from "../shared/design-system/ui/PreferenceRow";
import { Button } from "../shared/design-system/ui/Button";
import { writeClipboardText } from "../shared/clipboard";
import { CopyLabel, useCopyFeedback } from "../shared/CopyFeedback";
import { freezeArray } from "../shared/freeze-array";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Select } from "../shared/design-system/ui/Select";
import {
  developerSettings,
  isLogLevel,
  logLevel,
  LOG_LEVELS,
  subscribeLogLevel,
} from "../features/developer/logging";
import { clientMetrics } from "../features/developer/client-metrics";
import { ClientMetricsPanel } from "./ClientMetricsPanel";
import { SwitchPreferenceRow } from "../shared/design-system/ui/SwitchPreferenceRow";
import {
  importScenario,
  setImportScenario,
  subscribeImportScenario,
  type ImportScenario,
} from "../features/developer/agent-import-scenario";
import {
  activityV1BuildMode,
  activityV1Mode,
  setActivityV1ModeOverride,
  subscribeActivityV1Mode,
  type ActivityV1Mode,
} from "../features/relay/activity-flag";
import {
  formatShadowReportForCopy,
  SHADOW_MISMATCH_KINDS,
  type ShadowDiagnosticMismatch,
  type ShadowReportRegistry,
} from "../features/relay/activity-shadow";

const UNREAD_MODES: readonly ActivityV1Mode[] = ["off", "shadow", "on"];

const EMPTY_RECENT: readonly ShadowDiagnosticMismatch[] = freezeArray([]);
const noopSubscribe = () => () => {};

/** "other-device-read" -> "Other device read". */
const titleCase = (value: string) => {
  const words = value.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

function Metrics({
  items,
}: {
  items: readonly (readonly [label: string, value: string | number])[];
}) {
  return (
    <dl className={styles.metrics}>
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-body-sm text-muted">{label}</dt>
          <dd className="m-0 text-heading tabular-nums">
            {typeof value === "number"
              ? Number.isFinite(value)
                ? value.toLocaleString()
                : "–"
              : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function UnreadSourceSection({
  shadowReports,
}: {
  shadowReports?: ShadowReportRegistry | undefined;
}) {
  useUiLanguage();

  const buildMode = activityV1BuildMode();
  const buildAllowsOverride = buildMode !== "off";
  const mode = useSyncExternalStore(subscribeActivityV1Mode, activityV1Mode);
  const subscribe = shadowReports?.subscribe ?? noopSubscribe;
  const report = useSyncExternalStore(subscribe, () =>
    shadowReports?.snapshot(),
  );
  const recent = useSyncExternalStore(
    subscribe,
    () => shadowReports?.recentMismatches() ?? EMPTY_RECENT,
  );
  const copy = useCopyFeedback({ reportsRefusal: true });
  const { health } = report ?? {};

  return (
    <section aria-labelledby="unread-source-title" className="space-y-2">
      <InlineHeader
        id="unread-source-title"
        title={uiT("Unread source")}
        subtitle={uiT("Relay /buzz/v1 unread shadow comparison and mode override.")}
      />
      <SettingsGroup layout="form">
        <PreferenceRow
          title={uiT("Mode")}
          subtitle={
            buildAllowsOverride
              ? uiT("Build default: {0}. Applies on reload or new session. Switching off and back on leaves the relay behind, since one-time carryover has already run.", { p0: buildMode })
              : uiT("Locked to Off in this build.")
          }
          trailing={
            <Select
              label={uiT("Unread source mode")}
              variant="compact"
              value={mode}
              disabled={!buildAllowsOverride}
              onValueChange={(value) => {
                const next = UNREAD_MODES.find((item) => item === value);
                if (next) setActivityV1ModeOverride(next);
              }}
              groups={[
                {
                  label: "",
                  options: UNREAD_MODES.map((value) => ({
                    value,
                    label: titleCase(value),
                  })),
                },
              ]}
            />
          }
        />
        {report && health ? (
          <Metrics
            items={[
              [uiT("Relay"), report.relay],
              [uiT("Carryover"), report.carryover],
              [uiT("Writes applied"), health.writes.applied],
              [uiT("Writes held"), health.writes.held],
              [
                uiT("Settle p50 / p95"),
                health.settleMs.count > 0
                  ? `${Math.round(health.settleMs.p50)} / ${Math.round(health.settleMs.p95)} ms`
                  : "–",
              ],
              ...SHADOW_MISMATCH_KINDS.map(
                (kind) => [titleCase(kind), report.kinds[kind]] as const,
              ),
            ]}
          />
        ) : (
          <p className="m-0 text-body-sm text-muted">
            {uiT("No active shadow report for this session.")}
          </p>
        )}
        <div className={styles.actions}>
          <Button
            variant="outline"
            size="sm"
            aria-label={uiT("Copy report")}
            disabled={copy.pending}
            focusableWhenDisabled
            onClick={() =>
              void copy.copy(() =>
                writeClipboardText(formatShadowReportForCopy(report, recent)),
              )
            }
          >
            <CopyLabel
              label={uiT("Copy report")}
              copied={copy.copied}
              failed={copy.failed}
            />
          </Button>
          {copy.status}
        </div>
        {recent.length > 0 && (
          <div className={styles.history}>
            <table>
              <thead>
                <tr>
                  <th>{uiT("Conversation")}</th>
                  <th>{uiT("Scope")}</th>
                  <th>{uiT("Direction")}</th>
                  <th>{uiT("Kind")}</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((entry) => (
                  <tr
                    key={`${entry.at}-${entry.scope}-${entry.direction}-${entry.kind}-${entry.channelId ?? ""}-${entry.rootId ?? ""}`}
                  >
                    <td className="text-body-sm">
                      {entry.name ?? entry.scope}
                    </td>
                    <td className="text-body-sm text-muted">{entry.scope}</td>
                    <td className="text-body-sm text-muted">
                      {entry.direction}
                    </td>
                    <td className="text-body-sm">{titleCase(entry.kind)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SettingsGroup>
    </section>
  );
}

const IMPORT_SCENARIOS: readonly { value: ImportScenario; label: string }[] = [
  { value: "off", get label() { return uiT("Real data"); } },
  { value: "none", get label() { return uiT("Nothing to import"); } },
  { value: "both", get label() { return uiT("Other communities and old GUJO Chat"); } },
  { value: "communities", get label() { return uiT("Other communities only"); } },
  { value: "old", get label() { return uiT("GUJO Chat (Legacy) only"); } },
];

type BrokerStats = {
  queries: number;
  errors: number;
  media: number;
  connects: number;
};

const STATS_POLL_MS = 5000;

/** Only the pinned development broker serves /api/relay/*. Missing stats in
 * that environment are normal, not an error. */
async function fetchStats(): Promise<BrokerStats | undefined> {
  try {
    const res = await fetch("/api/relay/stats");
    if (!res.ok) return undefined;
    return (await res.json()) as BrokerStats;
  } catch {
    return undefined;
  }
}

export function DeveloperSettings({
  shadowReports,
}: {
  shadowReports?: ShadowReportRegistry | undefined;
} = {}) {
  useUiLanguage();
  const level = useSyncExternalStore(subscribeLogLevel, logLevel);
  const scenario = useSyncExternalStore(
    subscribeImportScenario,
    importScenario,
  );
  const [settingsReady, setSettingsReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [settingsError, setSettingsError] = useState<string>();
  useEffect(() => {
    let alive = true;
    void developerSettings()
      .then(() => {
        if (alive) setSettingsReady(true);
      })
      .catch(() => {
        if (alive)
          setSettingsError(
            "Runtime settings require the local development server.",
          );
      });
    return () => {
      alive = false;
    };
  }, []);
  async function saveLevel(value: string) {
    if (!isLogLevel(value)) return;
    setSaving(true);
    setSettingsError(undefined);
    try {
      await developerSettings(value);
    } catch {
      setSettingsError("Log level wasn’t saved. Try again.");
    } finally {
      setSaving(false);
    }
  }
  const brokerAvailable = import.meta.env.VITE_BUZZ_LIVE === "1";
  const [stats, setStats] = useState<BrokerStats>();

  useEffect(() => {
    if (!brokerAvailable) return;
    let alive = true;
    async function poll() {
      const next = await fetchStats();
      if (alive) setStats(next);
    }
    void poll();
    const timer = setInterval(poll, STATS_POLL_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <section aria-labelledby="developer-settings-title">
      <Header
        id="developer-settings-title"
        title={uiT("Developer")}
        subtitle={uiT("Activity and diagnostics for this session.")}
      />
      <div className="grid grid-cols-1 gap-section-gap">
        {brokerAvailable && (
          <section aria-labelledby="broker-activity-title">
            <InlineHeader
              id="broker-activity-title"
              title={uiT("Broker activity")}
              subtitle={uiT("Running totals from the local relay broker. Updates every 5 seconds.")}
            />
            <SettingsGroup layout="form">
              {stats ? (
                <Metrics
                  items={[
                    [uiT("Queries"), stats.queries],
                    [uiT("Errors"), stats.errors],
                    [uiT("Media"), stats.media],
                    [uiT("Connections"), stats.connects],
                  ]}
                />
              ) : (
                <p role="status" className="m-0 text-body-sm text-muted">{uiT("Broker stats aren’t available. Start the development relay broker on this origin to view them.")}</p>
              )}
            </SettingsGroup>
          </section>
        )}
        {clientMetrics.enabled && <ClientMetricsPanel />}
        <div className="space-y-2">
          <InlineHeader title={uiT("Runtime settings")} />
          <SettingsGroup layout="form">
            <PreferenceRow
              title={uiT("Log level")}
              subtitle={uiT("Saved for this worktree, including browser relay diagnostics.")}
              trailing={
                <Select
                  label={uiT("Log level")}
                  variant="compact"
                  value={level}
                  disabled={!settingsReady || saving}
                  onValueChange={(value) => void saveLevel(value)}
                  groups={[
                    {
                      label: "",
                      options: Object.keys(LOG_LEVELS).map((value) => ({
                        value,
                        label: titleCase(value),
                      })),
                    },
                  ]}
                />
              }
            />
            <p className="m-0 text-body-sm text-subtle">{uiT("Info shows lifecycle messages; Debug shows every broker HTTP request and relay WebSocket frame; Trace adds safe protocol metadata. Message bodies and credentials are never included.")}</p>
            {settingsError && (
              <p role="alert" className="m-0 text-body-sm text-muted">
                {uiShown(settingsError)}
              </p>
            )}
          </SettingsGroup>
        </div>
        <UnreadSourceSection shadowReports={shadowReports} />
        <div className="space-y-2">
          <InlineHeader
            title={uiT("Agent import")}
            subtitle={uiT("Simulated findings leave agents unchanged. Real data uses actual imports, even when shown as a new community.")}
          />
          <SettingsGroup layout="form">
            <PreferenceRow
              title={uiT("What Import finds")}
              trailing={
                <Select
                  label={uiT("What Import finds")}
                  variant="compact"
                  value={scenario.scenario}
                  onValueChange={(value) => {
                    const next = IMPORT_SCENARIOS.find(
                      (item) => item.value === value,
                    );
                    if (next) setImportScenario({ scenario: next.value });
                  }}
                  groups={[{ label: "", options: [...IMPORT_SCENARIOS] }]}
                />
              }
            />
            <SwitchPreferenceRow
              label={uiT("Show as a new community")}
              description={uiT("The Agents page shows no agents or teams here, as a first visit would.")}
              checked={scenario.empty}
              onCheckedChange={(empty) => setImportScenario({ empty })}
            />
          </SettingsGroup>
        </div>
      </div>
    </section>
  );
}
