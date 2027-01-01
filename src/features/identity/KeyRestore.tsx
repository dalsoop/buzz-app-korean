// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { type ReactNode, useEffect, useRef, useSyncExternalStore } from "react";
import { Button } from "../../shared/design-system/ui/Button";
import type { Recovery } from "./builderlab-account";
import { OnboardingAside, OnboardingBack } from "./OnboardingBack";
import { OnboardingScreen } from "./OnboardingScreen";
import {
  OnboardingChoice,
  OnboardingChoices,
  OnboardingStatus,
} from "./OnboardingChoices";
import { recoveryOff } from "./service";
import styles from "./IdentitySetup.module.css";

/** First-run recovery only installs the key linked to the current account. */
export function KeyRestore({
  recovery,
  expectedPubkey,
  email,
  onBack,
  onLost,
  onImport,
  onInstalled,
  next,
}: {
  recovery: Recovery;
  expectedPubkey: string;
  email?: string | undefined;
  onBack: () => void;
  onLost?: (() => void) | undefined;
  onImport: () => void;
  onInstalled: () => void;
  /** What first run does after the restore, shown above the actions. */
  next?: ReactNode;
}) {
  useUiLanguage();

  const state = useSyncExternalStore(recovery.subscribe, recovery.snapshot);
  const candidate =
    state?.status === "choosing"
      ? state.candidates.find((item) => item.pubkey === expectedPubkey)
      : undefined;
  const installedHandle = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!candidate || installedHandle.current === candidate.handle) return;
    installedHandle.current = candidate.handle;
    void recovery.installRecovery(candidate.handle).then(onInstalled);
  }, [candidate, recovery, onInstalled]);
  const leave = async (then: () => void) => {
    if (await recovery.cancelRecovery()) then();
  };
  const retry = async () => {
    if (!(await recovery.cancelRecovery())) return;
    installedHandle.current = undefined;
    await recovery.beginRecovery();
  };
  const saving = !!candidate || state?.status === "saving";
  const canceling = state?.status === "canceling";
  const failed =
    state?.status === "error" || (state?.status === "choosing" && !candidate);
  const partial = state?.status === "choosing" && state.failedCount > 0;
  const off = recoveryOff(state);
  const canRetry = !off && (state?.status === "error" || partial);
  const description = off
    ? uiT(
        "Backup restoration isn’t available for this account. Enter your private key to continue.",
      )
    : partial
      ? uiT(
          "We couldn’t check all your backups. Try again, or enter your private key if you have a copy.",
        )
      : state?.status === "choosing" && !candidate
        ? state.candidates.length === 0
          ? uiT(
              "We couldn’t find a key backup in this Builderlab account. If you have a copy of your private key, you can enter it instead.",
            )
          : uiT(
              "We found backups, but none contains the key linked to your account. Enter your private key to continue.",
            )
        : state?.status === "error"
          ? // Native names the cause: canceled, timed out, offline or a retry.
            `${uiT(state.error)} ${uiT("Or enter your private key if you have a copy.")}`
          : undefined;
  return (
    <OnboardingScreen
      labelledBy="welcome-title"
      step="identity"
      next={next}
      intro={
        <>
          <h1
            id="welcome-title"
            tabIndex={-1}
            className="text-heading text-standard"
          >
            {failed
              ? uiT("Couldn’t restore your key")
              : uiT("Restore your key")}
          </h1>
          {email && (
            <p className="break-words text-body-sm text-subtle">
              {uiT("Signed in as ")}
              {email}
            </p>
          )}
          {failed ? (
            <>
              <p role="alert" className="m-0 text-body text-subtle">
                {description}
              </p>
              {onLost && (
                <OnboardingChoices>
                  <OnboardingChoice
                    label={uiT("I lost my key")}
                    onClick={() => void leave(onLost)}
                  />
                </OnboardingChoices>
              )}
            </>
          ) : (
            <OnboardingStatus>
              {canceling && !saving
                ? uiT("Canceling recovery…")
                : uiT("Restoring your key…")}
            </OnboardingStatus>
          )}
          {state?.status === "waiting" && (
            <p className={`${styles.divided} m-0 text-body-sm text-subtle`}>
              {uiT("Complete sign-in in your browser if prompted.")}
            </p>
          )}
        </>
      }
    >
      {failed ? (
        <OnboardingBack onClick={() => void leave(onBack)} />
      ) : (
        <OnboardingAside
          disabled={saving || canceling}
          onClick={() => void leave(onBack)}
        >
          {uiT("Cancel")}
        </OnboardingAside>
      )}
      {failed && (
        <>
          {canRetry && (
            <Button variant="ghost" onClick={() => void retry()}>
              {uiT("Try again")}
            </Button>
          )}
          <Button variant="prominent" onClick={() => void leave(onImport)}>
            {uiT("Enter my private key")}
          </Button>
        </>
      )}
    </OnboardingScreen>
  );
}
