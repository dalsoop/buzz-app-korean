// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { useEffect, useState, type ReactNode } from "react";
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { WarningCircleIcon } from "../../shared/design-system/icons";
import { Button } from "../../shared/design-system/ui/Button";
import { InlineHeader } from "../../shared/design-system/ui/Header";
import type { OwnedCommunity, UnpairMode } from "./builderlab-account";
import { WireframePanel } from "./Wireframe";

/** Recovery guidance and consequences before replacing a linked key.
 * The replacement is automatically backed up after linking. */
export function KeyLost({
  owned,
  next,
  onBack,
  onStartOver,
  unpairing,
}: {
  /** The communities the old key owns; `undefined` when the list could not be loaded. */
  owned: readonly OwnedCommunity[] | undefined;
  /** What first run does after this choice, shown above the actions. */
  next?: ReactNode;
  onBack: () => void;
  onStartOver: (mode: UnpairMode) => void;
  unpairing?: (() => Promise<UnpairMode>) | undefined;
}) {
  useUiLanguage();
  const [attempt, setAttempt] = useState(0);
  const [read, setRead] = useState<{
    source: typeof unpairing;
    mode?: UnpairMode;
    failed?: boolean;
  }>();
  useEffect(() => {
    void attempt;
    if (!unpairing) return;
    let active = true;
    setRead(undefined);
    void unpairing().then(
      (mode) => {
        if (active) setRead({ source: unpairing, mode });
      },
      () => {
        if (active) setRead({ source: unpairing, failed: true });
      },
    );
    return () => {
      active = false;
    };
  }, [unpairing, attempt]);
  const mode = unpairing
    ? read?.source === unpairing
      ? read.mode
      : undefined
    : "permanent";
  const failed = read?.source === unpairing && read?.failed;
  return (
    <>
      <h1
        id="welcome-title"
        tabIndex={-1}
        className="text-heading text-standard"
      >
        {uiT("Lost your key?")}
      </h1>
      <p className="text-body text-subtle">
        {uiT(
          "Check another device where you’re signed in to GUJO Chat, or look for a backup. Without a copy or a usable backup, we can’t recover your key.",
        )}
      </p>
      <p className="m-0 text-body text-subtle">
        {uiT(
          "Starting over replaces the key linked to your Builderlab account. Your profile, messages, and community access won’t carry over. Your old content won’t be deleted. The new key will be backed up to your Builderlab account automatically. Block can use that copy to restore this key, including anywhere else you use it.",
        )}
      </p>
      {(owned === undefined || owned.length > 0) && (
        <WireframePanel>
          <h2 className="m-0 text-label-sm text-standard">
            {uiT("Communities you own")}
          </h2>
          {owned === undefined ? (
            <p className="m-0 text-body text-subtle">
              {uiT(
                "We couldn’t load your owned communities. Other communities may be affected.",
              )}
            </p>
          ) : (
            <ul
              aria-label={uiT("Communities you own")}
              className="m-0 flex list-none flex-col gap-1 p-0"
            >
              {owned.map(({ host, url }) => (
                <li key={url} className="truncate text-body text-standard">
                  {host}
                </li>
              ))}
            </ul>
          )}
          <p className="m-0 text-body-sm text-subtle">
            {uiT("Other communities you’ve joined aren’t listed.")}
          </p>
        </WireframePanel>
      )}
      <InlineHeader
        icon={<WarningCircleIcon size={16} aria-hidden="true" />}
        title={
          mode === "reversible"
            ? uiT("Your old key will be unpaired")
            : mode === "permanent"
              ? uiT("Your old key can’t be linked again")
              : mode === "unavailable"
                ? uiT("Starting over is unavailable")
                : uiT("Checking identity actions…")
        }
        subtitle={
          mode === "reversible"
            ? uiT(
                "To return to your old key, unpair the replacement first. After the waiting period, re-pair the old key and approve its local agents.",
              )
            : mode === "permanent"
              ? uiT("Starting over permanently unlinks your old key.")
              : mode === "unavailable"
                ? uiT(
                    "This sign-in method doesn’t support reversible unpairing yet. Restore your key or contact your provider.",
                  )
                : uiT("Wait for the account check before starting over.")
        }
      />
      {failed && (
        <div role="alert">
          <p>{uiT("Could not check the consequences for this account.")}</p>
          <Button onClick={() => setAttempt((value) => value + 1)}>
            {uiT("Check again")}
          </Button>
        </div>
      )}
      {next}
      {/* Footer order: secondary first, primary last. */}
      <div data-onboarding-actions="">
        <Button size="lg" onClick={onBack}>
          {uiT("Go back")}
        </Button>
        <Button
          size="lg"
          variant="destructive"
          disabled={!mode || mode === "unavailable"}
          onClick={() => {
            if (mode && mode !== "unavailable") onStartOver(mode);
          }}
        >
          {uiT("Start over with a new key")}
        </Button>
      </div>
    </>
  );
}
