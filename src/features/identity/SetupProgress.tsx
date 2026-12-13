// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import styles from "./IdentitySetup.module.css";

export function SetupProgress({ label }: { label: string }) {
  return (
    <div className={styles.progress}>
      <img
        className={styles.progressMark}
        src="/app-icon.png"
        alt=""
        draggable={false}
      />
      <h1
        id="welcome-title"
        tabIndex={-1}
        className="text-heading text-standard"
      >
        {uiT("Getting ready")}
      </h1>
      <span role="status" className="sr-only">
        {label}
      </span>
    </div>
  );
}
