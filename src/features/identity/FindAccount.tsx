// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import type { ReactNode } from "react";
import { uiT } from "../../shared/i18n/uiTranslation";
import { Button } from "../../shared/design-system/ui/Button";
import { LoadingRegion } from "../../shared/design-system/ui/LoadingRegion";
import { builderlabHost } from "./builderlab-hosted";
import { OnboardingBack } from "./OnboardingBack";
import {
  OnboardingChoice,
  OnboardingChoices,
  OnboardingStatus,
} from "./OnboardingChoices";

/**
 * "I've used Buzz before": every way back to an existing identity, most
 * likely first, and none that makes a new one. Old Buzz's identity is listed
 * only once the folder check says it is here (`legacy` is `undefined` until
 * then, and the list waits, so a row never moves under a click). A backed-up
 * key comes back through Sign in, whose Welcome back offers the restore.
 */
export function FindAccount({
  legacy,
  busy,
  signingIn,
  error,
  onLegacy,
  canFindOnMac = false,
  lookupFailed = false,
  onSignIn,
  onImport,
  onBack,
  next,
}: {
  /** Old Buzz was used on this computer; `undefined` while still checking. */
  legacy: boolean | undefined;
  /** Old Buzz's identity is being saved: nothing else can start. */
  busy: boolean;
  /** A Builderlab sign-in is waiting on the browser. */
  signingIn: boolean;
  /** Why the last choice here failed. */
  error?: string | undefined;
  onLegacy: () => void;
  canFindOnMac?: boolean;
  /** The last check of this Mac failed, so its row offers to check again. */
  lookupFailed?: boolean;
  /** Absent in a build without a Builderlab sign-in. */
  onSignIn?: (() => void) | undefined;
  onImport: () => void;
  onBack: () => void;
  /** What first run does after this page, shown above its Back. */
  next?: ReactNode;
}) {
  const signIn = onSignIn && (
    <OnboardingChoice
      label={
        legacy
          ? uiT("Sign in with Builderlab instead")
          : uiT("Sign in with Builderlab")
      }
      description={
        legacy
          ? uiT("Signing in won’t remove the identity saved by old GUJO Chat.")
          : uiT("Use the email you signed in with before at {0}.", {
              p0: builderlabHost(),
            })
      }
      disabled={busy}
      returnFocus="sign-in"
      onClick={onSignIn}
    />
  );
  // The most likely way back: the first row, and the main button.
  const main = legacy
    ? {
        label: uiT("Continue with your GUJO Chat identity"),
        description: uiT(
          "GUJO Chat was used on this computer before. Your computer may ask you to allow access.",
        ),
        action: uiT("Continue with your GUJO Chat identity"),
      }
    : canFindOnMac
      ? {
          label: uiT("Find my GUJO Chat identity on this Mac"),
          description: uiT("Your Mac may ask you to allow access."),
          action: lookupFailed ? uiT("Try again") : uiT("Find on this Mac"),
        }
      : undefined;
  return (
    <>
      <h1
        id="welcome-title"
        tabIndex={-1}
        className="text-heading text-standard"
      >
        {uiT("Recover an account or key")}
      </h1>
      <p className="text-body text-subtle">
        {uiT(
          "Pick how you used GUJO Chat before. None of these create a new identity.",
        )}
      </p>
      <LoadingRegion
        pending={legacy === undefined}
        label={uiT("Checking this computer…")}
        statusVisibility="screen-reader"
      >
        {legacy !== undefined && (
          <OnboardingChoices>
            {main && (
              <OnboardingChoice
                main
                label={main.label}
                description={main.description}
                disabled={busy}
                onClick={onLegacy}
              />
            )}
            {legacy && signIn}
            <OnboardingChoice
              label={uiT("Use my private key")}
              description={uiT(
                "Starts with nsec1. You can copy it from Settings → Identity on a device where you’re still signed in.",
              )}
              disabled={busy}
              returnFocus="import"
              onClick={onImport}
            />
            {!legacy && signIn}
          </OnboardingChoices>
        )}
      </LoadingRegion>
      {busy && (
        <OnboardingStatus>
          {uiT("Saving your identity securely…")}
        </OnboardingStatus>
      )}
      {signingIn && !busy && (
        <OnboardingStatus>
          {uiT("Finish signing in in your browser, then come back here.")}
        </OnboardingStatus>
      )}
      {error && (
        <p role="alert" className="text-body-sm text-danger">
          {uiT(error)}
        </p>
      )}
      {next}
      <div data-onboarding-actions="">
        <OnboardingBack disabled={busy} onClick={onBack} />
        {legacy !== undefined && main && (
          <Button variant="prominent" disabled={busy} onClick={onLegacy}>
            {main.action}
          </Button>
        )}
      </div>
    </>
  );
}
