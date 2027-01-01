// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { useUiLanguage, uiT } from "../../shared/i18n/uiTranslation";
import { useSyncExternalStore, type ReactNode } from "react";
import { useChannelIdentityNames } from "../../features/identity-names/react";
import type { RelaySession } from "../../features/relay/session";
import {
  channelTyping,
  useChannelTypingSubscription,
} from "../../features/relay/use-channel-typing";
import styles from "./Channels.module.css";

const noAgents: readonly string[] = [];

// Exact block/buzz composer typing copy (TypingIndicatorRow formatTypingLabel).
export function formatTypingLabel(names: readonly string[]) {
  if (names.length === 1) return uiT("{0} is typing...", { p0: names[0] });
  if (names.length === 2) return uiT("{0} and {1} are typing...", { p0: names[0], p1: names[1] });
  if (names.length === 3)
    return uiT("{0}, {1}, and {2} are typing...", { p0: names[0], p1: names[1], p2: names[2] });
  return uiT("{0}, {1}, and {2} others are typing...", { p0: names[0], p1: names[1], p2: names.length - 2 });
}

/**
 * Remote human typing anywhere in a DM, including its threads, from the session
 * store. While someone types, the dots replace the DM identity (Slack-style).
 */
export function DmTypingBadge({
  session,
  channelId,
  agents = noAgents,
  children,
}: {
  session: RelaySession;
  channelId: string;
  /** Agents this row already shows as working. */
  agents?: readonly string[];
  children: ReactNode;
}) {
  useUiLanguage();

  // Select a per-row primitive so unrelated typing changes do not re-render
  // this row. Pubkeys are hex; a signer typing in several scopes appears once.
  const typing = useSyncExternalStore(
    useChannelTypingSubscription(session.typing, channelId),
    () =>
      [
        ...new Set(
          channelTyping(session.typing, channelId).map((entry) => entry.pubkey),
        ),
      ].join(","),
  );
  const pubkeys = typing ? typing.split(",") : [];
  // Idle rows read no names or profiles.
  return pubkeys.length ? (
    <TypingDots
      session={session}
      channelId={channelId}
      pubkeys={pubkeys}
      agents={agents}
    >
      {children}
    </TypingDots>
  ) : (
    children
  );
}

function TypingDots({
  session,
  channelId,
  pubkeys,
  agents,
  children,
}: {
  session: RelaySession;
  channelId: string;
  pubkeys: readonly string[];
  agents: readonly string[];
  children: ReactNode;
}) {
  useUiLanguage();

  const resolveName = useChannelIdentityNames(session, channelId);
  const profiles = useSyncExternalStore(
    session.profiles.subscribe,
    session.profiles.snapshot,
  );
  // Human-only: known agents are represented by the Agent working signal.
  // Unclassified signers stay visible until a loaded profile marks them.
  const humans = pubkeys.filter(
    (pubkey) => !agents.includes(pubkey) && !profiles.get(pubkey)?.isAgent,
  );
  if (!humans.length) return children;
  // Reuse already available names; optional typing must not trigger profile reads.
  const label = formatTypingLabel(
    humans.map((pubkey) =>
      resolveName(pubkey, profiles.get(pubkey)?.name ?? pubkey.slice(0, 10)),
    ),
  );
  return (
    <span className={styles.typing} role="img" aria-label={label} title={label}>
      <span />
      <span />
      <span />
    </span>
  );
}
