// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { ReadError } from "../../features/relay/errors";
import { createRelaySession } from "../../features/relay/session";
import {
  type Key,
  keypair,
  message,
  metadata,
  ownedProfile,
  roster,
  scriptedTransport,
  signed,
} from "../../features/relay/testing";
import {
  eventDto,
  type ReadFilter,
  type RelayEvent,
} from "../../features/relay/events";
import { matchesEvent } from "../../features/relay/projection";
import { SEARCH_DEBOUNCE_MS } from "../../shared/search-debounce";
import { PAGE_SIZE, useSearchMessages } from "./useSearchMessages";

it.each([
  { count: 0, scope: "crew", dropped: false },
  { count: 19, scope: "crew", dropped: false },
  { count: 20, scope: "crew", dropped: false },
  { count: 20, scope: undefined, dropped: true },
  { count: 20, scope: "crew", dropped: true },
])(
  "pages $count relay hits with scope=$scope and dropped=$dropped while preserving queued messages",
  async ({ count, scope, dropped }) => {
    const viewer = keypair();
    const relay = keypair();
    const wire = scriptedTransport(viewer.pubkey, relay.pubkey);
    const queued = Array.from({ length: 20 }, (_, index) => ({
      event: message(viewer, "crew", `queued ${index}`, 1700000100 + index),
      delivery: "unknown" as const,
    }));
    const discovery = [
      metadata(relay, "crew", "crew"),
      roster(relay, "crew", [viewer.pubkey]),
    ];
    const owner = createRelaySession(
      {
        ...wire.transport,
        writer: {
          sign: async (template) => signed(viewer, template),
          publish: async () => {},
        },
        query(filters, signal) {
          if (filters.some((filter) => filter.kinds?.includes(9)))
            return wire.transport.query(filters, signal);
          return Promise.resolve(
            discovery.filter((event) =>
              filters.some((filter) => filter.kinds?.includes(event.kind)),
            ),
          );
        },
      },
      { outboxStorage: { load: () => queued, save() {} } },
    );
    try {
      owner.session.channels.ensureList();
      await waitFor(() =>
        expect(owner.session.channels.get?.("crew")).toBeDefined(),
      );
      const { result } = renderHook(() =>
        useSearchMessages(owner.session, "before:2026-10-01", scope),
      );
      await waitFor(() => expect(wire.pending).toHaveLength(1));
      const first = wire.next();
      expect(first.filters).toEqual([
        {
          kinds: [40002, 40008, 9],
          limit: 20,
          ...(scope ? { "#h": [scope] } : {}),
          until: expect.any(Number),
        },
      ]);
      await act(async () =>
        first.respond([
          ...Array.from({ length: count - Number(dropped) }, (_, index) =>
            message(viewer, "crew", `remote ${index}`, 1700000000 + index),
          ),
          ...(dropped
            ? [message(viewer, "ghost", "inaccessible", 1700000000)]
            : []),
        ]),
      );
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(result.current.messages).toHaveLength(
        20 + count - Number(dropped),
      );
      expect(
        result.current.messages.some(({ channelId }) => channelId === "ghost"),
      ).toBe(false);
      expect(result.current.hasMore).toBe(count === 20);
      if (count === 20) {
        act(() => result.current.loadMore());
        await waitFor(() => expect(wire.pending).toHaveLength(1));
        const next = wire.next();
        expect(next.filters).toEqual([{ ...first.filters[0], page: 2 }]);
        await act(async () =>
          next.respond(
            dropped
              ? [message(viewer, "crew", "older page two hit", 1699999999)]
              : [],
          ),
        );
        await waitFor(() => expect(result.current.loadingMore).toBe(false));
        expect(result.current.hasMore).toBe(false);
        expect(result.current.messages).toHaveLength(20 + count);
        if (dropped)
          expect(result.current.messages.at(-1)?.preview).toBe(
            "older page two hit",
          );
      }
      expect(
        result.current.messages.filter(({ preview }) =>
          preview.startsWith("queued "),
        ),
      ).toHaveLength(20);
      expect(result.current.error).toBeUndefined();
      expect(result.current.moreError).toBeUndefined();
      act(() => result.current.loadMore());
      expect(wire.pending).toHaveLength(0);
    } finally {
      cleanup();
      owner.dispose();
    }
  },
);

it.each([
  { query: "deploy", limit: 60, next: 4 },
  // Without text the read is newest-first history, which isn't reranked.
  { query: "before:2026-10-01", limit: 20, next: 2 },
])(
  "reads $limit hits first for $query when three ranked pages are asked for",
  async ({ query, limit, next: nextPage }) => {
    const viewer = keypair();
    const relay = keypair();
    const wire = scriptedTransport(viewer.pubkey, relay.pubkey);
    const discovery = [
      metadata(relay, "crew", "crew"),
      roster(relay, "crew", [viewer.pubkey]),
    ];
    const owner = createRelaySession({
      ...wire.transport,
      query(filters, signal) {
        if (filters.some((filter) => filter.kinds?.includes(9)))
          return wire.transport.query(filters, signal);
        return Promise.resolve(
          discovery.filter((event) =>
            filters.some((filter) => filter.kinds?.includes(event.kind)),
          ),
        );
      },
    });
    try {
      owner.session.channels.ensureList();
      await waitFor(() =>
        expect(owner.session.channels.get?.("crew")).toBeDefined(),
      );
      const { result } = renderHook(() =>
        useSearchMessages(
          owner.session,
          query,
          undefined,
          undefined,
          undefined,
          "relevance",
          3,
        ),
      );
      await waitFor(() => expect(wire.pending).toHaveLength(1));
      const first = wire.next();
      expect(first.filters[0]?.limit).toBe(limit);
      await act(async () =>
        first.respond(
          Array.from({ length: limit }, (_, index) =>
            message(viewer, "crew", `deploy ${index}`, 1700000000 + index),
          ),
        ),
      );
      await waitFor(() => expect(result.current.hasMore).toBe(true));
      expect(result.current.messages).toHaveLength(limit);
      act(() => result.current.loadMore());
      await waitFor(() => expect(wire.pending).toHaveLength(1));
      // Later pages keep the page size, so page n + 1 starts where the first
      // read ended.
      expect(wire.next().filters).toEqual([
        { ...first.filters[0], limit: 20, page: nextPage },
      ]);
    } finally {
      cleanup();
      owner.dispose();
    }
  },
);

it("marks hits that mention the viewer, as unread counts them", async () => {
  const viewer = keypair();
  const other = keypair();
  const relay = keypair();
  const wire = scriptedTransport(viewer.pubkey, relay.pubkey);
  const discovery = [
    metadata(relay, "crew", "crew"),
    roster(relay, "crew", [viewer.pubkey, other.pubkey]),
  ];
  const owner = createRelaySession({
    ...wire.transport,
    archiveAuthority: relay.pubkey,
    query(filters, signal) {
      if (filters.some((filter) => filter.kinds?.includes(9)))
        return wire.transport.query(filters, signal);
      return Promise.resolve(
        discovery.filter((event) =>
          filters.some((filter) => filter.kinds?.includes(event.kind)),
        ),
      );
    },
  });
  // The relay p-tags a workflow's owner; only its explicit target mentions.
  const workflow = (text: string, created_at: number, mention: boolean) =>
    eventDto(
      message(relay, "crew", text, created_at, [
        ["buzz:workflow", "true"],
        ["buzz:workflow-owner", viewer.pubkey],
        ["p", viewer.pubkey],
        ...(mention ? [["buzz:workflow-mention", viewer.pubkey]] : []),
      ]),
    );
  try {
    owner.session.channels.ensureList();
    await waitFor(() =>
      expect(owner.session.channels.get?.("crew")).toBeDefined(),
    );
    const { result } = renderHook(() =>
      useSearchMessages(owner.session, "deploy"),
    );
    await waitFor(() => expect(wire.pending).toHaveLength(1));
    await act(async () =>
      wire
        .next()
        .respond([
          message(other, "crew", "deploy tagged", 1700000005, [
            ["p", viewer.pubkey],
          ]),
          message(other, "crew", "deploy other", 1700000004, [
            ["p", other.pubkey],
          ]),
          message(other, "crew", "deploy untagged", 1700000003),
          workflow("deploy owner attribution", 1700000002, false),
          workflow("deploy workflow mention", 1700000001, true),
        ]),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(
      result.current.messages.map(
        ({ preview, mentionsViewer, workflowOwnerId }) => [
          preview,
          mentionsViewer,
          workflowOwnerId,
        ],
      ),
    ).toEqual([
      ["deploy tagged", true, undefined],
      ["deploy other", undefined, undefined],
      ["deploy untagged", undefined, undefined],
      ["deploy owner attribution", undefined, viewer.pubkey],
      ["deploy workflow mention", true, viewer.pubkey],
    ]);
  } finally {
    cleanup();
    owner.dispose();
  }
});

it("shows each hit's latest edit by someone who may edit it", async () => {
  const viewer = keypair();
  const author = keypair();
  const bot = keypair();
  const relay = keypair();
  const wire = scriptedTransport(viewer.pubkey, relay.pubkey);
  const friday = message(author, "crew", "deploy Friday", 1700000003);
  const kept = message(author, "crew", "deploy kept", 1700000002);
  const agent = signed(author, {
    kind: 40002,
    content: JSON.stringify({ content: "deploy draft" }),
    created_at: 1700000001,
    tags: [["h", "crew"]],
  });
  const output = message(bot, "crew", "deploy token", 1700000000);
  const edit = (
    by: typeof author,
    target: { id: string },
    content: string,
    created_at: number,
  ) =>
    signed(by, {
      kind: 40003,
      content,
      created_at,
      tags: [
        ["h", "crew"],
        ["e", target.id],
      ],
    });
  const stored = [
    metadata(relay, "crew", "crew"),
    roster(relay, "crew", [viewer.pubkey, author.pubkey]),
    edit(author, friday, "deploy Monday", 1700000020),
    edit(author, friday, "deploy Sunday", 1700000010),
    edit(viewer, kept, "deploy hijacked", 1700000020),
    edit(author, agent, "deploy final", 1700000020),
    // The bot's owner, known only from its profile, which isn't loaded yet.
    edit(viewer, output, "deploy done", 1700000020),
    eventDto(await ownedProfile(bot, viewer)),
  ];
  const owner = createRelaySession({
    ...wire.transport,
    query(filters, signal) {
      if (filters.some((filter) => filter.kinds?.includes(9)))
        return wire.transport.query(filters, signal);
      return Promise.resolve(
        stored.filter((event) =>
          filters.some((filter) => filter.kinds?.includes(event.kind)),
        ),
      );
    },
  });
  try {
    owner.session.channels.ensureList();
    await waitFor(() =>
      expect(owner.session.channels.get?.("crew")).toBeDefined(),
    );
    const { result } = renderHook(() =>
      useSearchMessages(owner.session, "deploy"),
    );
    await waitFor(() => expect(wire.pending).toHaveLength(1));
    await act(async () => wire.next().respond([friday, kept, agent, output]));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.messages.map(({ text }) => text)).toEqual([
      "deploy Monday",
      "deploy kept",
      "deploy final",
      "deploy done",
    ]);
  } finally {
    cleanup();
    owner.dispose();
  }
});

it("shows one page when the wider first read exceeds the read budget", async () => {
  const viewer = keypair();
  const relay = keypair();
  const wire = scriptedTransport(viewer.pubkey, relay.pubkey);
  const discovery = [
    metadata(relay, "crew", "crew"),
    roster(relay, "crew", [viewer.pubkey]),
  ];
  const owner = createRelaySession({
    ...wire.transport,
    query(filters, signal) {
      if (filters.some((filter) => filter.kinds?.includes(9)))
        return wire.transport.query(filters, signal);
      return Promise.resolve(
        discovery.filter((event) =>
          filters.some((filter) => filter.kinds?.includes(event.kind)),
        ),
      );
    },
  });
  try {
    owner.session.channels.ensureList();
    await waitFor(() =>
      expect(owner.session.channels.get?.("crew")).toBeDefined(),
    );
    const { result } = renderHook(() =>
      useSearchMessages(
        owner.session,
        "deploy",
        undefined,
        undefined,
        undefined,
        "relevance",
        3,
      ),
    );
    await waitFor(() => expect(wire.pending).toHaveLength(1));
    const wide = wire.next();
    expect(wide.filters[0]?.limit).toBe(60);
    // Sixty long messages are past the 8 MiB budget; twenty short ones fit.
    const long = "deploy ".repeat(20_000);
    await act(async () =>
      wide.respond(
        Array.from({ length: 60 }, (_, index) =>
          message(viewer, "crew", long, 1700000000 + index),
        ),
      ),
    );
    await waitFor(() => expect(wire.pending).toHaveLength(1));
    const narrow = wire.next();
    expect(narrow.filters).toEqual([{ ...wide.filters[0], limit: 20 }]);
    await act(async () =>
      narrow.respond(
        Array.from({ length: 20 }, (_, index) =>
          message(viewer, "crew", `deploy ${index}`, 1700000000 + index),
        ),
      ),
    );
    await waitFor(() => expect(result.current.messages).toHaveLength(20));
    expect(result.current.error).toBeUndefined();
    expect(result.current.hasMore).toBe(true);
    act(() => result.current.loadMore());
    await waitFor(() => expect(wire.pending).toHaveLength(1));
    expect(wire.next().filters).toEqual([
      { ...wide.filters[0], limit: 20, page: 2 },
    ]);
  } finally {
    cleanup();
    owner.dispose();
  }
});

it("shows the error without a narrower read when the wider first read fails otherwise", async () => {
  const viewer = keypair();
  const relay = keypair();
  const wire = scriptedTransport(viewer.pubkey, relay.pubkey);
  const discovery = [
    metadata(relay, "crew", "crew"),
    roster(relay, "crew", [viewer.pubkey]),
  ];
  const owner = createRelaySession({
    ...wire.transport,
    query(filters, signal) {
      if (filters.some((filter) => filter.kinds?.includes(9)))
        return wire.transport.query(filters, signal);
      return Promise.resolve(
        discovery.filter((event) =>
          filters.some((filter) => filter.kinds?.includes(event.kind)),
        ),
      );
    },
  });
  try {
    owner.session.channels.ensureList();
    await waitFor(() =>
      expect(owner.session.channels.get?.("crew")).toBeDefined(),
    );
    const { result } = renderHook(() =>
      useSearchMessages(
        owner.session,
        "deploy",
        undefined,
        undefined,
        undefined,
        "relevance",
        3,
      ),
    );
    await waitFor(() => expect(wire.pending).toHaveLength(1));
    const wide = wire.next();
    expect(wide.filters[0]?.limit).toBe(60);
    // Only the read budget narrows the read: a relay that refuses this one
    // would refuse a smaller one too.
    await act(async () =>
      wide.fail(new ReadError("denied", "Relay read failed (403)", 403)),
    );
    await waitFor(() => expect(result.current.error).toBeDefined());
    expect(wire.pending).toHaveLength(0);
    expect(result.current.messages).toHaveLength(0);
  } finally {
    cleanup();
    owner.dispose();
  }
});

it("sends search_from: people across pages only when the relay advertises buzz-search-from and text is present", async () => {
  const relay = keypair(),
    viewer = keypair(),
    author = keypair();
  const wire = scriptedTransport(viewer.pubkey, relay.pubkey);
  const discovery = [
    metadata(relay, "crew", "crew"),
    roster(relay, "crew", [viewer.pubkey, author.pubkey]),
  ];
  const makeSession = (searchFrom?: true) =>
    createRelaySession({
      ...wire.transport,
      ...(searchFrom ? { searchFrom } : {}),
      query(filters, signal) {
        if (filters.some((filter) => filter.kinds?.includes(9)))
          return wire.transport.query(filters, signal);
        return Promise.resolve(
          discovery.filter((event) =>
            filters.some((filter) => filter.kinds?.includes(event.kind)),
          ),
        );
      },
    });
  const supported = makeSession(true);
  try {
    supported.session.channels.ensureList();
    await waitFor(() =>
      expect(supported.session.channels.get?.("crew")).toBeDefined(),
    );
    const { result, rerender } = renderHook(
      ({ query }) => useSearchMessages(supported.session, query),
      { initialProps: { query: "from:people" } },
    );
    // Without search text, `search_from` would 400 on the relay; wait for words.
    expect(result.current.needsText).toBe(true);
    expect(wire.pending).toHaveLength(0);

    rerender({ query: "from:people deploy" });
    await waitFor(() => expect(wire.pending).toHaveLength(1));
    const page1 = wire.next();
    expect(page1.filters[0]).toMatchObject({
      search: "deploy",
      search_from: "people",
    });
    expect(page1.filters[0]).not.toHaveProperty("authors");
    await act(async () =>
      page1.respond(
        Array.from({ length: PAGE_SIZE }, (_, i) =>
          message(author, "crew", `deploy ${i}`, 1700000100 - i),
        ),
      ),
    );
    await waitFor(() => expect(result.current.hasMore).toBe(true));

    await act(async () => result.current.loadMore());
    await waitFor(() => expect(wire.pending).toHaveLength(1));
    const page2 = wire.next();
    expect(page2.filters[0]).toMatchObject({
      search: "deploy",
      search_from: "people",
      page: 2,
    });
    await act(async () => page2.respond([]));

    // `from:agents` and `from:agent` both send `search_from: "agents"`.
    rerender({ query: "from:agent deploy" });
    await waitFor(() => expect(wire.pending).toHaveLength(1));
    const agentSearch = wire.next();
    expect(agentSearch.filters[0]).toMatchObject({
      search: "deploy",
      search_from: "agents",
    });
    await act(async () => agentSearch.respond([]));
  } finally {
    cleanup();
    supported.dispose();
  }

  // An older relay without `buzz-search-from` never receives `search_from`.
  const legacy = makeSession(undefined);
  try {
    legacy.session.channels.ensureList();
    await waitFor(() =>
      expect(legacy.session.channels.get?.("crew")).toBeDefined(),
    );
    const { result } = renderHook(() =>
      useSearchMessages(legacy.session, "from:people deploy"),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(wire.pending).toHaveLength(0);
  } finally {
    cleanup();
    legacy.dispose();
  }
});

/** #crew on a relay that answers every message search with `hits` and any
 * other read with what matches of `events`. */
async function crewSearch(
  hits: readonly RelayEvent[],
  events: readonly RelayEvent[],
  keys: { viewer: Key; relay: Key; members?: Key[] },
) {
  const searches: ReadFilter[] = [];
  const known = [
    metadata(keys.relay, "crew", "crew"),
    roster(
      keys.relay,
      "crew",
      [keys.viewer, ...(keys.members ?? [])].map(({ pubkey }) => pubkey),
    ),
    ...events,
  ];
  const owner = createRelaySession({
    ...scriptedTransport(keys.viewer.pubkey, keys.relay.pubkey).transport,
    query(filters) {
      const search = filters.find((filter) => filter.search !== undefined);
      if (search?.kinds?.includes(9)) {
        searches.push(search);
        return Promise.resolve([...hits]);
      }
      // Newest first and up to its limit, as the relay answers each filter.
      return Promise.resolve([
        ...new Set(
          filters.flatMap((filter) =>
            known
              .filter((event) => matchesEvent(eventDto(event), filter))
              .sort((a, b) => b.created_at - a.created_at)
              .slice(0, filter.limit),
          ),
        ),
      ]);
    },
  });
  owner.session.channels.ensureList();
  await waitFor(() =>
    expect(owner.session.channels.get?.("crew")).toBeDefined(),
  );
  return { owner, searches };
}

it("shows a hit as its conversation does: with its edit, gone once deleted or once the edit took the words away", async () => {
  const viewer = keypair();
  const author = keypair();
  const stranger = keypair();
  const relay = keypair();
  const said = (text: string, at: number) =>
    message(author, "crew", text, 1700000000 + at);
  const moved = said("배포는 금요일입니다", 9);
  const reworded = said("배포는 어려워요", 8);
  const deleted = said("배포는 취소입니다", 7);
  const moderated = said("배포는 비밀입니다", 6);
  const claimed = said("배포는 그대로입니다", 5);
  const change = (
    key: Key,
    kind: number,
    target: RelayEvent,
    content = "",
    at = 100,
    extra: string[][] = [],
  ) =>
    signed(key, {
      kind,
      content,
      created_at: 1700000000 + at,
      tags: [["h", "crew"], ["e", target.id], ...extra],
    });
  const { owner } = await crewSearch(
    [moved, reworded, deleted, moderated, claimed],
    [
      change(author, 40003, moved, "배포는 월요일입니다", 100),
      change(author, 40003, moved, "배포는 화요일입니다", 101),
      change(author, 40003, reworded, "출시가 어려워요"),
      change(author, 5, deleted),
      // The relay accepts this from the community's owner and names the kind.
      change(viewer, 5, moderated, "", 100, [["k", "9"]]),
      // Neither its author nor a moderator: the conversation ignores both.
      change(stranger, 40003, claimed, "가로챈 글입니다"),
      change(stranger, 5, claimed),
    ],
    { viewer, relay, members: [author, stranger] },
  );
  try {
    const { result } = renderHook(() =>
      useSearchMessages(owner.session, "배포는"),
    );
    await waitFor(() => expect(result.current.messages).not.toHaveLength(0));
    expect(result.current.messages.map(({ text }) => text)).toEqual([
      "배포는 화요일입니다",
      "배포는 그대로입니다",
    ]);
  } finally {
    cleanup();
    owner.dispose();
  }
});

it("leaves a deleted message out although another hit was edited more often than one page holds", async () => {
  const viewer = keypair();
  const author = keypair();
  const relay = keypair();
  const progress = message(author, "crew", "deploy 0%", 1700000000);
  const deleted = message(author, "crew", "deploy secret", 1700000001);
  const change = (
    kind: number,
    target: RelayEvent,
    content: string,
    at: number,
  ) =>
    signed(author, {
      kind,
      content,
      created_at: 1700000000 + at,
      tags: [
        ["h", "crew"],
        ["e", target.id],
      ],
    });
  const { owner } = await crewSearch(
    [progress, deleted],
    [
      change(5, deleted, "", 10),
      ...Array.from({ length: 500 }, (_, i) =>
        change(40003, progress, `deploy ${i + 1}`, 20 + i),
      ),
    ],
    { viewer, relay, members: [author] },
  );
  try {
    const { result } = renderHook(() =>
      useSearchMessages(owner.session, "deploy"),
    );
    await waitFor(() => expect(result.current.messages).not.toHaveLength(0), {
      timeout: 15_000,
    });
    expect(result.current.messages.map(({ text }) => text)).toEqual([
      "deploy 500",
    ]);
  } finally {
    cleanup();
    owner.dispose();
  }
}, 20_000);

it.each([
  // Two characters are a whole word in Korean, and particles hang onto it.
  { typed: "회의", finds: ["회의", "회의는", "회의에서"], tooShort: false },
  { typed: "3월", finds: ["3월", "3월에"], tooShort: false },
  {
    typed: "다음 회의",
    finds: ["다음 회의", "다음 회의를"],
    tooShort: false,
  },
  // The last consonant is still on its way to the next syllable.
  { typed: "회의ㄴ", finds: ["회의", "회의는"], tooShort: false },
  // One syllable starts too many words for the relay to rank.
  { typed: "회", finds: [], tooShort: true },
  { typed: "회ㅇ", finds: [], tooShort: true },
  { typed: "ㅎ", finds: [], tooShort: true },
  { typed: "QA", finds: [], tooShort: true },
])(
  "asks the relay for $finds when $typed is typed",
  async ({ typed, finds, tooShort }) => {
    const { owner, searches } = await crewSearch([], [], {
      viewer: keypair(),
      relay: keypair(),
    });
    try {
      const { result } = renderHook(() =>
        useSearchMessages(owner.session, typed),
      );
      expect(result.current.tooShort).toBe(tooShort);
      if (tooShort) {
        await new Promise((done) => setTimeout(done, SEARCH_DEBOUNCE_MS + 50));
        expect(searches).toEqual([]);
        return;
      }
      await waitFor(() => expect(searches).toHaveLength(1));
      expect(searches[0]?.search_mode).toBe("fulltext");
      expect(searches[0]?.search?.split(" or ")).toEqual(
        expect.arrayContaining(finds),
      );
    } finally {
      cleanup();
      owner.dispose();
    }
  },
);
