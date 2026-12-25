// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import { Button } from "../../shared/design-system/ui/Button";
import type { OwnedCommunity } from "./builderlab-account";
import { OnboardingAside } from "./OnboardingBack";
import { WireframePanel } from "./Wireframe";
import styles from "./IdentitySetup.module.css";

/** Recovery guidance and consequences before replacing a linked key.
 * The replacement is automatically backed up after linking. */
export function KeyLost({
  owned,
  onBack,
  onStartOver,
}: {
  /** The communities the old key owns; `undefined` when the list could not be loaded. */
  owned: readonly OwnedCommunity[] | undefined;
  onBack: () => void;
  onStartOver: () => void;
}) {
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
      {/* kgoose revokes an unlinked key: binding it again answers 409. */}
      <div className={styles.warning}>
        <p className="m-0 text-label-sm text-standard">
          {uiT("Your old key can’t be linked again")}
        </p>
        <p className="m-0 text-body-sm text-subtle">
          {uiT("Starting over permanently unlinks your old key.")}
        </p>
      </div>
      <div data-onboarding-actions="">
        <OnboardingAside onClick={onStartOver}>
          {uiT("Start over with a new key")}
        </OnboardingAside>
        <Button variant="prominent" onClick={onBack}>
          {uiT("Go back")}
        </Button>
      </div>
    </>
  );
}
