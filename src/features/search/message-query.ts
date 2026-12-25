// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { hasHangul, hasSyllable } from "../../shared/hangul";
import {
  PREFIX_SEARCH_MIN_CHARS,
  prefixSearchable,
  SEARCH_MIN_CHARS,
} from "../../shared/search-debounce";
import type { ReadFilter } from "../relay/events";

/** What a Korean noun commonly carries, written onto it without a space. */
const PARTICLES =
  "이 가 은 는 을 를 의 에 에서 에는 에도 에게 한테 와 과 랑 이랑 나 이나 도 만 로 으로 부터 까지 보다 처럼 마다 요 이요 이에요 예요 입니다".split(
    " ",
  );
/** The relay reads this much of a search and drops the rest. */
const RELAY_SEARCH_CHARS = 4096;

const lastWord = (text: string) => text.trim().split(/\s+/).at(-1) ?? "";

/** The fewest characters the last word of `text` needs for the relay. */
export const relayMinimum = (text: string) =>
  hasHangul(lastWord(text)) ? SEARCH_MIN_CHARS : PREFIX_SEARCH_MIN_CHARS;

/**
 * What to ask the relay for typed `text`, without quotes or exclusions, or
 * undefined while its last word is too short.
 *
 * The relay matches the last word as a prefix from three characters on. Many
 * Korean words have two, so those are asked for whole, alone and with each
 * common particle: "회의" finds "회의는". Only this device's messages find the
 * word inside another ("주간회의"), or a single syllable, which would have the
 * relay rank every message that says "이".
 */
export function relaySearch(
  text: string,
): Pick<ReadFilter, "search" | "search_mode"> | undefined {
  if (prefixSearchable(text)) return { search: text, search_mode: "prefix" };
  const word = lastWord(text);
  if (!hasHangul(word) || [...word].length < SEARCH_MIN_CHARS) return undefined;
  const forms = ["", ...PARTICLES].map((end) => text + end).join(" or ");
  return {
    search: forms.length > RELAY_SEARCH_CHARS ? text : forms,
    search_mode: "fulltext",
  };
}

/** Whether typed `text` is enough to search this device's messages. */
export const searchesDevice = (text: string) =>
  hasSyllable(lastWord(text)) || !!relaySearch(text);
