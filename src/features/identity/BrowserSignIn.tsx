// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiT } from "../../shared/i18n/uiTranslation";
import { ArrowUpRightIcon } from "../../shared/design-system/icons";
import { builderlabHost } from "./builderlab-hosted";
import { OnboardingAside } from "./OnboardingBack";
import { OnboardingStatus } from "./OnboardingChoices";
import styles from "./IdentitySetup.module.css";

/** Block's Builderlab is open in the browser: what it is, and the way out. */
export function BrowserSignIn({
  create,
  joining,
  onCancel,
}: {
  /** A sign-up, rather than a sign-in. */
  create: boolean;
  /** A server waits to be joined, so there is no address left to ask for. */
  joining: boolean;
  onCancel: () => void;
}) {
  return (
    <>
      <h1
        id="welcome-title"
        tabIndex={-1}
        className="text-heading text-standard"
      >
        {create
          ? uiT("Sign up in your browser")
          : uiT("Sign in in your browser")}
      </h1>
      <p className="text-body text-subtle">
        {create
          ? uiT("Finish signing up in your browser, then come back here.")
          : uiT("Finish signing in in your browser, then come back here.")}
      </p>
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
      <div className={styles.divided}>
        <OnboardingStatus>
          {create
            ? uiT("Waiting for you to sign up in your browser.")
            : uiT("Waiting for you to sign in in your browser.")}
        </OnboardingStatus>
      </div>
      {!joining && (
        <p className={`${styles.divided} m-0 text-body-sm text-subtle`}>
          {uiT(
            "Afterwards you can enter a community address or join with an invite link.",
          )}
        </p>
      )}
      <div data-onboarding-actions="">
        <OnboardingAside onClick={onCancel}>{uiT("Cancel")}</OnboardingAside>
      </div>
    </>
  );
}
