// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiListFormat } from "../../shared/i18n/uiListFormat";
import { uiT } from "../../shared/i18n/uiTranslation";
import type {
  ChannelMessage,
  MembershipChange,
  Profile,
} from "../relay/contracts";

export type TimelineRow = ChannelMessage & {
  membershipRows?: readonly ChannelMessage[];
};
/** A Solo chat implies the agents its owner started it with; omit the owner's
 * agent additions and removals before the first message once history reaches
 * the chat's start. Later changes, people and agents added by someone else
 * still show. */
export function withoutStartingAgents(
  rows: readonly ChannelMessage[],
  owner: string | undefined,
  agents: ReadonlySet<string>,
  complete: boolean,
): readonly ChannelMessage[] {
  if (!complete || !owner) return rows;
  const first = rows.findIndex((row) => !row.membership);
  const start = first === -1 ? rows.length : first;
  const starting = (row: ChannelMessage) =>
    (row.membership?.type === "member_joined" ||
      row.membership?.type === "member_removed") &&
    row.membership.actor === owner &&
    agents.has(row.membership.target);
  return rows.some((row, index) => index < start && starting(row))
    ? rows.filter((row, index) => index >= start || !starting(row))
    : rows;
}

/** Only explicit additions and removals belong in the conversation. */
const visibleMembership = (change: MembershipChange) =>
  change.type === "member_removed" ||
  (change.type === "member_joined" && change.actor !== change.target);

/** Newest-anchored groups keep loaded keys stable when history is prepended.
 * Every uninterrupted membership run is one row, regardless of elapsed time.
 * A conversation entry (including a huddle) always breaks the group. */
export function membershipRows(
  rows: readonly ChannelMessage[],
): readonly TimelineRow[] {
  if (!rows.some((row) => row.membership)) return rows;
  rows = rows.filter(
    ({ membership }) => !membership || visibleMembership(membership),
  );
  const result: TimelineRow[] = [];
  for (let end = rows.length - 1; end >= 0; ) {
    const newest = rows[end];
    if (!newest) break;
    let start = end;
    while (newest.membership && start > 0 && rows[start - 1]?.membership)
      start--;
    result.push(
      start === end
        ? newest
        : {
            ...newest,
            createdAt: rows[start]?.createdAt ?? newest.createdAt,
            membershipRows: rows.slice(start, end + 1),
          },
    );
    end = start - 1;
  }
  return result.reverse();
}

/** The index of the row that renders an event. A hidden membership event, such
 * as a reading anchor saved before self-joins were hidden, resolves to the
 * nearest later rendered event, else the nearest earlier one. */
export function renderedRowIndex(
  rows: readonly TimelineRow[],
  events: readonly ChannelMessage[],
  id: string,
) {
  const find = (target: string) =>
    rows.findIndex(
      (row) =>
        row.id === target ||
        row.membershipRows?.some((member) => member.id === target),
    );
  const direct = find(id);
  const at = direct < 0 ? events.findIndex((event) => event.id === id) : -1;
  if (at < 0) return direct;
  for (let index = at + 1; index < events.length; index++) {
    const found = find(events[index]?.id ?? "");
    if (found >= 0) return found;
  }
  for (let index = at - 1; index >= 0; index--) {
    const found = find(events[index]?.id ?? "");
    if (found >= 0) return found;
  }
  return -1;
}

/** A prose segment; `id` marks a member name that may open that profile. */
export type MembershipPart = {
  text: string;
  id?: string;
  eventId?: string | undefined;
  preview?: { label: string; members: readonly { id: string; name: string }[] };
};

const plain = (text: string): MembershipPart => ({ text });

/** A sentence whose `{n}` are filled with parts, in the order its language
 * puts them. */
const sentence = (
  source: string,
  ...values: readonly (readonly MembershipPart[])[]
) =>
  uiT(source)
    .split(/(\{\{p\d+\}\}|\{\d+\})/)
    .flatMap((piece) => {
      const slot = /^\{(?:\{p)?(\d+)\}/.exec(piece)?.[1];
      if (slot) return values[Number(slot)] ?? [];
      return piece ? [plain(piece)] : [];
    });
const textOf = (parts: readonly MembershipPart[]) =>
  parts.map((part) => part.text).join("");

export function membershipDescription(
  rows: readonly ChannelMessage[],
  profiles: ReadonlyMap<string, Profile>,
  viewer?: string,
  resolveName?: (id: string, fallback: string) => string,
  agents?: ReadonlySet<string>,
) {
  const latest = new Map<string, MembershipChange & { eventId: string }>();
  for (const row of rows)
    if (row.membership && visibleMembership(row.membership))
      latest.set(row.membership.target, { ...row.membership, eventId: row.id });
  const changes = [...latest.values()];
  const first = changes[0];
  if (!first) return { targets: [], parts: [], text: "", title: "" };
  const targets = [...latest.keys()];
  const name = (
    id: string,
    subject = false,
    eventId = latest.get(id)?.eventId,
  ): MembershipPart => ({
    id,
    eventId,
    text:
      id === viewer
        ? subject
          ? uiT("You")
          : uiT("you")
        : (resolveName?.(id, profiles.get(id)?.name ?? id.slice(0, 10)) ??
          profiles.get(id)?.name ??
          id.slice(0, 10)),
  });
  const list = (items: readonly MembershipPart[]) => {
    let next = 0;
    return uiListFormat()
      .formatToParts(items.map((item) => item.text))
      .map((part) =>
        part.type === "element"
          ? (items[next++] ?? plain(part.value))
          : plain(part.value),
      );
  };
  // Each person appears only under their latest visible action.
  const kinds = new Set(changes.map((change) => change.type));
  if (
    targets.length > 3 ||
    kinds.size > 1 ||
    (first.type === "member_removed" &&
      changes.some((change) => change.actor !== first.actor))
  ) {
    const parts: MembershipPart[] = [];
    for (const type of ["member_joined", "member_removed"] as const) {
      const added = type === "member_joined";
      const people = [
        ...new Set(
          changes
            .filter((change) => change.type === type)
            .map((change) => change.target),
        ),
      ];
      const person = people[0];
      if (!person) continue;
      if (parts.length) parts.push(plain(" · "));
      const lead = [name(person, true)];
      const others = people.length - 1;
      if (others) {
        const agentCount = people.filter((id) => agents?.has(id)).length;
        const previewLabel = added
          ? agentCount === 0
            ? "People who were added"
            : agentCount === people.length
              ? "Agents who were added"
              : "Members who were added"
          : agentCount === 0
            ? "People who were removed"
            : agentCount === people.length
              ? "Agents who were removed"
              : "Members who were removed";
        parts.push(
          ...sentence(
            added ? "{0} and {1} were added" : "{0} and {1} were removed",
            lead,
            [
              {
                text: uiT(others === 1 ? "{0} other" : "{0} others", {
                  p0: others,
                }),
                preview: {
                  label: uiT(previewLabel),
                  members: people.map((id) => ({
                    id,
                    name: name(id, true).text,
                  })),
                },
              },
            ],
          ),
        );
      } else if (person === viewer)
        parts.push(
          ...sentence(added ? "{0} were added" : "{0} were removed", lead),
        );
      else
        parts.push(
          ...sentence(added ? "{0} was added" : "{0} was removed", lead),
        );
    }
    const detail = changes.map((change) => {
      const you = change.target === viewer;
      return textOf(
        sentence(
          change.type === "member_removed"
            ? you
              ? "{0} were removed by {1}"
              : "{0} was removed by {1}"
            : you
              ? "{0} were added by {1}"
              : "{0} was added by {1}",
          [name(change.target, true)],
          [name(change.actor)],
        ),
      );
    });
    return {
      targets,
      parts,
      text: textOf(parts),
      title: [...new Set(detail)].join("; "),
    };
  }
  const lead = [name(first.target, true)];
  const actor = [name(first.actor, false, first.eventId)];
  const others = targets.slice(1, 3);
  const rest = list(others.map((id) => name(id)));
  const you = first.target === viewer;
  let parts: MembershipPart[];
  if (first.type === "member_removed")
    parts = rest.length
      ? sentence(
          you
            ? "{0} were removed by {1}, along with {2}"
            : "{0} was removed by {1}, along with {2}",
          lead,
          actor,
          rest,
        )
      : sentence(
          you ? "{0} were removed by {1}" : "{0} was removed by {1}",
          lead,
          actor,
        );
  else if (!changes.every(({ actor }) => actor === first.actor))
    parts = sentence(
      you ? "{0} were added along with {1}" : "{0} was added along with {1}",
      lead,
      rest,
    );
  else
    parts = rest.length
      ? sentence(
          you
            ? "{0} were added by {1}, along with {2}"
            : "{0} added by {1}, along with {2}",
          lead,
          actor,
          rest,
        )
      : sentence(
          you ? "{0} were added by {1}" : "{0} added by {1}",
          lead,
          actor,
        );
  return {
    targets,
    parts,
    text: textOf(parts),
    title: list(targets.map((id) => name(id)))
      .map((part) => part.text)
      .join(""),
  };
}
