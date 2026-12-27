// New in GUJO Chat; see NOTICE-KOREAN.
// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import type {
  Agents,
  AgentProviderConnect,
  AgentProviderSnapshot,
  RegisteredAgentType,
} from "../../features/agents/service";
import type { RelaySession } from "../../features/relay/session";
import { FirstAgentStart } from "./FirstAgentStart";

afterEach(cleanup);

type Readiness = AgentProviderSnapshot["readiness"];

function harness(
  id: string,
  title: string,
  readiness: Readiness,
  connect: AgentProviderConnect | null = {
    account: title,
    hint: "In your browser",
    run: async () => {},
  },
) {
  const listeners = new Set<() => void>();
  let now: AgentProviderSnapshot = { readiness };
  const type = {
    id,
    key: `buzz.${id}/${id}`,
    title,
    defaults: () => ({ config: { from: id } }),
    provider: {
      snapshot: () => now,
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      check: () => {},
      connect: connect ?? undefined,
      DialogBody: () => <p>{title} setup</p>,
    },
  } as unknown as RegisteredAgentType;
  return {
    type,
    set: (next: Readiness) => {
      now = { readiness: next };
      for (const listener of listeners) listener();
    },
  };
}

function mount(types: readonly RegisteredAgentType[], name = "Mina") {
  const create = vi.fn(async (input: object) => ({ ...input, pubkey: "b" }));
  const profiles = new Map([["viewer", { name, nameIsFallback: !name }]]);
  const onCreated = vi.fn();
  render(
    <FirstAgentStart
      session={
        {
          viewer: "viewer",
          profiles: { subscribe: () => () => {}, snapshot: () => profiles },
        } as unknown as RelaySession
      }
      agents={{ create } as unknown as Agents}
      types={types}
      community="wss://chat.example"
      onCreated={onCreated}
      onCustomize={() => {}}
    />,
  );
  return { create, onCreated, user: userEvent.setup() };
}

it("starts an agent named after its owner in one press, on Claude ahead of Codex", async () => {
  const codex = harness("codex", "Codex", "ready");
  const claude = harness("claude-code", "Claude", "checking");
  const { create, onCreated, user } = mount([codex.type, claude.type]);
  // Codex is ready, but the choice waits for Claude's answer.
  expect(
    screen.queryByRole("button", { name: "Get started" }),
  ).not.toBeInTheDocument();
  act(() => claude.set("ready"));
  await user.click(screen.getByRole("button", { name: "Get started" }));
  expect(create).toHaveBeenCalledExactlyOnceWith({
    type: "buzz.claude-code/claude-code",
    name: "Mina’s agent",
    picture: expect.any(String),
    config: { from: "claude-code" },
    community: "wss://chat.example",
  });
  expect(onCreated).toHaveBeenCalledOnce();
});

it("creates nothing without a connection, and offers the agent once one is made", async () => {
  let finish!: () => void;
  const codex = harness("codex", "Codex", "attention", {
    account: "ChatGPT",
    hint: "In your browser",
    run: (onStep) =>
      new Promise((resolve) => {
        onStep("sign-in");
        finish = () => {
          codex.set("ready");
          resolve();
        };
      }),
  });
  const claude = harness("claude-code", "Claude", "attention");
  const { create, user } = mount([claude.type, codex.type]);
  expect(
    screen.queryByRole("button", { name: "Get started" }),
  ).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: /^ChatGPT/ }));
  expect(screen.getByRole("status")).toHaveTextContent("browser");
  await act(async () => finish());
  expect(create).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Get started" })).toBeEnabled();
});

it("says whose terms the download comes under, and what the agent will run with", async () => {
  const claude = harness("claude-code", "Claude", "attention", {
    account: "Claude",
    hint: "On this computer",
    inUse: "Claude runs with an API key.",
    Terms: () => <>Terms of the maker</>,
    run: async () => {},
  });
  mount([claude.type]);
  expect(screen.getByText("Terms of the maker")).toBeVisible();
  act(() => claude.set("ready"));
  expect(screen.getByText("Claude runs with an API key.")).toBeVisible();
});

it("keeps the choice, and says how it ended, while the pressed harness is checked again", async () => {
  // As Codex does: every check while signed out answers "checking" first.
  const codex = harness("codex", "Codex", "attention", {
    account: "ChatGPT",
    hint: "In your browser",
    run: async (onStep) => {
      codex.set("checking");
      await Promise.resolve();
      onStep("sign-in");
      codex.set("attention");
      throw new Error("The ChatGPT sign-in wasn’t finished.");
    },
  });
  const { user } = mount([codex.type]);
  await user.click(screen.getByRole("button", { name: /^ChatGPT/ }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The ChatGPT sign-in wasn’t finished.",
  );
});

it("offers no agent on a harness outside the two it can connect", () => {
  const claude = harness("claude-code", "Claude", "attention");
  const goose = harness("goose", "Goose", "ready", null);
  mount([goose.type, claude.type]);
  expect(screen.queryByRole("button", { name: "Get started" })).toBeNull();
  expect(screen.getByRole("button", { name: /^Claude/ })).toBeEnabled();
});

it("says why connecting failed and lets the person try again", async () => {
  const codex = harness("codex", "Codex", "attention", {
    account: "ChatGPT",
    hint: "In your browser",
    run: async () => {
      throw new Error("Sign-in ended (1).");
    },
  });
  const { user } = mount([codex.type]);
  await user.click(screen.getByRole("button", { name: /^ChatGPT/ }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Sign-in ended (1).",
  );
  expect(screen.getByRole("button", { name: /^ChatGPT/ })).toBeEnabled();
});

it("says that a cancelled connection stopped, and starts it again", async () => {
  const run = vi.fn<AgentProviderConnect["run"]>(
    (onStep, signal) =>
      new Promise((_, reject) => {
        onStep("sign-in");
        signal.addEventListener("abort", () => reject(signal.reason));
      }),
  );
  const claude = harness("claude-code", "Claude", "attention", {
    account: "Claude",
    hint: "In your browser",
    run,
  });
  const { create, user } = mount([claude.type]);
  await user.click(screen.getByRole("button", { name: /^Claude/ }));
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Cancelled. Choose one to start over.",
  );
  expect(screen.queryByRole("alert")).toBeNull();
  await user.click(screen.getByRole("button", { name: /^Claude/ }));
  expect(run).toHaveBeenCalledTimes(2);
  expect(create).not.toHaveBeenCalled();
});
