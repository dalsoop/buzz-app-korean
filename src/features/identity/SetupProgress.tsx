// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import { OnboardingStatus } from "./OnboardingChoices";
import styles from "./IdentitySetup.module.css";

/** Setup at work: what it is doing right now, in words. */
export function SetupProgress({ label }: { label: string }) {
  return (
    <div className={styles.flow}>
      <h1
        id="welcome-title"
        tabIndex={-1}
        className="text-heading text-standard"
      >
        {uiT("Getting ready")}
      </h1>
      <OnboardingStatus>{label}</OnboardingStatus>
    </div>
  );
}
