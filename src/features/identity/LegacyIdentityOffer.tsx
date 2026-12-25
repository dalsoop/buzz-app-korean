// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "../../shared/design-system/ui/Button";
import { OnboardingAside } from "./OnboardingBack";
import type { Identity } from "./service";

/**
 * The offer to continue with installed old Buzz's identity: a page of its own
 * before a found server's key page and before Join with an invite link, the
 * self-hosted routes; Builderlab setup uses that identity without asking.
 * Called with the gate's hooks so the folder check (once per entry into
 * `missing`) and a dismissal outlive a visit to another page; `open` holds it
 * back while a sign-in is pending. Only the click reads old Buzz's secure
 * storage, so any OS prompt follows it. A successful import lifts the gate
 * with no setup. `available` is the folder check itself, dismissal aside:
 * `undefined` until it settles, so Let's find your account can list old
 * Buzz's identity first.
 */
export function useLegacyIdentityOffer(
  identity: Identity,
  open: boolean,
  /** Imports and carries on where the page was going, instead of just importing. */
  proceedWith?: (() => Promise<void>) | undefined,
) {
  const state = useSyncExternalStore(identity.subscribe, identity.snapshot);
  const missing = state.status === "missing";
  // Old Buzz's data folder is here, and the offer has not been dismissed.
  const [offered, setOffered] = useState(false);
  const [available, setAvailable] = useState<boolean>();
  // An identity error before the click belongs to setup's own pages.
  const [tried, setTried] = useState(false);
  useEffect(() => {
    if (!missing) return;
    let active = true;
    void identity
      .legacyAvailable()
      .catch(() => false)
      .then((legacy) => {
        if (!active) return;
        setOffered(legacy);
        setAvailable(legacy);
      });
    return () => {
      active = false;
    };
  }, [identity, missing]);
  if (!open || !offered || state.status !== "missing")
    return { offer: null, available };
  const dismiss = () => setOffered(false);
  const offer = (
    <>
      <h1
        id="welcome-title"
        tabIndex={-1}
        className="text-heading text-standard"
      >
        {uiT("Continue with your GUJO Chat identity?")}
      </h1>
      <p className="text-body text-subtle">
        {uiT(
          "Old GUJO Chat was used on this device. Continue with the identity it saved instead of setting up a new one. Your computer may ask you to allow access.",
        )}
      </p>
      {tried && state.error && (
        <p role="alert" className="text-body-sm text-danger">
          {uiT(state.error)}
        </p>
      )}
      <div data-onboarding-actions="">
        <OnboardingAside disabled={state.busy} onClick={dismiss}>
          {uiT("Not now")}
        </OnboardingAside>
        <Button
          type="button"
          variant="prominent"
          loading={state.busy}
          onClick={() => {
            setTried(true);
            // A failure stays on the snapshot, shown above.
            void (proceedWith ?? identity.importLegacy)().catch(() => {});
          }}
        >
          {uiT("Continue")}
        </Button>
      </div>
    </>
  );
  return { offer, available };
}
