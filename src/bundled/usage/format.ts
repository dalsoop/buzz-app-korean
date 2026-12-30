// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiLocale } from "../../shared/i18n/uiLocale";
import { uiT } from "../../shared/i18n/uiTranslation";
import type { Total } from "./stats";

const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

/** USD to the cent; a nonzero amount under a cent as such. */
export const cost = (usd: number) =>
  usd > 0 && usd < 0.005 ? "<$0.01" : dollars.format(usd);
export const percent = (share: number) => `${Math.round(share * 100)}%`;
/** A count in compact form, e.g. 12.4M, or 1240만 in Korean. */
export const count = (value: number) =>
  new Intl.NumberFormat(uiLocale(), {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
/** "1 session" or "12.4K sessions". */
export const sessionCount = (value: number) =>
  uiT(value === 1 ? "{0} session" : "{0} sessions", { p0: count(value) });
/** A cost total as text: `Unavailable` when unknown, marked when partial. */
export const costText = (total: Total) =>
  total.value === undefined
    ? uiT("Unavailable")
    : total.partial
      ? uiT("{0} · partial", { p0: cost(total.value) })
      : cost(total.value);
/** A total's known value in `format`; `Unavailable` when none was known. */
export const amount = (total: Total, format: (value: number) => string) =>
  total.value === undefined ? uiT("Unavailable") : format(total.value);
