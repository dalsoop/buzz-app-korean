// Modified by dalsoop for the unofficial Buzz KO port; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import type { ChannelSummary } from "../../features/relay/contracts";
import type { ChannelLifecycleAction } from "../../features/relay/channel-lifecycle-protocol";
import { Button } from "../../shared/design-system/ui/Button";
import {
  ArchiveIcon,
  SignOutIcon,
  TrashIcon,
} from "../../shared/design-system/icons";
import type { LifecycleNoun } from "./ChannelLifecycleDialog";
import { useLifecycleOffer, type LifecycleSession } from "./useLifecycleOffer";
import styles from "./Channels.module.css";

/** The archived footer uses the same live permissions as Settings. */
export function ChannelUnarchiveButton({
  channel,
  session,
  unarchive,
}: {
  channel: ChannelSummary;
  session: LifecycleSession;
  unarchive(trigger: HTMLElement): void;
}) {
  useUiLanguage();

  const offer = useLifecycleOffer(session, channel);
  return (
    offer?.canUnarchive &&
    session.channelLifecycle.available && (
      <Button
        type="button"
        size="sm"
        variant="prominent"
        onClick={(event) => unarchive(event.currentTarget)}
      >{uiT("Unarchive")}</Button>
    )
  );
}

/** Settings offers live-state actions; the sidebar owns confirmation. */
export function ChannelLifecycleActions({
  channel,
  session,
  choose,
  noun = "channel",
}: {
  channel: ChannelSummary;
  session: LifecycleSession;
  choose(action: ChannelLifecycleAction, trigger: HTMLElement): void;
  noun?: LifecycleNoun;
}) {
  useUiLanguage();

  const permissions = useLifecycleOffer(session, channel);
  if (!session.channelLifecycle.available)
    return (
      <p className={styles.settingsUnavailable}>{uiT("Channel actions unavailable on this connection")}</p>
    );
  const canToggleArchive = !!(
    permissions?.canArchive || permissions?.canUnarchive
  );
  if (!permissions?.canLeave && !canToggleArchive && !permissions?.canDelete)
    return null;
  return (
    <div className={styles.settingsLifecycleActions}>
      {permissions.canLeave && (
        <Button onClick={(event) => choose("leave", event.currentTarget)}>
          <SignOutIcon size={16} aria-hidden="true" />{uiT("Leave ")}{noun}
        </Button>
      )}
      {canToggleArchive && (
        <Button
          onClick={(event) =>
            choose(
              permissions.canUnarchive ? "unarchive" : "archive",
              event.currentTarget,
            )
          }
        >
          <ArchiveIcon size={16} aria-hidden="true" />
          {permissions.canUnarchive ? uiT("Unarchive") : uiT("Archive")} {noun}
        </Button>
      )}
      {permissions.canDelete && (
        <Button
          variant="destructive"
          onClick={(event) => choose("delete", event.currentTarget)}
        >
          <TrashIcon size={16} aria-hidden="true" />{uiT("Delete {0}", { p0: noun })}</Button>
      )}
    </div>
  );
}
