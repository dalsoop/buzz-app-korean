// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { forwardRef, type ReactNode, useImperativeHandle } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { LiveCallbacks, LiveSnapshot } from "../relay/live";
import { useChannelWindow } from "../relay/react";
import { createRelaySession } from "../relay/session";
import {
  completeHeads,
  flush,
  keypair,
  roster,
  scriptedTransport,
  signed,
} from "../relay/testing";
import { ChannelTimeline } from "./ChannelTimeline";

// Every row is mounted; layout is browser-tested.
vi.mock("virtua", () => ({
  Virtualizer: forwardRef(function Virtualizer(
    {
      children,
      data = [],
    }: {
      children: ReactNode | ((row: unknown, index: number) => ReactNode);
      data?: readonly unknown[];
    },
    ref,
  ) {
    useImperativeHandle(ref, () => ({
      cache: undefined,
      findItemIndex: () => 0,
      getItemOffset: () => 0,
      scrollOffset: 0,
      scrollSize: 0,
      viewportSize: 0,
      scrollTo() {},
      scrollToIndex() {},
    }));
    return (
      <div>
        {typeof children === "function" ? data.map(children) : children}
      </div>
    );
  }),
}));

const viewer = keypair(),
  relay = keypair();
const owners: { dispose(): void }[] = [];
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  for (const owner of owners.splice(0)) owner.dispose();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it("says that a message written offline goes out by itself, then sends it", async () => {
  let live!: LiveCallbacks;
  let online = false;
  const sent: string[] = [];
  const wire = scriptedTransport(viewer.pubkey, relay.pubkey, {
    scope: "https://relay.example",
  });
  const owner = createRelaySession(
    {
      ...wire.transport,
      writer: {
        sign: async (template) => signed(viewer, template),
        publish: async (event) => {
          if (!online) throw new Error("The community is away");
          sent.push(event.content);
        },
      },
      subscribe(callbacks) {
        live = callbacks;
        return { update() {}, retry() {}, dispose() {} };
      },
    },
    { outboxStorage: { load: () => [], save() {} } },
  );
  owners.push(owner);
  const { session } = owner;
  const status = (value: LiveSnapshot["status"]) =>
    live.state({ status: value, routes: [] });
  status("connected");
  session.channels.ensure("c");
  live.receive([roster(relay, "c", [viewer.pubkey], 1)]);
  completeHeads(wire, relay, []);
  await flush();
  function Channel() {
    return (
      <ChannelTimeline
        channelId="c"
        scope="viewer"
        queries={session}
        window={useChannelWindow(session.channels, "c")}
        onOpenLink={() => false}
      />
    );
  }
  render(<Channel />);

  await act(async () => {
    status("retrying");
    session.messages.send("c", "Written offline");
    await flush();
  });
  expect(await screen.findByText("Written offline")).toBeVisible();
  expect(
    await screen.findByText(
      "Not sent yet. It goes out by itself once you’re connected again.",
    ),
  ).toBeVisible();
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();

  online = true;
  await act(async () => {
    status("connected");
    await flush();
  });
  await waitFor(() => expect(sent).toEqual(["Written offline"]));
});
