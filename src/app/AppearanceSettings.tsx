// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../shared/i18n/uiTranslation";
import { Select } from "../shared/design-system/ui/Select";
import { ACCENTS, accentButtonStyle } from "../shared/theme/accent";

import { IconButton } from "../shared/design-system/ui/IconButton";
import {
  ArrowCounterClockwiseIcon,
  CircleIcon,
} from "../shared/design-system/icons";
import { SettingsGroup } from "../shared/design-system/ui/SettingsGroup";
import { Header, InlineHeader } from "../shared/design-system/ui/Header";
import { ToastNotice } from "../shared/design-system/ui/Toast";
import { PreferenceRow } from "../shared/design-system/ui/PreferenceRow";
import { AppearancePreview } from "./AppearancePreview";
import { AppearanceAvatarPreview } from "./AppearanceAvatarPreview";
import { Slider } from "../shared/design-system/ui/Slider";
import { avatarMedia, avatarSource } from "../shared/avatar-source";
import { Button } from "../shared/design-system/ui/Button";
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import {
  parseMessageAvatarSize,
  type Appearance,
} from "../shared/theme/service";

import {
  setThreadPlacementPreference,
  useThreadPlacementPreference,
} from "../features/messages/thread-preferences";

import {
  setDetailsDisplayPreference,
  useDetailsDisplayPreference,
} from "../features/messages/details-preference";
import {
  useFollowUpBehaviorPreference,
  setFollowUpBehaviorPreference,
} from "../features/messages/follow-up-preference";
import {
  setMessageAutocorrectPreference,
  useMessageAutocorrectPreference,
} from "../features/messages/autocorrect-preference";
import {
  setMarkdownAsTypedPreference,
  useMarkdownAsTypedPreference,
} from "../features/messages/markdown-input-preference";
import {
  setEmoticonPreference,
  useEmoticonPreference,
} from "../features/messages/emoticon-preference";
import {
  setUnreadFirstPreference,
  useUnreadFirstPreference,
} from "../features/search/unread-first-preference";
import {
  setNewChannelsPrivatePreference,
  useNewChannelsPrivatePreference,
} from "../features/channels/new-channel-privacy-preference";
import {
  setMessageSortPreference,
  useMessageSortPreference,
} from "../features/search/message-sort-preference";
import { macWebKit } from "../features/messages/mac-webkit";
import { smoothWheelPreference } from "../features/messages/smooth-wheel-preference";
import { animateAvatarsPreference } from "../features/profiles/animate-avatars-preference";
import { SwitchPreferenceRow } from "../shared/design-system/ui/SwitchPreferenceRow";
import {
  setOpenLinksInBrowser,
  useOpenLinksInBrowser,
} from "../features/browser/link-preference";
import {
  setClockPreference,
  useClockPreference,
} from "../shared/clock-preference";
import {
  setNamePreference,
  useNamePreference,
} from "../features/profiles/name-preference";
import type { Communities } from "../features/communities/service";
import {
  getLanguagePreferenceState,
  i18n,
  isAppLanguagePreference,
  setAppLanguage,
  subscribeLanguagePreference,
} from "../i18n";

const noRelay = () => () => {};
/** Whether the connected community verifies people's names, so there is a
 * username and a full name to choose between. */
function useVerifiedCommunity(relay: Communities["relay"] | undefined) {
  const connection = useSyncExternalStore(relay?.subscribe ?? noRelay, () =>
    relay?.snapshot(),
  );
  const profiles =
    connection?.status === "ready" ? connection.session.profiles : undefined;
  return useSyncExternalStore(
    profiles?.subscribe ?? noRelay,
    () => !!profiles?.verifiedAuthority?.(),
  );
}

/** The connected community's picture and name for the signed-in person, so
 * the picture size sample shows someone they recognize. */
function useOwnIdentity(relay: Communities["relay"] | undefined) {
  const connection = useSyncExternalStore(relay?.subscribe ?? noRelay, () =>
    relay?.snapshot(),
  );
  const session =
    connection?.status === "ready" ? connection.session : undefined;
  const profiles = session?.profiles;
  const viewer = session?.viewer;
  const profile = useSyncExternalStore(profiles?.subscribe ?? noRelay, () =>
    viewer ? profiles?.snapshot().get(viewer) : undefined,
  );
  return {
    name: profile?.name.trim() || "You",
    picture: avatarMedia(avatarSource(profile?.picture), session?.media),
  };
}

export function AppearanceSettings({
  appearance,
  active = true,
  autocorrectAvailable = macWebKit(),
  smoothWheelAvailable = macWebKit(),
  communities,
}: {
  appearance: Appearance;
  active?: boolean;
  /** Only Mac WebKit applies the composer's autocorrect attribute. */
  autocorrectAvailable?: boolean;
  /** Only Mac WebKit jumps a whole mouse-wheel notch at once. */
  smoothWheelAvailable?: boolean;
  communities?: Pick<Communities, "relay"> | undefined;
}) {
  useUiLanguage();

  const followUp = useFollowUpBehaviorPreference();
  const details = useDetailsDisplayPreference();
  const autocorrect = useMessageAutocorrectPreference();
  const smoothWheel = smoothWheelPreference.usePreference();
  const smoothWheelError = smoothWheelPreference.useSaveError();
  const animateAvatars = animateAvatarsPreference.usePreference();
  const animateAvatarsError = animateAvatarsPreference.useSaveError();
  const markdownAsTyped = useMarkdownAsTypedPreference();
  const emoticons = useEmoticonPreference();
  const unreadFirst = useUnreadFirstPreference();
  const linksInBrowser = useOpenLinksInBrowser();
  const newChannelsPrivate = useNewChannelsPrivatePreference();
  const messageSort = useMessageSortPreference();
  const clock = useClockPreference();
  const names = useNamePreference();
  const languageState = useSyncExternalStore(
    subscribeLanguagePreference,
    getLanguagePreferenceState,
    getLanguagePreferenceState,
  );
  const verifiedCommunity = useVerifiedCommunity(communities?.relay);
  const ownIdentity = useOwnIdentity(communities?.relay);
  const { placement, unsaved } = useThreadPlacementPreference();
  const increaseButton = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<HTMLButtonElement | null>(null);
  const resetRef = useCallback((node: HTMLButtonElement | null) => {
    if (!node) return;
    return () => {
      if (document.activeElement === node)
        pendingFocus.current = increaseButton.current;
    };
  }, []);
  useLayoutEffect(() => {
    // At 200%, Increase is still disabled during Reset's ref cleanup.
    const target = pendingFocus.current;
    pendingFocus.current = null;
    if (target?.isConnected) target.focus();
  });
  const {
    preference,
    mode,
    error,
    messageWidth,
    messageWidthError,
    fontScale,
    fontError,
    accent,
    accentError,
    contrast,
    contrastError,
    density,
    densityError,
    avatarSize,
    avatarSizeError,
  } = useSyncExternalStore(appearance.subscribe, appearance.snapshot);
  return (
    <section aria-labelledby="appearance-settings-title">
      <Header id="appearance-settings-title" title={uiT("Appearance")} />
      <div>
        <InlineHeader title={uiT("Interface")} />
        <SettingsGroup>
          <PreferenceRow
            id="setting-mode"
            title={uiT("Mode")}
            trailing={
              <Select
                variant="compact"
                label={uiT("Mode")}
                value={preference}
                groups={[
                  {
                    get label() { return uiT("Mode"); },
                    options: [
                      { value: "system", get label() { return uiT("System"); } },
                      { value: "light", get label() { return uiT("Light"); } },
                      { value: "dark", get label() { return uiT("Dark"); } },
                    ],
                  },
                ]}
                onValueChange={(value) => {
                  if (
                    value === "system" ||
                    value === "light" ||
                    value === "dark"
                  )
                    appearance.setMode(value);
                }}
              />
            }
          />
          <PreferenceRow
            id="setting-language"
            title={i18n.t("settings.language.label")}
            subtitle={i18n.t("settings.language.description")}
            trailing={
              <Select
                variant="compact"
                label={i18n.t("settings.language.label")}
                value={languageState.preference}
                groups={[
                  {
                    label: i18n.t("settings.language.label"),
                    options: [
                      {
                        value: "system",
                        label: i18n.t("settings.language.system"),
                      },
                      { value: "ko", label: "한국어" },
                      {
                        value: "en",
                        label: i18n.t("settings.language.english"),
                      },
                    ],
                  },
                ]}
                onValueChange={(value) => {
                  if (isAppLanguagePreference(value)) {
                    void setAppLanguage(value);
                  }
                }}
              />
            }
          />
          <PreferenceRow
            title={uiT("Interface size")}
            trailing={
              <fieldset
                aria-label={uiT("Interface size")}
                className="m-0 flex min-w-0 flex-wrap items-center gap-3 border-0 p-0"
              >
                <Button
                  type="button"
                  size="sm"
                  aria-label={uiT("Decrease interface size")}
                  disabled={fontScale <= 0.8}
                  onClick={() => appearance.setFontScale(fontScale - 0.1)}
                >
                  −
                </Button>
                <output
                  aria-label={uiT("Interface size")}
                  className="text-body-sm tabular-nums"
                >
                  {Math.round(fontScale * 100)}%
                </output>
                <Button
                  type="button"
                  size="sm"
                  ref={increaseButton}
                  aria-label={uiT("Increase interface size")}
                  disabled={fontScale >= 2}
                  onClick={() => appearance.setFontScale(fontScale + 0.1)}
                >
                  +
                </Button>
                {fontScale !== 1 && (
                  <IconButton
                    icon={<ArrowCounterClockwiseIcon aria-hidden="true" />}
                    title={uiT("Reset interface size")}
                    size="sm"
                    type="button"
                    ref={resetRef}
                    aria-label={uiT("Reset interface size")}
                    onClick={() => appearance.setFontScale(1)}
                  />
                )}
              </fieldset>
            }
          />
          <PreferenceRow
            title={uiT("Accent color")}
            trailing={(label) => (
              <fieldset
                {...label}
                className="m-0 min-w-0 max-w-full border-0 p-0"
              >
                <div
                  data-accent-colors
                  className="grid auto-cols-max grid-flow-col gap-2 overflow-x-auto p-1 scroll-p-1 [&>button]:scroll-m-1"
                >
                  {ACCENTS.map((color) => {
                    const colorLabel =
                      color === "bee"
                        ? uiT("Honey")
                        : `${color.charAt(0).toUpperCase()}${color.slice(1)}`;
                    return (
                      <IconButton
                        key={color}
                        data-color-swatch=""
                        data-accent={color}
                        data-color-mode={mode}
                        style={accentButtonStyle}
                        variant="primary"
                        size="sm"
                        shape="round"
                        aria-label={uiT("{0} accent color", { p0: colorLabel })}
                        title={colorLabel}
                        aria-pressed={accent === color}
                        onFocus={(event) =>
                          event.currentTarget.scrollIntoView({
                            block: "nearest",
                            inline: "nearest",
                          })
                        }
                        onClick={() => appearance.setAccent(color)}
                        icon={
                          <CircleIcon
                            size={24}
                            strokeWidth={3}
                            aria-hidden="true"
                            className={
                              accent === color ? "opacity-100" : "opacity-0"
                            }
                          />
                        }
                      />
                    );
                  })}
                </div>
              </fieldset>
            )}
          />
          <PreferenceRow
            title={uiT("Vibe level")}
            trailing={
              <Select
                variant="compact"
                label={uiT("Vibe level")}
                value={contrast}
                groups={[
                  {
                    get label() { return uiT("Vibe level"); },
                    options: [
                      { value: "low", get label() { return uiT("Chillin’"); } },
                      { value: "high", get label() { return uiT("Vivid"); } },
                    ],
                  },
                ]}
                onValueChange={(value) => {
                  if (value === "low" || value === "high")
                    appearance.setContrast(value);
                }}
              />
            }
          />
          <PreferenceRow
            title={uiT("Clock")}
            subtitle={uiT("System uses your device’s time format.")}
            trailing={
              <Select
                variant="compact"
                label={uiT("Clock")}
                value={clock.hourCycle}
                groups={[
                  {
                    get label() { return uiT("Clock"); },
                    options: [
                      { value: "system", get label() { return uiT("System"); } },
                      { value: "h12", get label() { return uiT("12-hour"); } },
                      { value: "h23", get label() { return uiT("24-hour"); } },
                    ],
                  },
                ]}
                onValueChange={(value) => {
                  if (value === "system" || value === "h12" || value === "h23")
                    setClockPreference({ hourCycle: value });
                }}
              />
            }
          />
          <SwitchPreferenceRow
            label={uiT("Show seconds")}
            checked={clock.seconds}
            onCheckedChange={(seconds) => setClockPreference({ seconds })}
          />
          <SwitchPreferenceRow
            label={uiT("Show time zone details on profiles")}
            description={uiT("With someone’s local time, shows how far ahead or behind you they are and their time zone.")}
            checked={clock.localTimeDetails}
            onCheckedChange={(localTimeDetails) =>
              setClockPreference({ localTimeDetails })
            }
          />
          <SwitchPreferenceRow
            label="Animate avatars"
            description="Agents’ animated pictures play once when they open or you point at them. Off keeps every avatar still, and so does Reduce motion."
            checked={animateAvatars}
            onCheckedChange={animateAvatarsPreference.set}
          />
          {smoothWheelAvailable && (
            <SwitchPreferenceRow
              label="Smooth mouse-wheel scrolling"
              description="Mouse-wheel scrolling through messages glides instead of jumping. Trackpad scrolling is unchanged, and Reduce motion turns this off."
              checked={smoothWheel}
              onCheckedChange={smoothWheelPreference.set}
            />
          )}
        </SettingsGroup>
      </div>
      <div className="mt-section-gap">
        <InlineHeader title={uiT("Conversations")} />
        <SettingsGroup>
          <PreferenceRow
            title={uiT("Message density")}
            subtitle={uiT("Compact shows conversations as a flat list that fits more messages on screen.")}
            trailing={
              <Select
                variant="compact"
                label={uiT("Message density")}
                value={density}
                groups={[
                  {
                    get label() { return uiT("Density"); },
                    options: [
                      { value: "default", get label() { return uiT("Default"); } },
                      { value: "compact", get label() { return uiT("Compact"); } },
                    ],
                  },
                ]}
                onValueChange={(value) => {
                  if (value === "default" || value === "compact")
                    appearance.setDensity(value);
                }}
              />
            }
          />
          {density === "default" && (
            <PreferenceRow
              title={uiT("Message width")}
              trailing={
                <Select
                  variant="compact"
                  label={uiT("Message width")}
                  value={messageWidth}
                  groups={[
                    {
                      get label() { return uiT("Width"); },
                      options: [
                        { value: "narrow", get label() { return uiT("Narrow"); } },
                        { value: "wide", get label() { return uiT("Wide"); } },
                      ],
                    },
                  ]}
                  onValueChange={(value) => {
                    if (value === "narrow" || value === "wide")
                      appearance.setMessageWidth(value);
                  }}
                />
              }
            />
          )}
          <AppearancePreview
            messageWidth={messageWidth}
            density={density}
            embedded
          />
        </SettingsGroup>
        <div className="mt-4">
          <SettingsGroup>
            <PreferenceRow
              title={uiT("Profile picture size")}
              trailing={(labelProps) => (
                <Slider
                  {...labelProps}
                  value={avatarSize}
                  options={[
                    { value: "small", get label() { return uiT("Small"); } },
                    { value: "medium", get label() { return uiT("Medium"); } },
                    { value: "large", get label() { return uiT("Large"); } },
                  ]}
                  onValueChange={(value) =>
                    appearance.setAvatarSize(parseMessageAvatarSize(value))
                  }
                />
              )}
            />
            <AppearanceAvatarPreview
              size={avatarSize}
              density={density}
              name={ownIdentity.name}
              picture={ownIdentity.picture}
            />
          </SettingsGroup>
        </div>
        <div className="mt-4">
          <SettingsGroup>
            <PreferenceRow
              title={uiT("Message timestamps")}
              subtitle={uiT("Hidden times stay available to screen readers.")}
              trailing={
                <Select
                  variant="compact"
                  label={uiT("Message timestamps")}
                  value={clock.messageTimestamps}
                  groups={[
                    {
                      get label() { return uiT("Timestamps"); },
                      options: [
                        { value: "show", get label() { return uiT("Show"); } },
                        { value: "hide-solo", get label() { return uiT("Hide in Solo chats"); } },
                        { value: "hide", get label() { return uiT("Hide"); } },
                      ],
                    },
                  ]}
                  onValueChange={(value) => {
                    if (
                      value === "show" ||
                      value === "hide-solo" ||
                      value === "hide"
                    )
                      setClockPreference({ messageTimestamps: value });
                  }}
                />
              }
            />
            {verifiedCommunity && (
              <PreferenceRow
                title={uiT("Show people by")}
                subtitle={uiT("How people with verified names appear to you. Search, profiles, and previews show both.")}
                trailing={
                  <Select
                    variant="compact"
                    label={uiT("Show people by")}
                    value={names}
                    groups={[
                      {
                        get label() { return uiT("Name"); },
                        options: [
                          { value: "username", get label() { return uiT("Username"); } },
                          { value: "full-name", get label() { return uiT("Full name"); } },
                        ],
                      },
                    ]}
                    onValueChange={(value) => {
                      if (value === "username" || value === "full-name")
                        setNamePreference(value);
                    }}
                  />
                }
              />
            )}
            <PreferenceRow
              title={uiT("Your agent’s latest message")}
              subtitle={uiT("When your agent’s latest message in a channel or thread is a longer one, open it in full or show its opening summary with Show more, like earlier ones.")}
              trailing={
                <Select
                  variant="compact"
                  label={uiT("Your agent’s latest message")}
                  value={details.display}
                  groups={[
                    {
                      get label() { return uiT("Show"); },
                      options: [
                        { value: "open", get label() { return uiT("Open"); } },
                        { value: "collapsed", get label() { return uiT("Collapsed"); } },
                      ],
                    },
                  ]}
                  onValueChange={(value) => {
                    if (value === "collapsed" || value === "open")
                      setDetailsDisplayPreference(value);
                  }}
                />
              }
            />
            <PreferenceRow
              title={uiT("Follow-up behavior")}
              subtitle={uiT("In Solo, send follow-ups immediately or queue them until the agent finishes its previous response.")}
              trailing={
                <Select
                  variant="compact"
                  label={uiT("Follow-up behavior")}
                  value={followUp.behavior}
                  groups={[
                    {
                      get label() { return uiT("Behavior"); },
                      options: [
                        { value: "immediate", get label() { return uiT("Send immediately"); } },
                        { value: "queue", get label() { return uiT("Queue"); } },
                      ],
                    },
                  ]}
                  onValueChange={(value) => {
                    if (value === "immediate" || value === "queue")
                      setFollowUpBehaviorPreference(value);
                  }}
                />
              }
            />

            <PreferenceRow
              title={uiT("Open threads in")}
              subtitle={uiT("New threads open here. Inline opens threads, profiles and links over the conversation instead of in tabs; calls, canvases and apps still open as tabs. Already-open threads stay where you placed them.")}
              trailing={
                <Select
                  variant="compact"
                  label={uiT("Open threads in")}
                  value={placement}
                  groups={[
                    {
                      get label() { return uiT("Open in"); },
                      options: [
                        { value: "inline", get label() { return uiT("Inline"); } },
                        { value: "side", get label() { return uiT("Side pane"); } },
                        { value: "main", get label() { return uiT("Main pane"); } },
                      ],
                    },
                  ]}
                  onValueChange={(value) => {
                    if (
                      value === "inline" ||
                      value === "main" ||
                      value === "side"
                    )
                      setThreadPlacementPreference(value);
                  }}
                />
              }
            />
            <SwitchPreferenceRow
              label="Open links in your browser"
              description="Web links that would open in a Buzz panel, such as GitHub pages and apps, open in your default browser instead. Buzz message links still open here."
              checked={linksInBrowser.enabled}
              onCheckedChange={setOpenLinksInBrowser}
            />
            {autocorrectAvailable && (
              <SwitchPreferenceRow
                label={uiT("Allow automatic spelling correction")}
                description={uiT("Lets macOS correct misspelled words in messages. Turn correction on or off from the message box’s Spelling and Grammar menu.")}
                checked={autocorrect.enabled}
                onCheckedChange={setMessageAutocorrectPreference}
              />
            )}
            <SwitchPreferenceRow
              label={uiT("Disable formatting while typing")}
              description={uiT("Bold, code, lists and other Markdown stay as plain characters until you send. Pasted text arrives without formatting, and the formatting toolbar and shortcuts are turned off.")}
              checked={markdownAsTyped.enabled}
              onCheckedChange={setMarkdownAsTypedPreference}
            />
            <SwitchPreferenceRow
              label={uiT("Convert emoticons to emoji")}
              description={uiT("An emoticon typed as its own word, such as :D or <3, becomes its emoji when you press Space or Enter.")}
              checked={emoticons.enabled}
              onCheckedChange={setEmoticonPreference}
            />
            <SwitchPreferenceRow
              label={uiT("Start new channels as private")}
              description={uiT("New channel opens with Private turned on, so only members you add have access. You can still turn it off before creating a channel.")}
              checked={newChannelsPrivate.enabled}
              onCheckedChange={setNewChannelsPrivatePreference}
              feedback={
                newChannelsPrivate.unsaved && (
                  <>
                    <p role="alert">
                      {uiT("This choice is active, but could not be saved on this device.")}
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() =>
                        setNewChannelsPrivatePreference(
                          newChannelsPrivate.enabled,
                        )
                      }
                    >
                      {uiT("Retry saving channel privacy preference")}
                    </Button>
                  </>
                )
              }
            />
            <SwitchPreferenceRow
              label={uiT("Show unread first in search")}
              description={uiT("With nothing typed, search leads with unread channels and DMs and selects the newest.")}
              checked={unreadFirst.enabled}
              onCheckedChange={setUnreadFirstPreference}
            />
            <PreferenceRow
              title={uiT("Sort messages by")}
              subtitle={uiT("Where the relay supports sorting, new searches of one conversation start in this order. Sort messages in the search field changes only that search.")}
              trailing={
                <Select
                  variant="compact"
                  label={uiT("Sort messages by")}
                  value={messageSort.sort}
                  groups={[
                    {
                      get label() { return uiT("Order"); },
                      options: [
                        { value: "relevance", get label() { return uiT("Most relevant"); } },
                        { value: "newest", get label() { return uiT("Most recent"); } },
                      ],
                    },
                  ]}
                  onValueChange={(value) => {
                    if (value === "relevance" || value === "newest")
                      setMessageSortPreference(value);
                  }}
                />
              }
            />
          </SettingsGroup>
        </div>
        {active && messageWidthError && (
          <ToastNotice
            title={uiT("Message width wasn’t saved")}
            description={messageWidthError}
          >
            <Button
              size="sm"
              onClick={() => appearance.setMessageWidth(messageWidth)}
            >{uiT("Retry saving message width")}</Button>
          </ToastNotice>
        )}
        {active && details.unsaved && (
          <ToastNotice
            title={uiT("Latest message preference wasn’t saved")}
            description={uiT("This choice is active, but could not be saved on this device.")}
          >
            <Button
              size="sm"
              onClick={() => setDetailsDisplayPreference(details.display)}
            >{uiT("Retry saving latest message preference")}</Button>
          </ToastNotice>
        )}
        {active && followUp.unsaved && (
          <ToastNotice
            title={uiT("Follow-up preference wasn’t saved")}
            description={uiT("This choice is active, but could not be saved on this device.")}
          >
            <Button
              size="sm"
              onClick={() => setFollowUpBehaviorPreference(followUp.behavior)}
            >{uiT("Retry saving follow-up behavior")}</Button>
          </ToastNotice>
        )}
        {active && clock.unsaved && (
          <ToastNotice
            title={uiT("Clock preference wasn’t saved")}
            description={uiT("This choice is active, but could not be saved on this device. Try again.")}
          >
            <Button
              type="button"
              size="sm"
              onClick={() => setClockPreference({})}
            >{uiT("Retry saving clock preference")}</Button>
          </ToastNotice>
        )}
        {active && autocorrect.unsaved && (
          <ToastNotice
            title={uiT("Spelling preference wasn’t saved")}
            description={uiT("This choice is active, but could not be saved on this device. Try again.")}
          >
            <Button
              type="button"
              size="sm"
              onClick={() =>
                setMessageAutocorrectPreference(autocorrect.enabled)
              }
            >{uiT("Retry saving spelling correction")}</Button>
          </ToastNotice>
        )}
        {active && animateAvatarsError && (
          <ToastNotice
            title="Avatar preference wasn’t saved"
            description={animateAvatarsError}
          >
            <Button
              type="button"
              size="sm"
              onClick={() => animateAvatarsPreference.set(animateAvatars)}
            >
              Retry saving avatar animation
            </Button>
          </ToastNotice>
        )}
        {active && smoothWheelError && (
          <ToastNotice
            title="Scrolling preference wasn’t saved"
            description={smoothWheelError}
          >
            <Button
              type="button"
              size="sm"
              onClick={() => smoothWheelPreference.set(smoothWheel)}
            >
              Retry saving smooth scrolling
            </Button>
          </ToastNotice>
        )}
        {active && markdownAsTyped.unsaved && (
          <ToastNotice
            title={uiT("Formatting preference wasn’t saved")}
            description={uiT("This choice is active, but could not be saved on this device. Try again.")}
          >
            <Button
              type="button"
              size="sm"
              onClick={() =>
                setMarkdownAsTypedPreference(markdownAsTyped.enabled)
              }
            >{uiT("Retry saving formatting preference")}</Button>
          </ToastNotice>
        )}
        {active && emoticons.unsaved && (
          <ToastNotice
            title="Emoticon preference wasn’t saved"
            description="This choice is active, but could not be saved on this device. Try again."
          >
            <Button
              type="button"
              size="sm"
              onClick={() => setEmoticonPreference(emoticons.enabled)}
            >
              Retry saving emoticon preference
            </Button>
          </ToastNotice>
        )}
        {active && linksInBrowser.unsaved && (
          <ToastNotice
            title="Link preference wasn’t saved"
            description="This choice is active, but could not be saved on this device. Try again."
          >
            <Button
              type="button"
              size="sm"
              onClick={() => setOpenLinksInBrowser(linksInBrowser.enabled)}
            >
              Retry saving link preference
            </Button>
          </ToastNotice>
        )}
        {active && unreadFirst.unsaved && (
          <ToastNotice
            title={uiT("Search preference wasn’t saved")}
            description={uiT("This choice is active, but could not be saved on this device. Try again.")}
          >
            <Button
              type="button"
              size="sm"
              onClick={() => setUnreadFirstPreference(unreadFirst.enabled)}
            >{uiT("Retry saving search preference")}</Button>
          </ToastNotice>
        )}
        {active && messageSort.unsaved && (
          <ToastNotice
            title={uiT("Message sort preference wasn’t saved")}
            description={uiT("This choice is active, but could not be saved on this device. Try again.")}
          >
            <Button
              type="button"
              size="sm"
              onClick={() => setMessageSortPreference(messageSort.sort)}
            >{uiT("Retry saving message sort")}</Button>
          </ToastNotice>
        )}
        {active && unsaved && (
          <ToastNotice
            title={uiT("Thread preference wasn’t saved")}
            description={uiT("This choice is active, but could not be saved on this device. Try again.")}
          >
            <Button
              type="button"
              size="sm"
              onClick={() => setThreadPlacementPreference(placement)}
            >{uiT("Retry saving thread placement")}</Button>
          </ToastNotice>
        )}
        {active && contrastError && (
          <ToastNotice
            title={uiT("Vibe level wasn’t saved")}
            description={contrastError}
          >
            <Button size="sm" onClick={() => appearance.setContrast(contrast)}>{uiT("Retry saving vibe level")}</Button>
          </ToastNotice>
        )}
        {active && densityError && (
          <ToastNotice
            title={uiT("Message density wasn’t saved")}
            description={densityError}
          >
            <Button size="sm" onClick={() => appearance.setDensity(density)}>{uiT("Retry saving message density")}</Button>
          </ToastNotice>
        )}
        {active && avatarSizeError && (
          <ToastNotice
            title={uiT("Profile picture size wasn’t saved")}
            description={avatarSizeError}
          >
            <Button
              size="sm"
              onClick={() => appearance.setAvatarSize(avatarSize)}
            >{uiT("Retry saving profile picture size")}</Button>
          </ToastNotice>
        )}
        {active && accentError && (
          <ToastNotice
            title={uiT("Accent color wasn’t saved")}
            description={accentError}
          >
            <Button size="sm" onClick={() => appearance.setAccent(accent)}>{uiT("Retry saving accent color")}</Button>
          </ToastNotice>
        )}

        {active && fontError && (
          <ToastNotice
            title={uiT("Interface size wasn’t saved")}
            description={fontError}
          >
            <Button
              type="button"
              size="sm"
              onClick={() => appearance.setFontScale(fontScale)}
            >{uiT("Retry saving interface size")}</Button>
          </ToastNotice>
        )}
        {active && error && (
          <ToastNotice title={uiT("Appearance wasn’t saved")} description={error}>
            <Button
              type="button"
              size="sm"
              onClick={() => appearance.setMode(preference)}
            >{uiT("Retry saving appearance")}</Button>
          </ToastNotice>
        )}
      </div>
    </section>
  );
}
