// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { i18n } from "../i18n";
import { uiT } from "./i18n/uiTranslation";
import { type ComponentProps, createElement } from "react";
import { formatFullTimestamp, formatUsMonthDay } from "./datetime";
import { num, oneOf, pluginProps } from "./design-system/plugin-props";

/** A date a week old or older, as the app's language writes it; one outside the
 * current year shows its year. */
const calendarDate = (unixSeconds: number, nowSeconds: number) => {
  const date = new Date(unixSeconds * 1000);
  const includeYear =
    date.getFullYear() !== new Date(nowSeconds * 1000).getFullYear();
  const language: string = i18n.resolvedLanguage ?? "en";
  if (language === "en" || language === "en-US")
    return formatUsMonthDay(date, includeYear);
  return date.toLocaleDateString(language, {
    month: "short",
    day: "numeric",
    ...(includeYear && { year: "numeric" }),
  });
};

/** Buzz desktop's thread-summary recency ladder (dateFormatters.ts), plus the
 * year on a date outside the current year. */
export function relativeTimestamp(
  unixSeconds: number,
  nowSeconds = Date.now() / 1000,
) {
  const age = Math.max(0, nowSeconds - unixSeconds);
  const ago = (value: number, unit: string) =>
    uiT(`{0} ${unit}${value === 1 ? "" : "s"} ago`, { p0: value });
  if (age < 60) return uiT("just now");
  if (age < 3600) return ago(Math.floor(age / 60), "minute");
  if (age < 86400) return ago(Math.floor(age / 3600), "hour");
  if (age < 604800) return ago(Math.floor(age / 86400), "day");
  return uiT("on {0}", { p0: calendarDate(unixSeconds, nowSeconds) });
}

/** The same ladder abbreviated for cards too narrow for it, such as the
 * sidebar's activity previews: "now", "5m", "3h", "2d", then the date. */
export function shortRelativeTimestamp(
  unixSeconds: number,
  nowSeconds = Date.now() / 1000,
) {
  const age = Math.max(0, nowSeconds - unixSeconds);
  if (age < 60) return uiT("now");
  if (age < 3600) return uiT("{0}m", { p0: Math.floor(age / 60) });
  if (age < 86400) return uiT("{0}h", { p0: Math.floor(age / 3600) });
  if (age < 604800) return uiT("{0}d", { p0: Math.floor(age / 86400) });
  return calendarDate(unixSeconds, nowSeconds);
}

/** A past moment on the recency ladder, with its full date and time on hover. */
export function RelativeTime({
  time,
  format = "long",
}: {
  /** Unix seconds. */
  time: number;
  /** `short` is the abbreviated ladder, for narrow cards. */
  format?: "long" | "short" | undefined;
}) {
  return createElement(
    "time",
    {
      dateTime: new Date(time * 1000).toISOString(),
      title: formatFullTimestamp(time),
    },
    format === "short" ? shortRelativeTimestamp(time) : relativeTimestamp(time),
  );
}

/** Without a valid `time` there is no moment to show; the control renders nothing. */
export const plugin = pluginProps<ComponentProps<typeof RelativeTime>>()({
  time: num.or(0),
  format: oneOf("long", "short").or("long"),
});
