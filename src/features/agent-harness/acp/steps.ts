// What a harness's session updates show, and how its requests are answered.

const STEP_KEYS = [
  "description",
  "path",
  "file_path",
  "pattern",
  "url",
  "query",
  "command",
];

/** A `session/update` as the step it shows: a tool call by its title and
 * target, thinking, or writing. `origin` marks a call to the Buzz server. */
export function stepLabel(
  update: Record<string, unknown>,
): { tool: string; target?: string; origin?: "buzz" } | undefined {
  switch (update.sessionUpdate) {
    case "tool_call": {
      const title = typeof update.title === "string" ? update.title : "";
      // goose titles a call for people, `shell · sleep 10` or
      // `buzz: channel list`, and names the tool, `buzz__channel_list`, and
      // its extension, `buzz`, in `_meta`. The title is the fallback for a
      // harness without that field.
      const meta = update._meta as
        | {
            goose?: {
              toolCall?: { toolName?: unknown; extensionName?: unknown };
            };
          }
        | undefined;
      const call = meta?.goose?.toolCall;
      const name =
        typeof call?.toolName === "string" && call.toolName
          ? call.toolName
          : undefined;
      const full = name ?? title.split(" · ")[0] ?? "";
      const tool = full.split(/__|: /).at(-1)?.trim() || "Tool";
      // The extension as goose names it, else the name's own server prefix.
      const buzz =
        typeof call?.extensionName === "string"
          ? call.extensionName === "buzz"
          : /^(?:(?:mcp__)?buzz__|buzz: )/.test(full);
      const origin = buzz ? { origin: "buzz" as const } : {};
      const input = (update.rawInput ?? {}) as Record<string, unknown>;
      const target = STEP_KEYS.map((key) => input[key]).find(
        (value): value is string => typeof value === "string" && !!value,
      );
      return target
        ? { tool, target: shortTarget(target), ...origin }
        : { tool, ...origin };
    }
    case "agent_thought_chunk":
      return { tool: "Thinking" };
    case "agent_message_chunk":
      return { tool: "Writing reply" };
    default:
      return undefined;
  }
}

/** Execution modes supported by ACP sessions and client permission gating. */
export const EXECUTION_MODES = [
  "default",
  "read-only",
  "plan",
  "accept-edits",
  "auto",
] as const;
export type ExecutionMode = (typeof EXECUTION_MODES)[number];

export type AcpModeDecision =
  | Readonly<{ action: "skip" }>
  | Readonly<{ action: "already-set" }>
  | Readonly<{ action: "set"; modeId: string }>
  | Readonly<{ action: "error"; message: string }>;

const MODE_CANDIDATES: Readonly<
  Record<Exclude<ExecutionMode, "default">, readonly string[]>
> = {
  "read-only": ["read-only", "readOnly", "plan"],
  plan: ["plan"],
  "accept-edits": ["accept-edits", "acceptEdits"],
  auto: ["auto"],
};

/** Whether `modeId` is permitted for an active execution mode. */
export function isAllowedSessionMode(
  modeId: unknown,
  mode?: ExecutionMode,
): boolean {
  if (!mode || mode === "default") return true;
  return typeof modeId === "string" && MODE_CANDIDATES[mode].includes(modeId);
}

/** Resolves the `session/set_mode` action for an opened ACP session.
 * Explicit modes fail closed before `session/prompt` when `modes`,
 * `availableModes`, or a matching safe mode ID is missing. */
export function resolveAcpMode(
  opened: unknown,
  mode?: ExecutionMode,
): AcpModeDecision {
  if (!mode || mode === "default") return { action: "skip" };
  const modes = (opened as { modes?: unknown } | null | undefined)?.modes as
    | { currentModeId?: unknown; availableModes?: unknown }
    | undefined;
  if (!modes || !Array.isArray(modes.availableModes))
    return {
      action: "error",
      message: `This ACP harness did not advertise session modes required for \`${mode}\`.`,
    };
  const current =
    typeof modes.currentModeId === "string" ? modes.currentModeId : undefined;
  const available = modes.availableModes
    .map((item) =>
      item && typeof item === "object"
        ? (item as { id?: unknown }).id
        : undefined,
    )
    .filter((id): id is string => typeof id === "string");
  const chosen = MODE_CANDIDATES[mode].find((cand) => available.includes(cand));
  if (!chosen)
    return {
      action: "error",
      message: `This ACP harness exposes no safe mode for \`${mode}\` (currentModeId=${current ?? "unknown"}).`,
    };
  if (current === chosen) return { action: "already-set" };
  return { action: "set", modeId: chosen };
}

const READ_ONLY_KINDS = new Set(["read", "search", "think"]);
const ACCEPT_EDITS_KINDS = new Set(["read", "search", "think", "edit"]);
const READ_ONLY_TOOL_NAMES = new Set([
  "read",
  "read_file",
  "view_file",
  "list_dir",
  "list_files",
  "find_by_name",
  "glob",
  "grep",
  "grep_search",
  "search",
  "ls",
]);
const EDIT_TOOL_NAMES = new Set([
  "edit",
  "edit_file",
  "write",
  "write_file",
  "multi_edit",
  "multiedit",
  "replace_file_content",
  "multi_replace_file_content",
  "write_to_file",
  "notebook_edit",
  "notebookedit",
]);

function toolNameOf(toolCall: Record<string, unknown>): string | undefined {
  const call = (
    toolCall._meta as
      | { goose?: { toolCall?: { toolName?: unknown } } }
      | undefined
  )?.goose?.toolCall;
  if (typeof call?.toolName === "string" && call.toolName) return call.toolName;
  if (typeof toolCall.name === "string" && toolCall.name) return toolCall.name;
  return undefined;
}

function extractBuzzToolName(
  toolCall: Record<string, unknown>,
): string | undefined {
  const call = (
    toolCall._meta as
      | {
          goose?: {
            toolCall?: { extensionName?: unknown; toolName?: unknown };
          };
        }
      | undefined
  )?.goose?.toolCall;
  if (call?.extensionName !== undefined && call.extensionName !== "buzz")
    return undefined;
  const raw = toolNameOf(toolCall);
  if (!raw) return undefined;
  const prefixed = /^(?:mcp__)?buzz__(.+)$/.exec(raw);
  if (prefixed) return prefixed[1];
  if (call?.extensionName === "buzz") return raw;
  return undefined;
}

function isBuzzToolCall(
  toolCall: Record<string, unknown>,
  buzzTools?: ReadonlySet<string>,
): boolean {
  if (!buzzTools || buzzTools.size === 0) return false;
  const name = extractBuzzToolName(toolCall);
  return name !== undefined && buzzTools.has(name);
}

function isAllowedToolCall(
  toolCall: Record<string, unknown> | undefined,
  mode: Exclude<ExecutionMode, "default" | "auto">,
  buzzTools?: ReadonlySet<string>,
): boolean {
  if (!toolCall) return false;
  if (toolCall.kind !== undefined && toolCall.kind !== null) {
    if (typeof toolCall.kind !== "string") return false;
    const kind = toolCall.kind.trim().toLowerCase();
    const kinds =
      mode === "accept-edits" ? ACCEPT_EDITS_KINDS : READ_ONLY_KINDS;
    if (kind.length > 0 && !kinds.has(kind)) return false;
    if (toolCall.kind.length > 0 && kind.length === 0) return false;
  }
  if (isBuzzToolCall(toolCall, buzzTools)) return true;
  const name = toolNameOf(toolCall)?.trim().toLowerCase();
  if (!name) return false;
  return (
    READ_ONLY_TOOL_NAMES.has(name) ||
    (mode === "accept-edits" && EDIT_TOOL_NAMES.has(name))
  );
}

function reject(params: Record<string, unknown>) {
  const options = Array.isArray(params.options)
    ? (params.options as {
        optionId?: unknown;
        kind?: unknown;
        name?: unknown;
      }[])
    : [];
  const matches = (item: { kind?: unknown; name?: unknown }, keyword: string) =>
    `${typeof item.kind === "string" ? item.kind : ""} ${typeof item.name === "string" ? item.name : ""}`
      .toLowerCase()
      .includes(keyword);
  const option =
    options.find((item) => matches(item, "reject_once")) ??
    options.find((item) => matches(item, "reject")) ??
    options.find((item) => matches(item, "deny"));
  return option && typeof option.optionId === "string"
    ? { outcome: "selected", optionId: option.optionId }
    : { outcome: "cancelled" };
}

/** Chooses the ACP `session/request_permission` outcome for the active mode.
 * Restricted modes enforce `toolCall.kind` before allowing (including Buzz
 * tools), verify `_meta.goose.toolCall.extensionName` when present, require an
 * exact allowlisted tool name or Buzz `tools/list` match, and select
 * `allow_once` only (never falling back to `allow_always`). */
export function pickPermissionOutcome(
  params: Record<string, unknown>,
  options: Readonly<{
    readOnly?: boolean;
    allowOnce?: boolean;
    mode?: ExecutionMode;
    buzzTools?: ReadonlySet<string>;
  }>,
) {
  if (options.readOnly) return { outcome: "cancelled" };
  const mode = options.mode;
  if (!mode || mode === "default" || mode === "auto")
    return allow(params, options.allowOnce);
  const toolCall =
    params.toolCall && typeof params.toolCall === "object"
      ? (params.toolCall as Record<string, unknown>)
      : undefined;
  return isAllowedToolCall(toolCall, mode, options.buzzTools)
    ? allowOnlyOnce(params)
    : reject(params);
}

/** Selects `allow_once` only, refusing to fall back to `allow_always`. */
function allowOnlyOnce(params: Record<string, unknown>) {
  const options = Array.isArray(params.options)
    ? (params.options as { optionId?: unknown; kind?: unknown }[])
    : [];
  const option = options.find((item) => item.kind === "allow_once");
  return option && typeof option.optionId === "string"
    ? { outcome: "selected", optionId: option.optionId }
    : { outcome: "cancelled" };
}

/** The option that allows the call, preferring one that keeps allowing
 * unless `once`. */
export function allow(params: Record<string, unknown>, once = false) {
  const options = Array.isArray(params.options)
    ? (params.options as { optionId?: unknown; kind?: unknown }[])
    : [];
  const [first, second] = once
    ? ["allow_once", "allow_always"]
    : ["allow_always", "allow_once"];
  const option =
    options.find((item) => item.kind === first) ??
    options.find((item) => item.kind === second);
  return option && typeof option.optionId === "string"
    ? { outcome: "selected", optionId: option.optionId }
    : { outcome: "cancelled" };
}

/** The JSON-RPC code of a harness's error answer, when `error` is one. */
/** A failure Buzz itself raised, with what the owner can do about it. Only
 * our own code throws one, so a harness's text can never pose as its hint. */
export class HintedError extends Error {
  constructor(
    message: string,
    readonly hint: string,
  ) {
    super(message);
  }
}

/** ACP's error code for a harness that needs its user to sign in. */
export const AUTH_REQUIRED = -32000;

export function codeOf(error: unknown) {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "number" ? code : undefined;
}

export function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const { message, data } = error as { message: unknown; data?: unknown };
    return typeof data === "string" && data
      ? `${message}: ${data}`
      : String(message);
  }
  return String(error);
}

function shortTarget(value: string) {
  return value.startsWith("/") ? (value.split("/").at(-1) ?? value) : value;
}
