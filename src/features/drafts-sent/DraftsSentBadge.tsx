// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { useUiLanguage, uiT } from "../../shared/i18n/uiTranslation";
import type { RelayData } from "../relay/service";
import { useChannelRoster, useRelayConnection } from "../relay/react";
import { CountBadge } from "../../shared/design-system/ui/CountBadge";
import styles from "./DraftsSent.module.css";
import { useDrafts } from "./drafts";
import { listed } from "./scope";

/** Sidebar count of unsent drafts in the current community. */
export function DraftsSentBadge({ relay }: { relay: RelayData }) {
  useUiLanguage();

  const connection = useRelayConnection(relay);
  const session =
    connection.status === "ready" ? connection.session : undefined;
  const drafts = useDrafts(session);
  const { channels } = useChannelRoster(connection.session.channels);
  const count = session
    ? drafts.entries.filter(
        (entry) =>
          !!entry.recipients ||
          listed(channels.find((channel) => channel.id === entry.channelId)),
      ).length
    : 0;
  return count ? (
    <span className={styles.badge}>
      <CountBadge
        count={count}
        label={uiT("{0} draft{1}", { p0: count, p1: count === 1 ? "" : "s" })}
      />
    </span>
  ) : null;
}
