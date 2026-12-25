// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import { decode } from "nostr-tools/nip19";
import { Button } from "../../shared/design-system/ui/Button";
import { Avatar } from "../../shared/design-system/ui/Avatar";
import { OnboardingAside } from "./OnboardingBack";
import { OnboardingChoice, OnboardingChoices } from "./OnboardingChoices";
import { abbreviatedPublicKey } from "../../shared/identity/public-key";

/** Select the linked identity before entering its existing recovery flow. */
export function WelcomeBack({
  npub,
  email,
  profile,
  onDevice,
  onRestore,
  onImport,
  onSwitchAccount,
}: {
  npub: string;
  email?: string | undefined;
  /** The linked key is the one saved on this device. */
  onDevice: boolean;
  profile?: { name: string; picture: string } | undefined;
  onRestore?: (() => void) | undefined;
  onImport: () => void;
  onSwitchAccount: () => void;
}) {
  const name = profile?.name.trim();
  const title = name || uiT("Saved key");
  const decoded = decode(npub);
  const label =
    decoded.type === "npub" ? abbreviatedPublicKey(decoded.data) : npub;
  return (
    <>
      <h1
        id="welcome-title"
        tabIndex={-1}
        className="text-heading text-standard"
      >
        {name ? uiT("Welcome back") : uiT("Continue with this key")}
      </h1>
      <p className="text-body text-subtle">
        {onDevice
          ? name
            ? uiT("Continue with your GUJO Chat profile.")
            : uiT("We found the key to your account.")
          : onRestore
            ? uiT(
                "Your account’s key isn’t on this device. Try restoring it from a backup, or enter its private key.",
              )
            : uiT(
                "Your account’s key isn’t on this device. Enter its private key to continue.",
              )}
      </p>
      {email && (
        <p className="m-0 break-words text-body-sm text-subtle">
          {uiT("Signed in as ")}
          {email}
        </p>
      )}
      <div className="flex items-center gap-3">
        <Avatar
          alt=""
          src={profile?.picture}
          fallback={name || "K"}
          size="large"
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-label-sm text-standard">
            {title}
          </span>
          <span
            className="block whitespace-nowrap text-body-sm text-subtle"
            title={npub}
          >
            {label}
          </span>
        </span>
      </div>
      {onRestore && !onDevice && (
        // A backup may not hold the key: entering it needn't wait on a restore.
        <OnboardingChoices>
          <OnboardingChoice
            label={uiT("Enter your private key")}
            returnFocus="import"
            onClick={onImport}
          />
        </OnboardingChoices>
      )}
      <div data-onboarding-actions="">
        <OnboardingAside onClick={onSwitchAccount}>
          {uiT("Use a different account")}
        </OnboardingAside>
        <Button
          variant="prominent"
          data-return-focus={onRestore ? "restore" : "import"}
          onClick={onRestore ?? onImport}
        >
          {onDevice
            ? uiT("Continue")
            : onRestore
              ? uiT("Restore your key")
              : uiT("Enter your private key")}
        </Button>
      </div>
    </>
  );
}
