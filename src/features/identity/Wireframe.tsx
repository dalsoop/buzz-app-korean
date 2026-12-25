import type { ReactNode } from "react";
import styles from "./IdentitySetup.module.css";
import { OnboardingScreen, type OnboardingStep } from "./OnboardingScreen";

// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// First-run pages share the GUJO Chat account screen. The historical
// export names remain so this presentation pass does not change flow ownership.

/** A stacked group within a first-run page. */
export function WireframePanel({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2">{children}</div>;
}

/** A first-run page titled by its `welcome-title` heading. */
export function WireframeScreen({
  step = "identity",
  children,
}: {
  step?: OnboardingStep;
  children: ReactNode;
}) {
  return (
    <OnboardingScreen
      labelledBy="welcome-title"
      step={step}
      intro={<div className={styles.flow}>{children}</div>}
    >
      {null}
    </OnboardingScreen>
  );
}
