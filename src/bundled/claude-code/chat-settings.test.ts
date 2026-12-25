// New in GUJO Chat; see NOTICE-KOREAN.
import { expect, it, vi } from "vitest";
import { CHAT_SETTINGS, withChatSettings } from "./chat-settings";
import type { Spawn } from "./claude";

function chat(read: () => Promise<unknown>) {
  const spawn = vi.fn<Spawn>(async () => ({}) as never);
  const stat = vi.fn(read);
  const wrapped = withChatSettings(spawn, {
    stat,
    resolveDirectory: async (path) => path.replace("~", "/Users/me"),
  });
  return {
    stat,
    started: async (...call: Parameters<Spawn>) => {
      await wrapped(...call);
      return spawn.mock.lastCall?.[1]?.args;
    },
  };
}
const present = async () => ({ size: 1 });

it("gives each Claude it starts GUJO Chat's own settings file", async () => {
  const { started, stat } = chat(present);
  expect(await started("claude", { args: ["auth", "status"] })).toEqual([
    "--settings",
    "/Users/me/.config/gujo-chat/claude-settings.json",
    "auth",
    "status",
  ]);
  expect(stat).toHaveBeenCalledWith(CHAT_SETTINGS);
});

it.each([
  `Error: /Users/me/${CHAT_SETTINGS.slice(2)}: No such file`,
  "No home directory",
])("starts Claude as before without the file: %s", async (answer) => {
  const { started } = chat(async () => {
    throw answer;
  });
  expect(await started("claude", { args: ["--version"] })).toEqual([
    "--version",
  ]);
});

it("keeps the file from reviews, protected runs and other programs", async () => {
  const { started, stat } = chat(present);
  const pinned = ["--setting-sources", ""];
  expect(await started("claude", { args: pinned })).toEqual(pinned);
  expect(
    await started("claude", { args: ["-p"], env: { CLAUDE_CONFIG_DIR: "/r" } }),
  ).toEqual(["-p"]);
  expect(await started("claude-protected-arm64", { args: ["-p"] })).toEqual([
    "-p",
  ]);
  expect(stat).not.toHaveBeenCalled();
});

it("starts nothing on another connection when the file can't be read", async () => {
  const { started } = chat(async () => {
    throw "Permission denied (os error 13)";
  });
  await expect(started("claude", { args: ["-p"] })).rejects.toBe(
    "Permission denied (os error 13)",
  );
});
