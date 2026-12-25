// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { i18n } from "../../i18n";

/** Joins names as "A, B and C" in the app's language. The system's locale
 * stays while it speaks that language, with its regional habits. */
export function uiListFormat(): Intl.ListFormat {
  const language = i18n.resolvedLanguage ?? "en";
  const system = new Intl.ListFormat().resolvedOptions().locale;
  return new Intl.ListFormat(
    system.split("-")[0] === language ? undefined : language,
    { type: "conjunction" },
  );
}
