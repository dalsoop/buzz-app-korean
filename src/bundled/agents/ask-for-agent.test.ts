// New in GUJO Chat; see NOTICE-KOREAN.
// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import type { Navigation } from "../../features/navigation/controller";
import type { RelaySnapshot } from "../../features/relay/service";
import { readView, writeView } from "../../shared/view-state";
import { askForAgent } from "./ask-for-agent";

const bestie = "b".repeat(64);
const saved = vi.hoisted(() => ({ agent: undefined as string | undefined }));
vi.mock("../../features/solo/default-agent", () => ({
  savedAgentStore: () => ({ snapshot: () => saved.agent }),
}));

afterEach(() => localStorage.clear());

const scope = `wss://chat.example:${"a".repeat(64)}`;
const connection = {
  status: "ready",
  scope,
  session: {},
} as unknown as RelaySnapshot;

it("opens a chat with the Bestie, keeping a message already begun", () => {
  const open = vi.fn();
  const navigator = { open } as unknown as Navigation;
  saved.agent = undefined;
  expect(askForAgent(connection, navigator)).toBeUndefined();
  saved.agent = bestie;
  askForAgent(connection, navigator)?.();
  expect(open.mock.calls[0]?.[0].route.params).toMatchObject({ agent: bestie });
  expect(readView(scope, "solo:new-draft", "")).toMatch(/agent/);
  writeView(scope, "solo:new-draft", "My own words");
  askForAgent(connection, navigator)?.();
  expect(readView(scope, "solo:new-draft", "")).toBe("My own words");
});
