// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiShown } from "../../shared/i18n/uiShown";
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { Button } from "../../shared/design-system/ui/Button";
import { CountBadge } from "../../shared/design-system/ui/CountBadge";
import {
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { RelaySession } from "../../features/relay/session";
import { rowUnread } from "../../features/relay/unread";
import {
  useConfirmedMute,
  useNeedsYou,
} from "../../features/relay/useNeedsYou";
import styles from "./Channels.module.css";

type UnreadSnapshot = ReturnType<RelaySession["unread"]["snapshot"]>;

/** What the channel's row shows: opening it quiets the row (`row`) while
 * its messages and threads stay unread elsewhere. */
const shown = (snapshot: UnreadSnapshot) => snapshot.row ?? snapshot;

/** Bold tracks ordinary backlog, the quiet "something's new" signal. It never
 * feeds a count, an order or a cue; those read `needsYou`. An ordinary message
 * marked unread stays bold under mute. */
export function ordinaryUnread(
  snapshot: UnreadSnapshot,
  dm: boolean,
  muted = false,
) {
  const { observedCount, attentionCount } = shown(snapshot);
  const count = observedCount ?? 0;
  return (
    snapshot.manual !== "none" ||
    !!snapshot.row?.markedCount ||
    (!muted && (dm ? count > 0 : count > (attentionCount ?? 0)))
  );
}

/** The channel's observed backlog, for bold and its spoken description. */
export function useUnreadState(
  session: RelaySession,
  channelId: string,
  dm: boolean,
) {
  const target = useMemo(
    () => ({ kind: "channel" as const, channelId }),
    [channelId],
  );
  const subscribe = useCallback(
    (listener: () => void) => session.unread.subscribe(target, listener),
    [session, target],
  );
  const get = useCallback(
    () => session.unread.snapshot(target),
    [session, target],
  );
  const snapshot = useSyncExternalStore(subscribe, get, get);
  const muted = useConfirmedMute(session, channelId);
  const { observedCount: count } = shown(snapshot);
  const manual = snapshot.manual !== "none";
  const unread = rowUnread(snapshot, dm, muted);
  const ordinary = ordinaryUnread(snapshot, dm, muted);
  return { snapshot, count, manual, unread, ordinary, muted };
}

const needsYouLabel = (count: number) => uiT("{0} unread", { p0: count });

export function UnreadBadge({
  session,
  channelId,
  dm = false,
  label,
  labelUnread = "ordinary",
  preserveUnread = false,
  unreadDot = false,
}: {
  session: RelaySession;
  channelId: string;
  dm?: boolean;
  label?: ReactNode;
  /** Solo labels emphasize every unread message, so needing you adds no dot. */
  labelUnread?: "ordinary" | "all";
  /** Preserve observed evidence for Solo destinations with their own labels.
   * Their bold says it all, so needing you adds no dot there either. */
  preserveUnread?: boolean;
  /** Draw the dot for any unread: a Solo tile has no text to bold. */
  unreadDot?: boolean;
}) {
  useUiLanguage();

  const {
    snapshot,
    count,
    manual,
    unread: quietUnread,
    ordinary,
    muted,
  } = useUnreadState(session, channelId, dm);
  const needs = useNeedsYou(session, channelId);
  // Solo emphasizes every unread message, and needing you is always unread:
  // a reply you follow can need you before any message is counted.
  const unread =
    labelUnread === "all" || preserveUnread
      ? manual || (count ?? 0) > 0 || needs.waiting
      : quietUnread;
  if (!unread && !needs.waiting && label === undefined) return null;
  const unreadLabel = manual
    ? snapshot.manual === "local-only"
      ? uiT("Marked unread on this device only")
      : uiT("Marked unread")
    : uiT("{0} observed unread messages{1}. Not an exact total.", {
        p0: count,
        p1: snapshot.freshness === "stale" ? uiT("; may be out of date") : "",
      });
  // One spoken status per row. Needing you already says the row is unread, so
  // it replaces the observed count; a manual mark still adds its note.
  const status = needs.waiting
    ? manual
      ? `${needsYouLabel(needs.count)}. ${unreadLabel}`
      : needsYouLabel(needs.count)
    : unreadLabel;
  const dot = labelUnread === "ordinary" && !preserveUnread;
  return (
    <>
      {label !== undefined && (
        <span
          data-channel-unread-title={
            (labelUnread === "all" ? unread : ordinary) || undefined
          }
        >
          {label}
        </span>
      )}
      {(unread || needs.waiting) && (
        <span
          className={styles.unreadState}
          data-channel-unread={unread || undefined}
          data-channel-muted={muted || undefined}
          role="img"
          aria-label={status}
        />
      )}
      {unreadDot && unread && (
        <span
          className={styles.needsYouDot}
          data-tile-unread-dot=""
          aria-hidden="true"
        />
      )}
      {needs.waiting && (
        <span
          className={dot ? styles.needsYouDot : undefined}
          data-channel-needs-you=""
          aria-hidden="true"
        />
      )}
    </>
  );
}

/** Needing you on an identity tile: a corner count (see `needsYou`). A tile
 * that only has ordinary backlog shows nothing; it has no label to bold. */
export function UnreadCount({
  session,
  channelId,
  dm = false,
}: {
  session: RelaySession;
  channelId: string;
  dm?: boolean;
}) {
  useUiLanguage();

  const needs = useNeedsYou(session, channelId);
  if (!needs.waiting)
    return <UnreadBadge session={session} channelId={channelId} dm={dm} />;
  return (
    <span data-channel-needs-you="">
      <CountBadge
        count={needs.count}
        label={needsYouLabel(needs.count)}
        placement="corner"
      />
    </span>
  );
}

export function UnreadOptions({
  session,
  channelId,
}: {
  session: RelaySession;
  channelId?: string | undefined;
}) {
  useUiLanguage();

  const sync = useSyncExternalStore(
    session.unread.subscribeSync,
    session.unread.sync,
    session.unread.sync,
  );
  const [error, setError] = useState<string>();
  const run = (operation: Promise<unknown>) => {
    setError(undefined);
    void operation.catch((cause) =>
      setError(
        cause instanceof Error ? cause.message : "Read-state operation failed",
      ),
    );
  };
  return (
    <>
      {channelId && (
        <Button
          type="button"
          onClick={() =>
            run(session.unread.markUnreadLocal({ kind: "channel", channelId }))
          }
        >{uiT("Mark as unread")}</Button>
      )}
      {channelId && sync.capability === "frontier-sync" && (
        <Button
          type="button"
          onClick={() => {
            const last = session.channels
              .window(channelId)
              .rows.filter((row) => !row.membership && !row.huddle)
              .at(-1);
            if (last)
              run(
                session.unread.markThrough(
                  { kind: "channel", channelId },
                  last.id,
                ),
              );
            else setError("Load a verified message before marking through it.");
          }}
        >{uiT("Mark as read through loaded messages")}</Button>
      )}
      {error && <p role="alert">{uiShown(error)}</p>}
      <details>
        <summary>{uiT("Unread status")}</summary>
        <p>{uiT("Observed messages only—not exact totals. Marking a whole channel unread syncs to your other devices when this relay supports it; otherwise it stays on this device. Older read hints can expire; this is not an everlasting read receipt log.")}</p>
        <p>{uiT("Read sync: ")}{sync.capability} · {sync.status}
        </p>
        {sync.error && <p role="alert">{uiShown(sync.error)}</p>}
        <Button type="button" onClick={() => run(session.unread.refresh())}>{uiT("Refresh unread observations")}</Button>
        {sync.capability === "frontier-sync" && (
          <Button type="button" onClick={() => run(session.unread.retrySync())}>{uiT("Retry read sync")}</Button>
        )}
      </details>
    </>
  );
}
