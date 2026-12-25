// New in GUJO Chat; see NOTICE-KOREAN.
// Claude settings for GUJO Chat alone. A computer can hold a connection meant
// for GUJO Chat's agents and not for the person's own Claude (such as the
// Claude app's), which `~/.claude/settings.json` would change too. Claude
// takes such a file for one process with `--settings`, above the person's own.
import type { Spawn } from "./claude";

const FOLDER = "~/.config/gujo-chat";
const FILE = "claude-settings.json";
export const CHAT_SETTINGS = `${FOLDER}/${FILE}`;

/** `spawn`, giving GUJO Chat's settings file, when there is one, to each
 * `claude` that reads settings. Reviews and protected runs read none. */
export const withChatSettings =
  (
    spawn: Spawn,
    files: Readonly<{
      stat(path: string): Promise<unknown>;
      resolveDirectory(
        path: string,
        options: { create: false },
      ): Promise<string>;
    }>,
  ): Spawn =>
  async (id, options) => {
    const args = options?.args ?? [];
    if (
      id !== "claude" ||
      options?.env?.CLAUDE_CONFIG_DIR ||
      args.includes("--setting-sources")
    )
      return spawn(id, options);
    const path = await files.stat(CHAT_SETTINGS).then(
      async () =>
        `${await files.resolveDirectory(FOLDER, { create: false })}/${FILE}`,
      (error: unknown) => {
        // The host's words for no such file, and for no home that could hold
        // one. Any other error stops, rather than start on another account.
        if (/no such file|no home directory/i.test(String(error)))
          return undefined;
        throw error;
      },
    );
    return spawn(
      id,
      path ? { ...options, args: ["--settings", path, ...args] } : options,
    );
  };
