// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiShown } from "../../shared/i18n/uiShown";
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Accordion } from "../../shared/design-system/ui/Accordion";
import styles from "./AgentConfigHistory.module.css";
import {
  AgentConfigHistory,
  AgentConfigVersionRow,
} from "./AgentConfigHistory";
import type {
  HistoryPresentation,
  HistorySelection,
} from "./history-presentation";
import {
  incompatibleSettings,
  recalledHistory,
  type History,
} from "./agent-config-history";
import type { Agents, ConfigHistory } from "./service";

/** One settings disclosure; each track keeps its existing history owner. */
export function AgentConfigHistoryRow({
  agents,
  pubkey,
  presentation,
}: {
  agents: Pick<Agents, "configHistory" | "snapshot" | "subscribe">;
  pubkey: string;
  presentation?: HistoryPresentation | undefined;
}) {
  useUiLanguage();

  useSyncExternalStore(agents.subscribe, agents.snapshot);
  const history = agents.configHistory(pubkey);
  return history ? (
    <ConfigHistoryRow
      key={pubkey}
      history={history}
      presentation={presentation}
    />
  ) : null;
}

/** Previous versions of each side `history` has. */
export function ConfigHistoryRow({
  history,
  presentation,
}: {
  history: ConfigHistory;
  presentation?: HistoryPresentation | undefined;
}) {
  useUiLanguage();

  const [localSelection, select] = useState<HistorySelection>();
  const selected = presentation ? presentation.selected : localSelection;
  const setSelected = presentation?.select ?? select;
  const incompatible = incompatibleSettings(history);
  const [expanded, setExpanded] = useState<string[]>(() =>
    selected || presentation?.active || incompatible
      ? ["Previous versions"]
      : [],
  );
  const selectionId = selected?.id;
  const active = presentation?.active;
  useEffect(() => {
    if (selectionId || active || incompatible)
      setExpanded(["Previous versions"]);
  }, [selectionId, active, incompatible]);
  const [counts, setCounts] = useState<
    Partial<Record<"settings" | "instructions", History>>
  >(() =>
    Object.fromEntries(
      history.sides.flatMap((track) => {
        const loaded = recalledHistory(
          history.read,
          track.expected,
          track.head,
          track.version,
        );
        return loaded ? [[track.side, loaded]] : [];
      }),
    ),
  );
  const settingsChanged = useCallback((value: History) => {
    setCounts((current) => ({ ...current, settings: value }));
  }, []);
  const instructionsChanged = useCallback((value: History) => {
    setCounts((current) => ({ ...current, instructions: value }));
  }, []);
  const tracks = history.sides.map(({ side }) => counts[side]);
  const count = tracks.reduce(
    (total, track) => total + (track?.revisions.length ?? 0),
    0,
  );
  const summary = tracks.some(
    (track) => !track || (!track.next && !track.failed),
  )
    ? "Loading versions…"
    : tracks.some((track) => track?.failed)
      ? "Version count unavailable"
      : uiT(count === 1 ? "{0} version" : "{0} versions", {
          p0: `${count.toLocaleString()}${tracks.some((track) => !track?.done) ? "+" : ""}`,
        });
  const revisions = history.sides
    .flatMap((track) => {
      const loaded = counts[track.side];
      const events =
        loaded && (loaded.next || loaded.failed)
          ? loaded.revisions
          : track.head
            ? [track.head]
            : [];
      return events.map((event) => ({ track, event }));
    })
    .sort(
      (a, b) =>
        b.event.created_at - a.event.created_at ||
        a.event.id.localeCompare(b.event.id),
    );
  return (
    <Accordion
      variant="settings"
      keepMounted
      value={expanded}
      onValueChange={setExpanded}
      items={[
        {
          value: "Previous versions",
          triggerLabel: uiT("Previous versions"),
          title: (
            <span className="flex items-center justify-between gap-3 text-body-sm text-left">
              <span data-previous-versions="">{uiT("Previous versions")}</span>
              <span className="text-secondary">{uiShown(summary)}</span>
            </span>
          ),
          content: (
            <div className="grid gap-2">
              <ol className={styles.list} aria-label={uiT("Previous versions")}>
                {revisions.map(({ track, event }) => (
                  <AgentConfigVersionRow
                    key={`${track.side}/${event.id}`}
                    event={event}
                    label={
                      track.side === "settings" ? uiT("Settings") : uiT("Instructions")
                    }
                    head={track.head}
                    expected={track.expected}
                    settings={
                      track.side === "settings" ? history.settings : undefined
                    }
                    onSelect={() =>
                      setSelected({ side: track.side, id: event.id })
                    }
                  />
                ))}
              </ol>
              {history.sides.map(({ side, expected, head, version }) => (
                <AgentConfigHistory
                  key={`${expected.channel}/${expected.d}`}
                  selected={selected?.side === side ? selected.id : undefined}
                  onSelect={(id) => setSelected(id ? { side, id } : undefined)}
                  title={side === "settings" ? uiT("Settings") : uiT("Instructions")}
                  expected={expected}
                  head={head}
                  version={version}
                  read={history.read}
                  {...(side === "settings" && history.settings
                    ? { settings: history.settings }
                    : {})}
                  revertProblem={
                    side === "settings" ? history.settingsProblem : undefined
                  }
                  onRevert={(template) => history.revise(side, template)}
                  onHistoryChange={
                    side === "settings" ? settingsChanged : instructionsChanged
                  }
                />
              ))}
            </div>
          ),
        },
      ]}
    />
  );
}
