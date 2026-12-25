// New in GUJO Chat; see NOTICE-KOREAN.
import { expect, it, vi } from "vitest";
import { CHAT_SETTINGS, withChatSettings } from "./chat-settings";
import type { Spawn } from "./claude";

function chat(read: () => Promise<Uint8Array>) {
  const spawn = vi.fn<Spawn>(async () => ({}) as never);
  const readFile = vi.fn(read);
  const wrapped = withChatSettings(spawn, {
    readFile,
    resolveDirectory: async (path) => path.replace("~", "/Users/me"),
  });
  return {
    readFile,
    started: async (...call: Parameters<Spawn>) => {
      await wrapped(...call);
      return spawn.mock.lastCall?.[1]?.args;
    },
  };
}
const present = async () => new Uint8Array();
const absent = async () => {
  throw "No such file or directory (os error 2)";
};

it("gives each Claude it starts GUJO Chat's own settings file", async () => {
  const { started, readFile } = chat(present);
  expect(await started("claude", { args: ["auth", "status"] })).toEqual([
    "--settings",
    "/Users/me/.config/gujo-chat/claude-settings.json",
    "auth",
    "status",
  ]);
  expect(readFile).toHaveBeenCalledWith(CHAT_SETTINGS);
});

it("starts Claude as before without the file", async () => {
  const { started } = chat(absent);
  expect(await started("claude", { args: ["--version"] })).toEqual([
    "--version",
  ]);
});

it("keeps the file from reviews, protected runs and other programs", async () => {
  const { started, readFile } = chat(present);
  const pinned = ["--setting-sources", ""];
  expect(await started("claude", { args: pinned })).toEqual(pinned);
  expect(
    await started("claude", { args: ["-p"], env: { CLAUDE_CONFIG_DIR: "/r" } }),
  ).toEqual(["-p"]);
  expect(await started("claude-protected-arm64", { args: ["-p"] })).toEqual([
    "-p",
  ]);
  expect(readFile).not.toHaveBeenCalled();
});

it("starts nothing on another connection when the file can't be read", async () => {
  const { started } = chat(async () => {
    throw "Permission denied (os error 13)";
  });
  await expect(started("claude", { args: ["-p"] })).rejects.toBe(
    "Permission denied (os error 13)",
  );
});
