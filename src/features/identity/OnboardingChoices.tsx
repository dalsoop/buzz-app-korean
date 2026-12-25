// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import type { ReactNode } from "react";
import { CaretRightIcon } from "../../shared/design-system/icons";
import { Button } from "../../shared/design-system/ui/Button";
import styles from "./IdentitySetup.module.css";

/** A first-run page's other ways on: ruled rows under its main field or text. */
export function OnboardingChoices({ children }: { children: ReactNode }) {
  return <div className={styles.choices}>{children}</div>;
}

/** One way on, the whole row a button. */
export function OnboardingChoice({
  label,
  description,
  main = false,
  disabled = false,
  returnFocus,
  onClick,
}: {
  label: string;
  description?: ReactNode;
  /** The page's main button takes this same way: no caret of its own. */
  main?: boolean;
  disabled?: boolean;
  returnFocus?: string | undefined;
  onClick: () => void;
}) {
  return (
    <div className={styles.choice}>
      <Button
        type="button"
        shape="control"
        size="row"
        variant="ghost"
        disabled={disabled}
        data-return-focus={returnFocus}
        onClick={onClick}
      >
        <span className="flex w-full items-center gap-3 text-left">
          <span className="min-w-0 flex-1 whitespace-normal">
            <span className="block text-label-sm">{label}</span>
            {description && (
              <span className="block text-body-sm text-subtle">
                {description}
              </span>
            )}
          </span>
          {!main && <CaretRightIcon size={16} aria-hidden="true" />}
        </span>
      </Button>
    </div>
  );
}

/** What is going on, or how the last check went, marked by a coloured dot. */
export function OnboardingStatus({
  tone = "busy",
  children,
}: {
  tone?: "busy" | "ok";
  children: ReactNode;
}) {
  return (
    <span role="status" className={styles.status} data-tone={tone}>
      <span>{children}</span>
    </span>
  );
}
