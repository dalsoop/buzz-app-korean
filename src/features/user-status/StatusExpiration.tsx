// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { DateTimePicker } from "../../shared/design-system/ui/DateTimePicker";
import styles from "./Status.module.css";

export function StatusExpiration({
  value,
  onChange,
  disabled,
  label = uiT("Status expiration"),
}: {
  value: Date;
  onChange(value: Date): void;
  disabled: boolean;
  /** Names the date and time controls, e.g. "Focus end". */
  label?: string;
}) {
  useUiLanguage();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return (
    <div className={styles.expiration}>
      <span className="text-label-sm text-subtle">{uiT("Until")}</span>
      <DateTimePicker
        layout="compact"
        value={value}
        onChange={onChange}
        min={today}
        label={label}
        disabled={disabled}
      />
    </div>
  );
}
