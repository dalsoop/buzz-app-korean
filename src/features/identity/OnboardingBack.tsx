// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import type { ReactNode } from "react";
import { uiT } from "../../shared/i18n/uiTranslation";
import { ArrowLeftIcon } from "../../shared/design-system/icons";
import { Button } from "../../shared/design-system/ui/Button";

type Props = {
  disabled?: boolean | undefined;
  onClick: () => void;
};

/** The quiet action at the start of a first-run page's actions: a way out or aside. */
export function OnboardingAside({
  children,
  disabled,
  onClick,
}: Props & { children: ReactNode }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      data-onboarding-aside=""
      disabled={disabled}
      onClick={onClick}
    >
      <span className={`text-body-sm ${disabled ? "" : "text-subtle"}`}>
        {children}
      </span>
    </Button>
  );
}

/** The way back, in the same place; `children` rename it. */
export function OnboardingBack({
  children = uiT("Back"),
  disabled,
  onClick,
}: Props & { type?: "button" | undefined; children?: ReactNode }) {
  return (
    <OnboardingAside disabled={disabled} onClick={onClick}>
      <span className="flex items-center gap-1.5">
        <ArrowLeftIcon size={14} aria-hidden="true" />
        {children}
      </span>
    </OnboardingAside>
  );
}
