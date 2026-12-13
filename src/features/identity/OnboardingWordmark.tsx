// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import styles from "./IdentitySetup.module.css";

export function OnboardingWordmark() {
  return (
    <span className={styles.logoLayers}>
      <img
        className={styles.appMark}
        src="/app-icon.png"
        alt=""
        width={112}
        height={112}
        draggable={false}
      />
      GUJO Chat
    </span>
  );
}
