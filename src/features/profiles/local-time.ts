// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiLocale } from "../../shared/i18n/uiLocale";
import { uiT } from "../../shared/i18n/uiTranslation";
import type { HourCycle } from "../../shared/clock-preference";
import { timeZoneLinks } from "./time-zone-links";

// Zone names repeat across a roster; each check constructs a formatter.
const zones = new Map<string, string | undefined>();

/** A profile's self-declared `tz` when this runtime accepts it as a time
 * zone, else undefined. Kept as written: engines canonicalize aliases such as
 * Asia/Kolkata differently. */
export function profileTimeZone(value: unknown): string | undefined {
  if (typeof value !== "string" || !value || value.length > 64) return;
  if (zones.has(value)) return zones.get(value);
  let zone: string | undefined;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    zone = value;
  } catch {}
  zones.set(value, zone);
  return zone;
}

/** Whether two names are one zone: equal once each is resolved by the engine
 * and then through the links it may have kept, so an alias such as US/Pacific
 * or Asia/Kolkata equals its zone in every engine. */
export function sameTimeZone(a: string, b: string): boolean {
  return canonicalTimeZone(a) === canonicalTimeZone(b);
}

// The comparison runs on every render that shows it; a name resolves once.
const canonicalZones = new Map<string, string>();
function canonicalTimeZone(zone: string): string {
  let canonical = canonicalZones.get(zone);
  if (canonical === undefined) {
    try {
      const resolved = new Intl.DateTimeFormat("en-US", {
        timeZone: zone,
      }).resolvedOptions().timeZone;
      canonical = timeZoneLinks.get(resolved) ?? resolved;
    } catch {
      return zone;
    }
    canonicalZones.set(zone, canonical);
  }
  return canonical;
}

/** Minutes the zone is ahead of UTC at `at`, including daylight saving;
 * undefined when the engine's offset name is not recognized. */
function utcOffset(timeZone: string, at: Date): number | undefined {
  const name = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "longOffset",
  })
    .formatToParts(at)
    .find((part) => part.type === "timeZoneName")?.value;
  const match = /^GMT(?:([+-])(\d{2}):(\d{2}))?$/.exec(name ?? "");
  if (!match) return;
  const minutes = Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
  return match[1] === "-" ? -minutes : minutes;
}

/** Days since the epoch of the calendar date in `timeZone` at `at`. */
function calendarDay(timeZone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(at);
  const part = (type: string) =>
    Number(parts.find((item) => item.type === type)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day")) / 86_400_000;
}

/** "3:42 PM local time · 8h ahead": the clock in `timeZone` at `now`, and how
 * far it is from the viewer's zone when the two differ at that moment, unless
 * `difference` is false. A
 * different calendar date reads "tomorrow" or "yesterday", or the weekday when
 * the dates are two apart (UTC+14 against UTC-11). Undefined when `timeZone` is
 * not a usable zone. */
export function localTimeLabel(
  timeZone: string | undefined,
  now: Date,
  viewerZone: string,
  options: {
    locale?: string;
    hourCycle?: HourCycle | undefined;
    difference?: boolean;
  } = {},
): string | undefined {
  const zone = profileTimeZone(timeZone);
  if (!zone) return;
  const time = new Intl.DateTimeFormat(options.locale ?? uiLocale(), {
    timeZone: zone,
    hour: "numeric",
    minute: "2-digit",
    ...(options.hourCycle ? { hourCycle: options.hourCycle } : {}),
  }).format(now);
  const viewer = profileTimeZone(viewerZone);
  if (!viewer) return uiT("{0} local time", { p0: time });
  const days = calendarDay(zone, now) - calendarDay(viewer, now);
  const local =
    days === 1
      ? uiT("{0} tomorrow local time", { p0: time })
      : days === -1
        ? uiT("{0} yesterday local time", { p0: time })
        : days
          ? uiT("{0} {1} local time", {
              p0: time,
              p1: new Intl.DateTimeFormat(uiLocale(), {
                timeZone: zone,
                weekday: "long",
              }).format(now),
            })
          : uiT("{0} local time", { p0: time });
  const zoneOffset = utcOffset(zone, now);
  const viewerOffset = utcOffset(viewer, now);
  const difference =
    zoneOffset === undefined || viewerOffset === undefined
      ? 0
      : zoneOffset - viewerOffset;
  if (!difference || options.difference === false) return local;
  const hours = Math.floor(Math.abs(difference) / 60);
  const minutes = Math.abs(difference) % 60;
  const amount = [
    hours && uiT("{0}h", { p0: hours }),
    minutes && uiT("{0}m", { p0: minutes }),
  ]
    .filter(Boolean)
    .join(" ");
  return uiT(difference > 0 ? "{0} · {1} ahead" : "{0} · {1} behind", {
    p0: local,
    p1: amount,
  });
}
