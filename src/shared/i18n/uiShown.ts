// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { i18n } from "../../i18n";
import uiKeys from "../../locales/ui-keys.json";
import { uiT } from "./uiTranslation";

type Pattern = Readonly<{ source: string; match: RegExp; slots: string[] }>;

const words = (text: string) => text.match(/[A-Za-z']{2,}/g)?.length ?? 0;

let patterns: readonly Pattern[] | undefined;
/** Catalogued sources with slots, the most specific first. A source needs
 * enough words of its own, or it would match unrelated text. */
function catalogued(): readonly Pattern[] {
  patterns ??= Object.keys(uiKeys)
    .map((source) => ({ source, fixed: source.replace(/\{\d+\}/g, "") }))
    .filter(({ source, fixed }) => source !== fixed && words(fixed) >= 3)
    .sort((a, b) => b.fixed.length - a.fixed.length)
    .map(({ source }) => {
      const slots: string[] = [];
      const match = source
        .split(/\{(\d+)\}/)
        .map((part, index) => {
          if (index % 2 === 0)
            return part
              .replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")
              .replace(/['‘’]/g, "['‘’]");
          slots.push(`p${part}`);
          return "([\\s\\S]*?)";
        })
        .join("");
      return { source, slots, match: new RegExp(`^${match}$`) };
    });
  return patterns;
}

/** Translate a message that was composed elsewhere (a thrown error, a notice
 * kept in state, a refusal of the native host) at the place that shows it. Its
 * origin keeps the English text, which other code compares and logs. A single
 * word may be a name, so it stays, like any text the catalog doesn't know. */
export function uiShown<T>(message: T): T | string {
  if (typeof message !== "string" || i18n.resolvedLanguage === "en")
    return message;
  const text = message.replace(/^Error: /, "").trim();
  if (!/\s/.test(text)) return message;
  const exact = uiT(text);
  if (exact !== text) return exact;
  const plain = text.replace(/\s+/g, " ");
  for (const { source, slots, match } of catalogued()) {
    const found = match.exec(plain);
    if (!found) continue;
    const values: Record<string, string> = {};
    slots.forEach((slot, index) => {
      const value = found[index + 1] ?? "";
      // Only a whole message is translated again; a name stays as written.
      values[slot] = words(value) >= 3 ? String(uiShown(value)) : value;
    });
    return uiT(source, values);
  }
  return message;
}
