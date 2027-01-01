// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import type { ReactNode } from "react";
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { ArrowUpRightIcon } from "../../shared/design-system/icons";
import { Button } from "../../shared/design-system/ui/Button";
import { builderlabHost } from "./builderlab-hosted";
import { OnboardingAside, OnboardingBack } from "./OnboardingBack";
import { OnboardingStatus } from "./OnboardingChoices";
import styles from "./IdentitySetup.module.css";

/**
 * Block's Builderlab is open in the browser: what it is, and the way out.
 * Waiting, GUJO Chat carries on by itself once the browser finishes. Timed
 * out, GUJO Chat stopped waiting, though the person may still be signing up
 * or verifying their email there: not a failure, and Continue picks it up.
 */
export function BrowserSignIn({
  create,
  joining,
  timedOut = false,
  next,
  onOpen,
  onCancel,
}: {
  /** A sign-up, rather than a sign-in. */
  create: boolean;
  /** A server waits to be joined, so there is no address left to ask for. */
  joining: boolean;
  /** GUJO Chat stopped waiting on the browser. */
  timedOut?: boolean;
  /** What first run does after the sign-in, shown above the actions. */
  next?: ReactNode;
  /** Opens the browser on the sign-in again, or continues after timeout. */
  onOpen?: (() => void) | undefined;
  /** Cancel while waiting, Back once timed out: the page that started it. */
  onCancel: () => void;
}) {
  useUiLanguage();
  return (
    <>
      <h1
        id="welcome-title"
        tabIndex={-1}
        className="text-heading text-standard"
      >
        {timedOut
          ? uiT("Finish in your browser")
          : create
            ? uiT("Sign up in your browser")
            : uiT("Sign in in your browser")}
      </h1>
      <p className="text-body text-subtle">
        {timedOut
          ? uiT("Finish signing in there, then come back and choose Continue.")
          : create
            ? uiT("Finish signing up in your browser, then come back here.")
            : uiT("Finish signing in in your browser, then come back here.")}
      </p>
      {!timedOut && (
        <div className={`${styles.divided} flex items-center gap-3`}>
          <span className={styles.browserMark}>
            <ArrowUpRightIcon size={16} aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-body-sm text-subtle">
              {uiT("Block’s Builderlab account server")}
            </span>
            <span className="block break-all text-label-sm text-standard">
              {builderlabHost()}
            </span>
          </span>
        </div>
      )}
      <div className={styles.divided}>
        <OnboardingStatus>
          {timedOut
            ? uiT(
                "GUJO Chat stopped waiting. Finish signing in there, then come back and choose Continue.",
              )
            : create
              ? uiT("Waiting for you to sign up in your browser.")
              : uiT("Waiting for you to sign in in your browser.")}
        </OnboardingStatus>
      </div>
      {next}
      {!joining && !next && !timedOut && (
        <p className={`${styles.divided} m-0 text-body-sm text-subtle`}>
          {uiT(
            "Afterwards you can enter a community address or join with an invite link.",
          )}
        </p>
      )}
      <div data-onboarding-actions="">
        {timedOut ? (
          <OnboardingBack onClick={onCancel} />
        ) : (
          <OnboardingAside onClick={onCancel}>{uiT("Cancel")}</OnboardingAside>
        )}
        {onOpen && (
          <Button
            variant={timedOut ? "prominent" : "subtle"}
            onClick={onOpen}
          >
            {timedOut ? uiT("Continue") : uiT("Open browser")}
          </Button>
        )}
      </div>
    </>
  );
}
