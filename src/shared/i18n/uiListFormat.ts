// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiLocale } from "./uiLocale";

/** Joins names as "A, B and C" in the app's language. */
export function uiListFormat(): Intl.ListFormat {
  return new Intl.ListFormat(uiLocale(), { type: "conjunction" });
}
