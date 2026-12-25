// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import {
  CalendarIcon,
  ChatCircleIcon,
  HashIcon,
  RobotIcon,
  UserIcon,
  UsersIcon,
} from "../../shared/design-system/icons/index";
import { NavigationItem } from "../../shared/design-system/ui/NavigationItem";
import { ValueChip } from "../../shared/design-system/ui/ValueChip";

/** A filter the guide teaches, with what Enter on its row types. */
export type GuideFilter = {
  key:
    | "people"
    | "from"
    | "in"
    | "during"
    | "before"
    | "after"
    | "on"
    | "ask"
    | "phrase";
  label: string;
  /** What the row's Enter types, which opens that filter's own picker. */
  syntax: string;
  about: string;
  /** Complete filters to try, each with what it finds. */
  examples: readonly (readonly [example: string, meaning: string])[];
  icon: typeof UserIcon;
};

/**
 * The filters search reads, in plain words. `channel` names a real channel
 * for the `in:` example; `agent` is who `ask:` asks, by name once known.
 * Searching one conversation already has its `in:`.
 */
export function guideFilters({
  channel,
  ask,
  agent,
  scoped,
  people = false,
}: {
  channel?: string | undefined;
  /** Whether `ask:` can start a chat here. */
  ask: boolean;
  agent?: string | undefined;
  scoped: boolean;
  /** Whether the relay advertises `buzz-search-from`. */
  people?: boolean;
}): GuideFilter[] {
  const filters: (GuideFilter | false)[] = [
    people && {
      key: "people",
      get label() { return uiT("People only"); },
      syntax: "from:people",
      about: uiT(
        "Messages people wrote, leaving out agent and workflow output. Add words to search for alongside it.",
      ),
      examples: [
        ["from:people", uiT("Exclude agents and workflows")],
        ["from:agents", uiT("Agents and workflows only")],
      ],
      icon: UsersIcon,
    },
    {
      key: "from",
      get label() { return uiT("Who sent it"); },
      syntax: "from:",
      about: uiT(
        "Messages one person sent. Type a name after it to pick someone, or me for your own.",
      ),
      examples: [["from:me", uiT("Your messages")]],
      icon: UserIcon,
    },
    !scoped && {
      key: "in",
      get label() { return uiT("Where it was sent"); },
      syntax: "in:",
      about: uiT(
        "Messages in one channel, or in:@name for your direct messages with someone.",
      ),
      examples: channel ? [[`in:#${channel}`, uiT("In #{0}", { p0: channel })]] : [],
      icon: HashIcon,
    },
    ask && {
      key: "ask",
      label: uiT("Ask {0}", { p0: agent ?? uiT("your agent") }),
      syntax: "ask:",
      about: uiT(
        "{0} searches GUJO Chat for you and answers in a new chat. Filters you’ve added stay in the question.",
        { p0: agent ?? uiT("Your agent") },
      ),
      examples: [["ask: what did we ship?", uiT("Ask a question")]],
      icon: RobotIcon,
    },

    {
      key: "during",
      get label() { return uiT("When it was sent"); },
      syntax: "during:",
      about: uiT(
        "Messages from a day, a month (march or 2026-03) or a year, or from the past few days, weeks, months or years (7d, 2w, 3m, 1y).",
      ),
      examples: [
        ["during:today", uiT("Today")],
        ["during:7d", uiT("Past 7 days")],
        ["during:march", uiT("In March")],
        [`during:${new Date().getFullYear()}`, uiT("This year")],
      ],
      icon: CalendarIcon,
    },
    {
      key: "before",
      get label() { return uiT("Before a day"); },
      syntax: "before:",
      about: uiT(
        "Messages sent before a day, not on it. Name the day as YYYY-MM-DD, today or yesterday.",
      ),
      examples: [["before:today", uiT("Before today")]],
      icon: CalendarIcon,
    },
    {
      key: "after",
      get label() { return uiT("After a day"); },
      syntax: "after:",
      about: uiT(
        "Messages sent on or after a day. Name the day as YYYY-MM-DD, today or yesterday.",
      ),
      examples: [["after:yesterday", uiT("Since yesterday")]],
      icon: CalendarIcon,
    },
    {
      key: "on",
      get label() { return uiT("On one day"); },
      syntax: "on:",
      about: uiT(
        "Messages sent on a single day. Name the day as YYYY-MM-DD, today or yesterday.",
      ),
      examples: [["on:yesterday", uiT("Yesterday")]],
      icon: CalendarIcon,
    },
    {
      key: "phrase",
      get label() { return uiT("Exact words"); },
      syntax: '"',
      about: uiT(
        "Words in quotes match together, in that order. Put - before a word to leave it out.",
      ),
      examples: [
        ['"release notes"', uiT("That phrase")],
        ["-draft", uiT("Without “draft”")],
      ],
      icon: ChatCircleIcon,
    },
  ];
  return filters.filter((filter) => !!filter);
}

/** What a filter's row types, as the guide shows it. */
export const syntaxOf = (filter: GuideFilter) =>
  filter.key === "phrase" ? "“…”" : filter.syntax;

/** The operator hue for a guide filter's dot. */
export const operatorOf = (filter: GuideFilter) =>
  filter.key === "people" ? "from" : filter.key;

/** A filter as it's typed, led by a dot in the hue of its operator. */
export function FilterSyntax({
  text,
  operator = text.slice(0, text.indexOf(":")),
}: {
  text: string;
  operator?: string;
}) {
  return (
    <ValueChip
      icon={
        <svg
          viewBox="0 0 12 12"
          className="search-guide-dot"
          data-operator={operator}
          aria-hidden="true"
        >
          <circle cx="6" cy="6" r="3" />
        </svg>
      }
    >
      <code>{text}</code>
    </ValueChip>
  );
}

/** What a filter finds, with examples to try. */
export function FilterGuidePreview({
  filter,
  onTry,
}: {
  filter: GuideFilter;
  onTry: (example: string) => void;
}) {
  return (
    <div className="search-peek-card">
      <div className="search-peek-summary">
        <div className="search-peek-head">
          <FilterSyntax operator={operatorOf(filter)} text={syntaxOf(filter)} />
          <span className="search-peek-title text-label">{filter.label}</span>
        </div>
        <p className="search-peek-about text-body-sm">{filter.about}</p>
      </div>
      {filter.examples.length > 0 && (
        <div className="search-guide-examples">
          <span className="text-label-sm text-subtle">{uiT("Try")}</span>
          <div className="search-guide-tries">
            {filter.examples.map(([example, meaning]) => (
              <NavigationItem
                key={example}
                variant="option"
                multiline
                // The field keeps focus, so typing carries on after the example.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onTry(example)}
                label={
                  <>
                    <FilterSyntax
                      operator={operatorOf(filter)}
                      text={example}
                    />{" "}
                    <span className="text-body-sm text-subtle">{meaning}</span>
                  </>
                }
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
