// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import { Button } from "../../shared/design-system/ui/Button";
import { OnboardingChoice, OnboardingChoices } from "./OnboardingChoices";

/**
 * A sign-in that may be a returning user's reached an account with no key,
 * with none on this computer and no old Buzz identity to link: before any key
 * is made, say so and let them look elsewhere. Creating one is still allowed,
 * last and never the default.
 */
export function NoIdentity({
  email,
  onOtherEmail,
  onImport,
  onCreate,
}: {
  email?: string | undefined;
  /** Signs out of this account so another can sign in. */
  onOtherEmail: () => void;
  onImport: () => void;
  onCreate: () => void;
}) {
  return (
    <>
      <h1
        id="welcome-title"
        tabIndex={-1}
        className="text-heading text-standard"
      >
        {uiT("No GUJO Chat identity on this account yet")}
      </h1>
      <p className="text-body text-subtle">
        {uiT(
          "This Builderlab account doesn’t have a GUJO Chat identity yet. If you’ve used GUJO Chat before, your identity may be on another device or under a different email.",
        )}
      </p>
      {email && (
        <p className="m-0 break-words text-body-sm text-subtle">
          {uiT("Signed in as ")}
          {email}
        </p>
      )}
      <OnboardingChoices>
        <OnboardingChoice
          label={uiT("Use my private key")}
          returnFocus="import"
          onClick={onImport}
        />
        <OnboardingChoice
          label={uiT("Create a new identity anyway")}
          onClick={onCreate}
        />
      </OnboardingChoices>
      <div data-onboarding-actions="">
        <Button variant="prominent" onClick={onOtherEmail}>
          {uiT("Try another email")}
        </Button>
      </div>
    </>
  );
}
