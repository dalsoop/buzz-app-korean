// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiListFormat } from "../../shared/i18n/uiListFormat";
import { uiT } from "../../shared/i18n/uiTranslation";
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { useUiLanguage } from "../../shared/i18n/uiTranslation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Accordion } from "../../shared/design-system/ui/Accordion";
import { Button } from "../../shared/design-system/ui/Button";
import { ToastNotice } from "../../shared/design-system/ui/Toast";
import { messagePreview } from "../notifications/content";
import type { RelayEvent } from "../relay/events";
import { threadReference } from "../relay/thread-reference";
import styles from "./InterruptedNotice.module.css";
import { useAgentsSnapshot } from "./react";
import type { Agent, Agents } from "./service";

const names = (agents: readonly Agent[]) =>
  uiListFormat().format(agents.map((agent) => agent.name));
const pickedUp = (agents: readonly Agent[]) =>
  uiT(
    agents.length === 1
      ? "{0} picked up where it left off."
      : "{0} picked up where they left off.",
    { p0: names(agents) },
  );
/** Why the interrupted agents stopped: GUJO Chat closing or reloading, a change of
 * their harness, their harness being signed out, a lost connection, or more
 * than one of those. */
const stopped = (service: Agents, agents: readonly Agent[]) => {
  const causes = new Set(
    agents.map((agent) =>
      service.interruptedBySwitch(agent)
        ? "switched"
        : service.interruptedBySignIn?.(agent)
          ? "signedOut"
          : service.interruptedByConnection?.(agent)
            ? "connection"
            : "closed",
    ),
  );
  const one = agents.length === 1;
  if (causes.size === 1) {
    if (causes.has("switched"))
      return uiT(
        one
          ? "{0} was stopped when its harness changed."
          : "{0} were stopped when their harness changed.",
        { p0: names(agents) },
      );
    if (causes.has("signedOut"))
      return uiT(
        one
          ? "{0} was stopped when its harness was signed out."
          : "{0} were stopped when their harness was signed out.",
        { p0: names(agents) },
      );
    if (causes.has("connection"))
      return uiT(
        one
          ? "{0} was stopped around the time the connection was lost."
          : "{0} were stopped around the time the connection was lost.",
        { p0: names(agents) },
      );
    return uiT(
      one
        ? "{0} was working when GUJO Chat closed or reloaded."
        : "{0} were working when GUJO Chat closed or reloaded.",
      { p0: names(agents) },
    );
  }
  const listed = [
    ...(causes.has("closed") ? [uiT("when GUJO Chat closed or reloaded")] : []),
    ...(causes.has("switched") ? [uiT("when a harness changed")] : []),
    ...(causes.has("signedOut") ? [uiT("when a harness was signed out")] : []),
    ...(causes.has("connection")
      ? [uiT("around the time the connection was lost")]
      : []),
  ];
  return uiT("{0} were stopped {1}.", {
    p0: names(agents),
    p1: uiListFormat("disjunction").format(listed),
  });
};

/** Asks the owner whether agents that were working when the app last closed
 * or reloaded, when their harness changed or was signed out, or when the
 * connection was lost, carry on; nothing resumes until they choose, unless they chose in Settings to
 * resume such agents without asking. Then it says which resumed, and asks only about turns that still
 * need their answer. */
export function InterruptedNotice({ agents }: { agents: Agents }) {
  useUiLanguage();
  const snapshot = useAgentsSnapshot(agents);
  const interrupted = snapshot?.interrupted ?? [];
  const resumed = snapshot?.resumedAutomatically ?? [];
  return (
    <>
      {resumed.length > 0 && (
        <ToastNotice
          title={
            resumed.length === 1
              ? uiT("Resumed interrupted agent")
              : uiT("Resumed interrupted agents")
          }
          description={pickedUp(resumed)}
          tone="info"
          timeout={8000}
          onDismiss={() => agents.dismissResumedAutomatically?.()}
        />
      )}
      {interrupted.length > 0 && (
        <ToastNotice
          title={
            interrupted.length === 1
              ? uiT("Resume interrupted agent?")
              : uiT("Resume interrupted agents?")
          }
          description={stopped(agents, interrupted)}
          details={
            <InterruptedDetails agents={agents} interrupted={interrupted} />
          }
          tone="info"
        >
          <Button
            type="button"
            size="sm"
            variant="prominent"
            onClick={agents.resumeInterrupted}
          >
            {uiT("Resume")}
          </Button>
          <Button type="button" size="sm" onClick={agents.dismissInterrupted}>
            {uiT("Don’t resume")}
          </Button>
        </ToastNotice>
      )}
    </>
  );
}

/** Where the agents were working, read from the relay only once opened.
 * Resume reads the mentions again, so this is a preview, not a promise. */
function InterruptedDetails({
  agents,
  interrupted,
}: {
  agents: Agents;
  interrupted: readonly Agent[];
}) {
  useUiLanguage();

  const [open, setOpen] = useState(false);
  const groups = interrupted.map((agent) => {
    const turns = agents.interruptedTurns(agent);
    const key = turns
      .map(({ id }) => id)
      .sort()
      .join(" ");
    return { agent, turns, key };
  });
  const [read, setRead] = useState<
    Readonly<
      Record<string, { key: string; result: readonly RelayEvent[] | "failed" }>
    >
  >({});
  const reading = useRef(
    new Map<string, { key: string; controller: AbortController }>(),
  );
  useEffect(() => {
    const current = reading.current;
    return () => {
      for (const { controller } of current.values()) controller.abort();
      current.clear();
    };
  }, []);
  const start = useEffectEvent(() => {
    for (const { agent, key } of groups) {
      const settled = read[agent.key];
      const active = reading.current.get(agent.key);
      if (active && active.key !== key) {
        reading.current.delete(agent.key);
        active.controller.abort();
      }
      if (
        !key ||
        (settled?.key === key && settled.result !== "failed") ||
        active?.key === key
      )
        continue;
      if (settled?.result === "failed")
        setRead(({ [agent.key]: _, ...rest }) => rest);
      const controller = new AbortController();
      reading.current.set(agent.key, { key, controller });
      const settle = (result: readonly RelayEvent[] | "failed") => {
        if (reading.current.get(agent.key)?.controller !== controller) return;
        reading.current.delete(agent.key);
        setRead((prior) => ({ ...prior, [agent.key]: { key, result } }));
      };
      agents
        .readInterrupted(agent, controller.signal)
        .then(settle, () => settle("failed"));
    }
  });
  const keys = groups.map(({ agent, key }) => `${agent.key}:${key}`).join("\n");
  useEffect(() => {
    if (open && keys) start();
  }, [open, keys]);
  const count = groups.reduce((sum, { turns }) => sum + turns.length, 0);
  return (
    <Accordion
      variant="activity"
      value={open ? ["details"] : []}
      onValueChange={(value) => setOpen(value.includes("details"))}
      items={[
        {
          value: "details",
          title: uiT(count === 1 ? "{0} mention" : "{0} mentions", { p0: count }),
          content: (
            <section
              aria-label={uiT("Interrupted conversations")}
              // biome-ignore lint/a11y/noNoninteractiveTabindex: Scroll owner supports keyboard access to the overflowing list.
              tabIndex={0}
              className={`grid max-h-48 gap-3 overflow-y-auto ${styles.conversations}`}
            >
              {groups.map(({ agent, turns, key }) => (
                <div key={agent.key} className="grid gap-2">
                  {interrupted.length > 1 && (
                    <h4 className="m-0 text-label-sm text-subtle">
                      {agent.name}
                    </h4>
                  )}
                  <ul className="m-0 grid list-none gap-2 p-0">
                    {conversations(
                      turns,
                      read[agent.key]?.key === key
                        ? read[agent.key]?.result
                        : undefined,
                    ).map((row) => (
                      <li key={row.key} className="min-w-0">
                        <div className="truncate text-label-sm">
                          {row.channel}
                        </div>
                        <div className="truncate text-body-sm text-subtle">
                          {row.place}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          ),
        },
      ]}
    />
  );
}

/** One row per conversation once its mentions are read; until then, or when
 * a mention was not found, one per mention. */
function conversations(
  turns: ReturnType<Agents["interruptedTurns"]>,
  events: readonly RelayEvent[] | "failed" | undefined,
) {
  const rows = new Map<
    string,
    { key: string; channel: string; detail: string; count: number }
  >();
  for (const turn of turns) {
    const channel = turn.channel?.name ?? "Unknown channel";
    const event =
      events === "failed"
        ? undefined
        : events?.find((item) => item.id === turn.id);
    if (!event) {
      const detail =
        events === undefined
          ? "Checking…"
          : events === "failed"
            ? "Couldn’t load details"
            : "Details unavailable";
      rows.set(turn.id, { key: turn.id, channel, detail, count: 1 });
      continue;
    }
    const reply = threadReference(event);
    const key = `${turn.channelId}:${reply?.rootId ?? event.id}`;
    const row = rows.get(key);
    if (row) row.count++;
    else
      rows.set(key, {
        key,
        channel,
        detail: `${reply ? "Thread" : "In channel"} · “${messagePreview(event.content)}”`,
        count: 1,
      });
  }
  return [...rows.values()].map(({ key, channel, detail, count }) => ({
    key,
    channel,
    place: count > 1 ? `${detail} · ${uiT("{0} mentions", { p0: count })}` : detail,
  }));
}
