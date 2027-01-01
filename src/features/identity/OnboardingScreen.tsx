// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { setAppLanguage } from "../../i18n";
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { Fragment, type ReactNode } from "react";
import { isTauri } from "@tauri-apps/api/core";
import {
  hasIntegratedWindowControls,
  WindowControls,
} from "../../app/shell/WindowControls";
import { macTitleBarDragHandlers } from "../../app/shell/title-bar";
import { Button } from "../../shared/design-system/ui/Button";
import { Panel } from "../../shared/design-system/ui/Panel";
import { useWelcomeWindow } from "./useWelcomeWindow";
import styles from "./IdentitySetup.module.css";

/** Where a first-run page stands: server, then identity, then joining. */
export type OnboardingStep = "server" | "identity" | "join" | "profile";

/** The branded full-window surface shown before someone reaches the app shell. */
export function OnboardingScreen({
  labelledBy,
  welcome = false,
  step,
  intro,
  next,
  children,
}: {
  labelledBy: string;
  /** A landing: it releases the native first-launch window hold. */
  welcome?: boolean;
  /** Puts the page on the first-run card and marks how far along it is. */
  step?: OnboardingStep | undefined;
  intro: ReactNode;
  /** What first run does after this page, shown between it and its actions. */
  next?: ReactNode;
  children: ReactNode;
}) {
  useUiLanguage();

  useWelcomeWindow(welcome);
  const macDesktop = isTauri() && /Mac/i.test(navigator.platform);
  const integratedWindowControls = hasIntegratedWindowControls();
  // Only a landing with nothing to step through stands on the bare window.
  const carded = !welcome || !!step;
  const content = (
    <>
      <div className={styles.brand}>{intro}</div>
      {next}
      <div className={styles.actions}>{children}</div>
    </>
  );
  return (
    <main
      className={`${styles.landing} ${carded ? styles.step : styles.welcome}`}
      aria-labelledby={labelledBy}
    >
      <header
        className={styles.titlebar}
        data-buzz-window-drag=""
        data-tauri-drag-region={integratedWindowControls || undefined}
        {...(macDesktop ? macTitleBarDragHandlers : {})}
      >
        {(macDesktop || integratedWindowControls) && <WindowControls />}
      </header>
      <div className={styles.content}>
        {carded ? (
          <Panel as="section" shape="card">
            <div className={styles.cardContent}>
              <div className={styles.cardTop}>
                {step ? <StepMarks step={step} /> : <span />}
                {step === "server" ? (
                  <LanguageChoice />
                ) : (
                  <span
                    className={styles.gujoMark}
                    role="img"
                    aria-label="GUJO"
                  />
                )}
              </div>
              {content}
            </div>
          </Panel>
        ) : (
          content
        )}
      </div>
    </main>
  );
}

/** Three dashes and the current step's name. */
function StepMarks({ step }: { step: OnboardingStep }) {
  const at = { server: 1, identity: 2, join: 3, profile: 3 }[step];
  const name = {
    server: uiT("Server"),
    identity: uiT("Identity"),
    join: uiT("Join"),
    profile: uiT("Profile"),
  }[step];
  return (
    <span className={styles.stepMarks} aria-hidden="true">
      {[1, 2, 3].map((mark) => (
        <i key={mark} data-on={mark <= at || undefined} />
      ))}
      <span>{name}</span>
    </span>
  );
}

/** The first screen's language, before Settings can be reached. */
function LanguageChoice() {
  const language = useUiLanguage();
  return (
    <span className={styles.languageChoice}>
      {(["ko", "en"] as const).map((code) => (
        <Fragment key={code}>
          {code === "en" && <span aria-hidden="true">/</span>}
          <Button
            variant="link"
            size="text"
            aria-pressed={language === code}
            onClick={() => setAppLanguage(code)}
          >
            {code === "ko" ? "한국어" : "EN"}
          </Button>
        </Fragment>
      ))}
    </span>
  );
}
