// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiLocale } from "../../shared/i18n/uiLocale";
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import referenceStyles from "../../shared/InlineReference.module.css";
import { workflowLabel } from "../relay/workflow-attribution";
import {
  useCallback,
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { RelaySession } from "../relay/session";
import type { ForwardSnapshot } from "../relay/forwarded-message";
import { Avatar } from "../../shared/design-system/ui/Avatar";
import { Button } from "../../shared/design-system/ui/Button";
import { LockIcon, RobotIcon } from "../../shared/design-system/icons";
import { avatarMedia } from "../../shared/avatar-source";
import { useForwardSource } from "./use-forward-source";
import styles from "./ForwardedMessage.module.css";

const noop = () => () => {};
const noProfile = () => undefined;
export function ForwardedMessage({
  snapshot,
  session,
  children,
  attachments,
  onOpenLink,
  compact = false,
  fill = false,
}: {
  snapshot: ForwardSnapshot;
  session: RelaySession | undefined;
  children: ReactNode;
  attachments?: ReactNode;
  onOpenLink?(url: string): void;
  compact?: boolean;
  fill?: boolean;
}) {
  useUiLanguage();

  const [expanded, setExpanded] = useState(false);
  const contentId = useId();
  const source = useForwardSource(session, snapshot.channelId, snapshot.id);
  const profile = useSyncExternalStore(
    session?.profiles.subscribe ?? noop,
    session
      ? () => session.profiles.snapshot().get(snapshot.authorId)
      : noProfile,
    noProfile,
  );
  useEffect(() => {
    void session?.profiles
      .ensure?.([snapshot.authorId], "background")
      .catch(() => {});
  }, [session, snapshot.authorId]);
  const authorLabel = snapshot.workflow
    ? workflowLabel(snapshot.authorName)
    : snapshot.authorName;
  const date = new Date(snapshot.createdAt * 1000);
  const time = date.toLocaleString(uiLocale(), {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const reference = source.reference;
  const known = reference.state === "found" && reference.readable !== false;
  const sourceName = known
    ? reference.channelType === "dm"
      ? uiT("Direct message")
      : reference.channelType === "solo"
        ? uiT("Solo chat")
        : `#${reference.name}`
    : uiT("Private conversation");
  // Collapse by rendered height so wrapped prose and code follow the same limit.
  const [overflows, setOverflows] = useState(false);
  const measureBody = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const measure = () =>
      setOverflows(node.scrollHeight > node.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    // biome-ignore lint/a11y/useSemanticElements: This labelled message group is content, not a fieldset of form controls.
    <section
      role="group"
      className={styles.card}
      data-fill={fill || undefined}
      aria-label={uiT("Forwarded message from {0}, {1}", { p0: authorLabel, p1: time })}
    >
      <span className="text-label-sm">
        <span aria-hidden="true">↪ </span>{uiT("Forwarded")}
      </span>
      <div className={styles.byline}>
        <Avatar
          alt=""
          fallback={authorLabel}
          src={
            snapshot.workflow
              ? null
              : avatarMedia(profile?.picture, session?.media)
          }
          size="small"
          shape={profile?.isAgent ? "squircle" : "circle"}
        />
        <span className={`${styles.byline} text-label-sm`}>
          {profile?.isAgent && <RobotIcon size={14} aria-label={uiT("Agent")} />}{" "}
          {authorLabel}
        </span>
        <time
          className="text-body-sm text-subtle"
          dateTime={date.toISOString()}
        >
          {time}
        </time>
      </div>
      <span className={`${styles.source} text-body-sm text-subtle`}>
        {!known && <LockIcon size={14} aria-hidden="true" />} {sourceName}
      </span>
      <div
        id={contentId}
        className={styles.body}
        data-compact={compact || undefined}
        data-expanded={expanded || undefined}
        data-overflows={overflows || undefined}
        ref={measureBody}
        onFocusCapture={() => setExpanded(true)}
      >
        {children}
      </div>
      {(overflows || expanded) && (
        <Button
          size="inline"
          variant="subtle"
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? uiT("Show less") : uiT("Show full message")}
        </Button>
      )}
      {attachments}
      {source.found && onOpenLink && (
        <span className="text-caption">
          <button
            type="button"
            className={referenceStyles.link}
            onClick={() =>
              onOpenLink(
                `buzz://message?${new URLSearchParams({ channel: snapshot.channelId, id: snapshot.id })}`,
              )
            }
          >{uiT("View original")}</button>
        </span>
      )}
      {reference.state === "found" && source.unavailable && (
        <span className="text-body-sm text-subtle">{uiT("Original unavailable")}</span>
      )}
    </section>
  );
}
