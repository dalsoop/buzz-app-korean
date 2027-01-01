// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiLocale } from "./uiLocale";

/** Joins names as "A, B and C" (or "A, B or C") in the app's language. */
export function uiListFormat(
  type: Intl.ListFormatType = "conjunction",
): Intl.ListFormat {
  return new Intl.ListFormat(uiLocale(), { type });
}
