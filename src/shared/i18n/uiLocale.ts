// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { i18n } from "../../i18n";

/** The locale for dates and lists: the system's own, with its regional
 * habits, while it speaks the app's language; otherwise the app's language. */
export function uiLocale(): string | undefined {
  const language = i18n.resolvedLanguage ?? "en";
  const system = new Intl.DateTimeFormat().resolvedOptions().locale;
  return system.split("-")[0] === language ? undefined : language;
}
