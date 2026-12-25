// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { newer, type EventData, type ReadFilter } from "../relay/events";
import { foldMessages } from "../relay/fold";
import type { VisibleEvent } from "../relay/projection";
import type { ReadOptions } from "../relay/reader";
import type { RelaySession } from "../relay/session";
import { searchTerms, termMatches } from "./snippet";

const EDIT = 40003;
const DELETIONS = [5, 9005];
/** Deletions and edits, which change what an earlier message says. */
export const CHANGE_KINDS = [...DELETIONS, EDIT];
/** The relay's largest page, and how many a search waits for. */
const PAGE = 500;
const MAX_PAGES = 4;

/** A message event with its content and files as they read now. */
export type CurrentEvent = EventData &
  Readonly<{
    /** An edit changed the words. */
    edited?: true;
    /** The edit it already contains; an older one changes nothing any more. */
    edit?: Pick<EventData, "id" | "created_at">;
  }>;

/** `known` changes of one message with `change` taken in: each deletion, and
 * only the newest edit of each signer, as an agent can edit one message many
 * times. One still being sent replaces none, since it may fail, and one that
 * failed changes nothing. */
export function withChange(
  known: readonly VisibleEvent[],
  change: VisibleEvent,
): readonly VisibleEvent[] {
  const held = known.some(({ id }) => id === change.id);
  if (change.delivery === "failed")
    return held ? known.filter(({ id }) => id !== change.id) : known;
  if (held) return known;
  const edit =
    !change.delivery &&
    change.kind === EDIT &&
    known.find(({ kind, pubkey }) => kind === EDIT && pubkey === change.pubkey);
  if (edit && newer(edit, change) === edit) return known;
  return [...known.filter((other) => other !== edit), change];
}

/** `event` as its conversation shows it after `changes`, or undefined once
 * deleted. The timeline's own fold decides which changes count, so search
 * takes no edit or deletion the conversation would not. */
export function currentEvent(
  session: Pick<RelaySession, "relayAuthor" | "workflowAuthority" | "profiles">,
  event: CurrentEvent,
  known: readonly EventData[],
): CurrentEvent | undefined {
  const { edit } = event;
  const changes = edit
    ? known.filter(
        (change) =>
          change.kind !== EDIT ||
          newer<typeof edit>(edit, change) === change,
      )
    : known;
  if (!changes.length) return event;
  const [row] = foldMessages(
    event.tags.find(([name]) => name === "h")?.[1] ?? "",
    session.relayAuthor ?? "",
    [event, ...changes],
    {
      includeReplies: true,
      signingAuthority: session.workflowAuthority,
      agentOwner: session.profiles.owner,
    },
  );
  if (!row?.editId) return row && event;
  const text = row.sourceContent ?? row.content;
  const files = changes.find(({ id }) => id === row.attachmentSourceId);
  const taken = changes.find(({ id }) => id === row.editId);
  return {
    ...event,
    ...(taken ? { edit: { id: taken.id, created_at: taken.created_at } } : {}),
    // An agent's message keeps its envelope, which its readers unwrap.
    content: event.kind === 40002 ? JSON.stringify({ content: text }) : text,
    tags: files
      ? [
          ...event.tags.filter(([name]) => name !== "imeta"),
          ...files.tags.filter(([name]) => name === "imeta"),
        ]
      : event.tags,
    ...(row.edited ? { edited: true as const } : {}),
  };
}

/** `events`, messages a finite read returned, as they read now. The relay's
 * search and history return each message as it was first sent, so this asks
 * once more for what changed them. */
export async function readCurrent(
  session: RelaySession,
  events: readonly EventData[],
  options: ReadOptions,
): Promise<readonly CurrentEvent[]> {
  if (!events.length) return [];
  const ids = events.map(({ id }) => id);
  const changes: VisibleEvent[] = [];
  // Deletions have pages of their own, so many edits of one message cannot
  // hide that another is gone.
  let filters: ReadFilter[] = [DELETIONS, [EDIT]].map((kinds) => ({
    kinds,
    "#e": ids,
    limit: PAGE,
  }));
  for (let round = 0; filters.length && round < MAX_PAGES; round++) {
    const page: readonly VisibleEvent[] = await session.read(filters, options);
    changes.push(...page.filter(({ delivery }) => delivery !== "failed"));
    filters = filters.flatMap((filter) => {
      const read = page
        .filter(
          (event) => !event.delivery && filter.kinds?.includes(event.kind),
        )
        .sort((a, b) => (newer(a, b) === a ? -1 : 1));
      const last = read.length < PAGE ? undefined : read.at(-1);
      return last
        ? [{ ...filter, until: last.created_at, before_id: last.id }]
        : [];
    });
  }
  return events.flatMap(
    (event) =>
      currentEvent(
        session,
        event,
        changes.filter(({ tags }) =>
          tags.some(([name, id]) => name === "e" && id === event.id),
        ),
      ) ?? [],
  );
}

/** Whether `text` still says what `search` looked for: each of its words, or
 * those of one side of an `or`. */
export const stillFinds = (text: string, search: string) =>
  search
    .split(/\s+or\s+/i)
    .some((side) =>
      searchTerms(side).every((term) => termMatches(text, [term]).length > 0),
    );
