// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiMessage, uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
// How Buzz's Claude authenticates: with the person's own Claude setup when
// it already works (as `claude auth status` finds it), and otherwise with the
// Claude subscription they sign in to, through Claude's own `auth login`: it
// opens Anthropic's page in the browser and keeps the sign-in itself, so the
// app never sees it. That button stays: see "Sign in" in README.md before
// changing it. No setup asks for an Anthropic API key. One saved by an earlier
// version keeps working and can be replaced or removed in Settings: native
// code keeps it in the OS credential store (`claude_key.rs`) and gives it to
// `claude` as `ANTHROPIC_API_KEY`, never back to the app. Last comes a key in
// the app's own environment.
//
// Builds can replace this one file with another way to sign in, so the rest
// of the plugin reaches authentication only through its exports: keep their
// names and shapes when changing it. The optional ClaudeAuth.Settings surface
// belongs to this authentication method; other implementations may omit it.
// Which of a turn's errors are about credentials is not this file's to say
// (`turn-errors.ts`): it says only how they are recovered (`turnRecovery`).
import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  type ComponentType,
  type ReactNode,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { Button } from "../../shared/design-system/ui/Button";
import { ClaudeSettings, type ClaudeConnection } from "./ClaudeSettings";
import { ApiKeyForm } from "../../features/settings/ApiKeyForm";
import inlineStyles from "../../shared/InlineReference.module.css";
import { deviceEnvNames, ownEnvNames } from "../agents/agent-env";
import { ENV, type Spawn } from "./claude";
import type { ClaudeNative } from "./native";
import { PROCESS_LIMIT } from "./sessions";
import type { ClaudeSetup, SetupState } from "./setup";
import {
  type ClaudeTurnRecovery,
  explainClaudeTurnError,
  REJECTED,
} from "./turn-errors";

const NO_KEY =
  "Claude isn’t signed in on this computer. Go to Settings → Claude to sign in.";
/** How an unfinished sign-in ends its step's output. */
const UNFINISHED = "The Claude sign-in wasn’t finished. Sign in again.";
/** Why a security review can't start: it runs apart from the person's own
 * sign-in, which its agents could change. */
const NO_REVIEW =
  "Claude can’t run security reviews with a Claude sign-in. Choose another model for reviews.";
/** What setup says while Claude has no working setup. */
export const CONNECT =
  "Sign in with the Claude subscription you already have. Your browser opens Claude’s own sign-in page.";
/** What a key costs, said wherever one is in use. */
export const KEY_BILLING =
  "Anthropic bills you for what the key uses, apart from any Claude subscription.";
const REJECTED_KEY =
  "Anthropic rejected the Claude API key. It may have been revoked or run out of credit. Paste a working key in Settings → Claude.";

/** Runs one process as a setup step, its output shown; throws unless it
 * succeeds. */
export type Step = (
  id: string,
  args: readonly string[],
  label: string,
) => Promise<void>;
type Env = Readonly<Record<string, string | null>>;

/** How long `claude auth status` may take; it reads only local settings. */
const STATUS_TIMEOUT_MS = 15_000;
/** What Claude's own turns run with. */
export type InUse =
  | "account"
  | "claude-key"
  | "claude"
  | "saved-key"
  | "device-key"
  | "environment-key";
type Connection = Readonly<{
  account?: string;
  /** Which sign-in the person's own setup has, when Claude says: a new one
   * changes it, though an expired one still reads as signed in. */
  login?: string;
  uses?: InUse;
  /** Signed in with a Claude account, so signing in again renews it. */
  renewable?: boolean;
  /** A key, key helper or token from a settings file, which protected agents don’t
   * read. */
  fromSettings?: boolean;
}>;

/** The person's own Claude setup, which works without Buzz's key: what
 * `claude auth status` finds in `~/.claude`, its settings and the app's
 * environment, asked as every Claude starts (`ENV`) and without the key:
 * found, or undefined when it is signed out; throws when Claude cannot say,
 * such as before Buzz's copy is installed. Nothing names a setup beyond
 * whether it is an account or a key, which is billed per use. It reads only
 * local settings, so revoked credentials still count until a turn fails. */
async function ownConnection(spawn: Spawn): Promise<Connection | undefined> {
  let stdout = "";
  const process = await spawn("claude", {
    args: ["auth", "status", "--json"],
    env: ENV,
    onStdout: (text) => {
      stdout += text;
    },
  });
  const timer = setTimeout(() => void process.kill(), STATUS_TIMEOUT_MS);
  try {
    await process.end();
    await process.exited;
  } finally {
    clearTimeout(timer);
  }
  // Signed out exits 1, still with its JSON.
  const status = JSON.parse(stdout) as {
    loggedIn?: unknown;
    authMethod?: unknown;
    apiKeySource?: unknown;
    loginExpiresAt?: unknown;
  } | null;
  if (!status || typeof status !== "object")
    throw new Error("Claude did not report its setup");
  if (status.loggedIn !== true) return undefined;
  const { authMethod, apiKeySource, loginExpiresAt } = status;
  return {
    ...(typeof loginExpiresAt === "string"
      ? { login: `${String(authMethod)} ${loginExpiresAt}` }
      : {}),
    uses:
      authMethod === "claude.ai"
        ? "account"
        : authMethod === "api_key"
          ? "claude-key"
          : "claude",
    renewable: authMethod === "claude.ai",
    // `ENV` takes the variable out, so only a settings file can have set it.
    fromSettings:
      apiKeySource === "ANTHROPIC_API_KEY" ||
      authMethod === "api_key_helper" ||
      authMethod === "oauth_token",
  };
}

/** The native store never returns saved credentials to setup or Settings.
 * Native code injects the key into the Claude processes that request it. */
const nativeStore = ():
  | Readonly<{
      /** Whether a key is saved. */
      status(): Promise<boolean>;
      /** Saves the key without echoing it. */
      save(key: string): Promise<void>;
      clear(): Promise<void>;
    }>
  | undefined =>
  isTauri()
    ? {
        status: async () => (await invoke("claude_api_key_status")) === true,
        save: (value) => invoke("claude_api_key_set", { value }),
        clear: () => invoke("claude_api_key_clear"),
      }
    : undefined;

/** Whether Claude leads the Harness list and is new agents' default
 * (`src/bundled/index.ts`). It does here: it signs in in the browser. */
export const leadsHarnesses = true;

/** Why a new protected Claude agent can't be made yet. */
export const PROTECTED_NEEDS =
  "Protected Claude agents need a Claude sign-in on this computer. A connection from a settings file does not reach them.";

/** Claude's credentials on this computer. */
export class ClaudeAuth {
  /** Which way this build authenticates. */
  readonly id = "buzz-claude-auth:api-key";
  /** What the agent type's row asks for while Claude cannot run. */
  readonly attentionLabel = "Sign in to Claude";
  /** Ends "Claude 2.1.0 …" while Claude cannot run. */
  readonly needs = "isn't signed in";
  /** An interactive sign-in setup runs as its step, when there is one. It
   * must reject unless the person ended up signed in: setup reports one that
   * resolves as a success and starts running sessions again for it. */
  readonly signIn: ((step: Step) => Promise<void>) | undefined = async (
    step,
  ) => {
    try {
      // Named, though it is the default: the other way in bills per use.
      await step("claude", ["auth", "login", "--claudeai"], "Sign-in");
    } catch {
      throw new Error(UNFINISHED);
    }
  };
  private saved: Promise<boolean> | undefined;
  /** The person's own setup, asked once until checked again. */
  private own: Promise<Connection | undefined> | undefined;
  /** Whether the last answer found the person's own setup; undefined until
   * one has. */
  private owned: boolean | undefined;
  /** What kind of setup that is. */
  private kind: Connection = {};
  /** What Claude's turns run with, as last checked. */
  inUse: InUse | undefined;
  private readonly listeners = new Set<() => void>();
  /** Told when a key is saved, which may let failed turns carry on. */
  private readonly saves = new Set<() => void>();

  private readonly store;

  constructor(
    private readonly spawn: Spawn | undefined,
    private readonly native?: Pick<
      ClaudeNative,
      "reviewHome" | "environmentKey"
    >,
  ) {
    this.store = spawn ? nativeStore() : undefined;
  }

  /** Optional management UI for this build's authentication method. */
  get Settings():
    | ComponentType<{
        setup: ClaudeSetup;
        active(): boolean;
        connection?: ClaudeConnection | undefined;
      }>
    | undefined {
    return ({ setup, active, connection }) => (
      <ClaudeSettings
        setup={setup}
        active={active}
        read={this.credentials}
        connect={uiT(CONNECT)}
        clearKey={() => this.clear()}
        connection={connection}
      />
    );
  }

  /** Told when a key is saved: unlike `subscribe`, never when one is
   * cleared or the person's own setup goes. */
  onSaved(listener: () => void) {
    this.saves.add(listener);
    return () => void this.saves.delete(listener);
  }

  /** Asks Claude which sign-in the person's own setup has: undefined when
   * it has none, or one that has expired by its own account; otherwise a
   * value a new sign-in changes. Rejects when Claude can't say. Its own
   * probe, so it never changes what launches and checks were told. */
  async login(): Promise<string | undefined> {
    if (!this.spawn) return undefined;
    const own = await ownConnection(this.spawn);
    // A setup launches no longer match is asked again at the next launch.
    if (!!own !== this.owned && this.ownCurrent) this.own = undefined;
    if (!own) return undefined;
    const expires = own.login && Date.parse(own.login.split(" ").pop() ?? "");
    if (expires && expires <= Date.now()) return undefined;
    return own.login ?? "";
  }

  /** Told when the credentials change, so running sessions start again. */
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Whether a key is saved, asked once until it is saved again or checked;
   * no key is asked again each time. */
  /** Whether a key was saved, as last asked: protected launches use it even
   * beside the person's own setup. */
  private keySaved = false;
  /** Whether `owned` is the latest probe's answer, not one before a probe
   * that failed. */
  private ownCurrent = false;
  /** Whether `keySaved` is an answer yet, not its starting value. */
  private keyKnown = false;

  /** Whether a key is saved: the only key reviews run with. */
  has() {
    const store = this.store;
    if (!store) return Promise.resolve(false);
    if (this.saved) return this.saved;
    const asking = store.status();
    this.saved = asking;
    // Only a saved key is kept: another Buzz on this computer may save one.
    const forget = () => {
      if (this.saved === asking) this.saved = undefined;
    };
    asking.then((saved) => {
      this.keySaved = saved;
      this.keyKnown = true;
      if (!saved) forget();
    }, forget);
    return asking;
  }

  /** The person's own setup, asked once until it is checked again. An
   * answer Claude could not give is not kept. A change of answer is a change
   * of credentials, so listeners are told. */
  /** The person's own setup, or none when the host is too full to ask, as
   * for any check that cannot make room. */
  private settled() {
    return this.connection().catch((error: unknown) => {
      if (error === PROCESS_LIMIT) return undefined;
      throw error;
    });
  }
  private connection() {
    const spawn = this.spawn;
    if (!spawn) return Promise.resolve(undefined);
    if (this.own) return this.own;
    const asking = ownConnection(spawn).then(
      (own) => {
        if (this.own === asking) {
          const changed = this.owned !== undefined && this.owned !== !!own;
          this.owned = !!own;
          this.kind = own ?? {};
          this.ownCurrent = true;
          if (changed) for (const listener of this.listeners) listener();
        }
        return own;
      },
      (error: unknown) => {
        if (this.own === asking) {
          this.own = undefined;
          // `owned` keeps the last answer for ordinary agents, but it is no
          // longer current, so it can't admit a protected one.
          this.ownCurrent = false;
        }
        // A full host is not a missing setup: the turn makes room and asks
        // again.
        if (error === PROCESS_LIMIT) throw error;
        return undefined;
      },
    );
    this.own = asking;
    return asking;
  }

  /** Whether Claude runs with the person's own setup rather than the key, as
   * last checked. */
  get usesOwnSetup() {
    return this.owned === true;
  }

  /** Whether Claude can run turns: an account to show, or undefined. */
  async check(): Promise<Connection | undefined> {
    this.saved = undefined;
    this.own = undefined;
    return (await this.find()) && {};
  }

  /** What Claude's turns run with. The person's own setup comes first, so a
   * key never overrides it; then the device list's key or the saved one, which
   * ordinary agents start with, in native code's order; then one the app's own
   * environment holds, so it is never billed in place of another. */
  private async find() {
    const own = await this.settled();
    if (own) this.inUse = own.uses;
    else {
      // Asked together, so the device list adds no wait to the check.
      const [key, device] = await Promise.all([this.has(), deviceSetsKey()]);
      this.inUse = device
        ? "device-key"
        : key
          ? "saved-key"
          : (await this.environmentKey())
            ? "environment-key"
            : undefined;
    }
    return this.inUse ? {} : undefined;
  }

  private async environmentKey() {
    return (await this.native?.environmentKey()) ?? false;
  }

  /** Whether a protected agent can run, as last sampled: the person's own
   * setup or a saved key. Protected launches never get the device list, so
   * it never counts. Undefined while either answer is unknown. */
  get protectedEligible(): boolean | undefined {
    if (this.keyKnown && this.keySaved) return true;
    if (!this.ownCurrent) return undefined;
    if (this.owned && !this.kind.fromSettings) return true;
    return this.keyKnown ? false : undefined;
  }

  /** `protectedEligible`, asked only for answers not yet sampled, so it
   * never starts a check over. */
  async protectedReady() {
    const known = this.protectedEligible;
    if (known !== undefined) return known;
    const quiet = () => undefined;
    let asking = this.connection();
    await Promise.all([asking.catch(quiet), this.has()]);
    // A newer check under way replaced that probe: its answer is the current one.
    while (this.own && this.own !== asking) {
      asking = this.own;
      await asking.catch(quiet);
    }
    // The current answer, never an older probe's: one a newer check replaced
    // may have answered yes after the newer one failed.
    const current = this.protectedEligible;
    // An answer Claude couldn't give is unknown, never a no.
    if (current === undefined)
      throw new Error("Claude couldn't say whether it is set up");
    return current;
  }

  /** What Settings needs, asked again: whether the person has a setup of
   * their own, and whether a key is saved, which security reviews still
   * need. */
  private readonly credentials = async () => {
    this.saved = undefined;
    this.own = undefined;
    const [own, key] = await Promise.all([this.settled(), this.has()]);
    await this.find();
    return {
      own: !!own,
      key,
      renewable: !!own?.renewable,
      fromSettings: !!own?.fromSettings,
      uses: this.inUse,
    };
  };

  /** Saves `key` for every `claude` started from now on; what to say. A
   * save can't be stopped once it reaches the store, so `signal` only
   * stops one that hasn't. */
  async save(key: string, signal?: AbortSignal) {
    const store = this.store;
    if (!store) throw new Error("Claude runs only in the desktop app");
    signal?.throwIfAborted();
    try {
      await store.save(key);
      this.keySaved = true;
      this.keyKnown = true;
    } finally {
      // A refused save leaves the key as it was; anything else may not.
      this.saved = undefined;
    }
    for (const listener of this.listeners) listener();
    for (const listener of this.saves) listener();
    return "Saved the Anthropic API key.";
  }

  /** Removes the saved key and retires sessions using it through the same
   * credential-change notification as replacement. */
  async clear() {
    const store = this.store;
    if (!store) throw new Error("Claude runs only in the desktop app");
    try {
      await store.clear();
      this.keySaved = false;
      this.keyKnown = true;
    } finally {
      this.saved = undefined;
    }
    for (const listener of this.listeners) listener();
  }

  /** `spawn`, starting each `claude` as the person set it up when that
   * works, and otherwise with the saved key, which native code sets itself,
   * or the environment's where no other is set. `required` refuses to start
   * one with none. Security reviews always run with the saved key, and
   * protected launches whenever one is saved. */
  authorize(spawn: Spawn, required = false): Spawn {
    return async (id, options) => {
      // Buzz's copy, and the protected release (`claude-protected-*`).
      if (id !== "claude" && !id.startsWith("claude-protected-"))
        return spawn(id, options);
      const args = options?.args ?? [];
      // The person's own setup is in `~/.claude`, so a Claude given a folder
      // of its own, a security review's, runs with the key. A protected
      // launch reads no settings files, where a setup can live (provider
      // variables, `apiKeyHelper`), and `auth status` cannot be asked that
      // way: it keeps the key when one is saved. Its version needs no
      // credentials.
      const ownSetupUsable =
        args[0] !== "--version" &&
        !options?.env?.CLAUDE_CONFIG_DIR &&
        (!args.includes("--setting-sources") || !(await this.has()));
      if (ownSetupUsable && (await this.connection()))
        return spawn(id, options);
      const noKey = async () =>
        !(await this.has()) && !(await agentSetsKey(options));
      if (
        id === "claude" &&
        (await this.environmentKey()) &&
        (await noKey())
      ) {
        const { ANTHROPIC_API_KEY: _removed, ...env } = options?.env ?? {};
        return spawn(id, { ...options, env });
      }
      if (required && (await noKey())) throw new Error(NO_KEY);
      return spawn(id, {
        ...options,
        secrets: [...(options?.secrets ?? []), "anthropic-api-key"],
      });
    };
  }

  /** Security reviews' own Claude folder (absolute), which contained agents
   * cannot write, and what they authenticate with: the key, which
   * `authorize` asks native code for. */
  async review(): Promise<Readonly<{ home: string; env: Env }>> {
    const native = this.native;
    if (!native) throw new Error("Claude reviews need the desktop app");
    if (!(await this.has())) throw new Error(uiT(NO_REVIEW));
    const home = await native.reviewHome();
    if (!home.startsWith("/"))
      throw new Error("Claude's review folder is unreadable");
    return { home, env: {} };
  }

  /** A failed review's error, as the person can act on it. */
  explain(error: string) {
    return REJECTED.test(error) ? REJECTED_KEY : error;
  }

  /** How a failed turn's credentials are recovered, as last checked: read
   * when a failure is reported, and checking nothing itself. A saved key
   * beside the person's own setup is still what protected launches use. */
  get turnRecovery(): ClaudeTurnRecovery {
    return this.usesOwnSetup
      ? { mode: "own-setup", savedKey: this.keySaved }
      : this.signIn
        ? { mode: "interactive" }
        : { mode: "api-key" };
  }

  /** A failed turn's error as the person can act on it, linking `settings`,
   * without Claude's words. Kept so this file's exports stay as they were:
   * the plugin explains failed turns itself, from `turnRecovery`. */
  explainTurn(error: string, settings: string) {
    if (refusedByBuzz(error))
      return uiT(
        "Claude isn’t signed in on this computer. Go to [Settings]({0}) to sign in, then try again.",
        { p0: settings },
      );
    return (
      explainClaudeTurnError(error, {
        settings,
        recovery: this.turnRecovery,
        refusedByBuzz,
      }) ?? error
    );
  }
}

/** Whether the device's variables set an Anthropic API key. */
const deviceSetsKey = async () =>
  !!(await deviceEnvNames())?.includes("ANTHROPIC_API_KEY");

/** Whether the device's variables or the local agent's own set an Anthropic
 * API key, which native code gives its `claude` in place of the saved one. */
const agentSetsKey = async (options: Parameters<Spawn>[1]) =>
  !!options?.secrets?.includes("agent-env") &&
  (
    await Promise.all([
      deviceEnvNames(),
      ...(options.envAgent ? [ownEnvNames(options.envAgent)] : []),
    ])
  ).some((names) => names?.includes("ANTHROPIC_API_KEY"));

/** Whether a turn's error is Buzz's own refusal to start Claude without a
 * key, rather than anything Claude said. */
export const refusedByBuzz = (error: string) => error.includes(NO_KEY);

/** What Claude runs with, in words: nobody is billed for a key unawares. */
export function inUseText(uses: InUse) {
  if (uses === "account")
    return uiT(
      "Claude runs with the Claude account signed in on this computer.",
    );
  if (uses === "claude")
    return uiT("Claude runs with the connection set up in Claude Code.");
  const key = {
    "claude-key": uiT(
      "Claude runs with the Anthropic API key set up in Claude Code.",
    ),
    "saved-key": uiT(
      "Claude runs with the Anthropic API key saved in GUJO Chat.",
    ),
    "device-key": uiT(
      "Claude runs with the Anthropic API key in your agents’ environment variables.",
    ),
    "environment-key": uiT(
      "Claude runs with the Anthropic API key in this computer’s environment (ANTHROPIC_API_KEY).",
    ),
  }[uses];
  return `${key} ${uiT(KEY_BILLING)}`;
}
const message = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** Whose program the download is and whose terms apply, said where it starts. */
export function ClaudeTerms() {
  return uiMessage(
    "GUJO Chat downloads Claude Code (about 340 MB) from Anthropic and keeps it up to date. {0} apply to it.",
    {
      p0: (
        <a
          className={inlineStyles.link}
          href="https://code.claude.com/docs/en/legal-and-compliance"
          target="_blank"
          rel="noreferrer"
        >
          {uiT("Anthropic’s terms")}
        </a>
      ),
    },
  );
}

/** How a sign-in that didn't finish ended, until something runs again. */
export const signInEnded = ({ running, output }: SetupState) =>
  !running && output.trimEnd().endsWith(UNFINISHED)
    ? uiT(UNFINISHED)
    : undefined;

/** A link to where Claude's running sign-in sends the browser, in case none
 * opened. */
export function SignInPage({ output }: { output: string }) {
  const page =
    /https:\/\/(?:claude\.ai|claude\.com|platform\.claude\.com)\/\S+/.exec(
      output,
    )?.[0];
  if (!page) return null;
  return (
    <a
      className={inlineStyles.link}
      href={page}
      target="_blank"
      rel="noreferrer"
    >
      {uiT("Open the sign-in page yourself")}
    </a>
  );
}

/** The browser sign-in: what it does, its progress and how it ended.
 * `controls` leaves out buttons its dialog already has. */
function AccountSignIn({
  setup,
  disabled,
  controls,
}: {
  setup: ClaudeSetup;
  disabled: boolean;
  controls: SignInControls;
}) {
  useUiLanguage();
  const state = useSyncExternalStore(setup.subscribe, setup.snapshot);
  const running = state.running === "sign-in";
  const ended = signInEnded(state);
  return (
    <div className="grid justify-items-start gap-3">
      <p className="m-0 text-body-sm text-secondary">
        {running ? uiT("Finish signing in in your browser.") : uiT(CONNECT)}
      </p>
      {running && <SignInPage output={state.output} />}
      {ended && (
        <p role="alert" className="buzz-field-error m-0">
          {ended}
        </p>
      )}
      {!running && controls !== "none" && (
        <Button
          size="sm"
          variant="prominent"
          disabled={disabled || !!state.running}
          onClick={() => void setup.run("sign-in")}
        >
          {uiT("Sign in")}
        </Button>
      )}
      {running && controls === "all" && (
        <Button size="sm" variant="ghost" onClick={() => void setup.cancel()}>
          {uiT("Cancel")}
        </Button>
      )}
    </div>
  );
}
type SignInControls = "none" | "start" | "all";

/** Setup's ask while Claude cannot run: the sign-in, or a key where a build
 * has none, once for every agent. `onSaved` follows a saved key, so a surface
 * can close. */
export function SignIn({
  controls = "all",
  ...props
}: KeySignInProps & { controls?: SignInControls }) {
  return props.setup.auth.signIn ? (
    <AccountSignIn
      setup={props.setup}
      disabled={props.disabled ?? false}
      controls={controls}
    />
  ) : (
    <KeySignIn {...props} />
  );
}

type KeySignInProps = Parameters<typeof KeySignIn>[0];
function KeySignIn({
  setup,
  disabled = false,
  readOnly = false,
  variant = "full",
  onSaved,
  active,
  onSavingChange,
  render,
}: {
  setup: ClaudeSetup;
  disabled?: boolean;
  readOnly?: boolean;
  variant?: "full" | "compact" | "dialog";
  onSaved?: (() => void) | undefined;
  active?: (() => boolean) | undefined;
  onSavingChange?: ((saving: boolean) => void) | undefined;
  /** Keep the form owner alive while its navigated presentation is hidden. */
  render?: ((form: ReactNode) => ReactNode) | undefined;
}) {
  return (
    <div className="grid gap-3">
      {/* Settings puts the introduction in its shared page header. */}
      {variant !== "dialog" && (
        <p className="m-0 text-body-sm text-secondary">{uiT(CONNECT)}</p>
      )}
      <KeyForm
        setup={setup}
        disabled={disabled}
        readOnly={readOnly}
        onSaved={onSaved}
        active={active}
        onSavingChange={onSavingChange}
        render={render}
      />
    </div>
  );
}

/** Claude's settings once it can run: replacing the key. `onSaved` follows
 * a saved key, so a surface can close. `onSavingChange` tells of a save in
 * flight, so a surface starts nothing else over it. */
export function SignedIn({
  setup,
  onSaved,
  onSavingChange,
}: {
  setup: ClaudeSetup;
  onSaved?: (() => void) | undefined;
  onSavingChange?: ((saving: boolean) => void) | undefined;
}) {
  return (
    <div className="grid gap-2">
      <p className="m-0 text-body-sm text-subtle">
        {setup.auth.inUse && inUseText(setup.auth.inUse)}
      </p>
      {/* As the person set Claude up, there is no key to replace here. */}
      {!setup.auth.usesOwnSetup && (
        <KeyForm
          setup={setup}
          replace
          onSaved={onSaved}
          onSavingChange={onSavingChange}
        />
      )}
    </div>
  );
}

/** Where an agent's own surface, such as its library card, says Claude
 * cannot run: setup is one step in Settings, not one per agent. */
export function Missing({
  openSettings,
}: {
  openSettings?: (() => void) | undefined;
}) {
  return (
    <p className="m-0 text-body-sm text-secondary">
      {openSettings
        ? uiMessage(
            "Claude isn’t signed in on this computer. Go to {0} to sign in.",
            {
              p0: (
                <button
                  type="button"
                  className={inlineStyles.link}
                  onClick={openSettings}
                >
                  {uiT("Settings")}
                </button>
              ),
            },
          )
        : uiT(NO_KEY)}
    </p>
  );
}

function KeyForm({
  setup,
  disabled = false,
  readOnly = false,
  replace = false,
  onSaved,
  active = () => true,
  onSavingChange,
  render,
}: {
  setup: ClaudeSetup;
  disabled?: boolean;
  readOnly?: boolean;
  replace?: boolean;
  onSaved?: (() => void) | undefined;
  active?: (() => boolean) | undefined;
  onSavingChange?: ((saving: boolean) => void) | undefined;
  render?: ((form: ReactNode) => ReactNode) | undefined;
}) {
  useUiLanguage();

  const [key, setKey] = useState("");
  const [saving, setSaving] = useState<AbortController>();
  // Kept until the form closes.
  const [saved, setSaved] = useState<{ ok: boolean; text: string }>();
  // Closing the form cancels a save.
  useEffect(() => () => saving?.abort(), [saving]);
  const save = async () => {
    if (!active() || !key.trim() || saving || disabled) return;
    const controller = new AbortController();
    setSaving(controller);
    onSavingChange?.(true);
    setSaved(undefined);
    try {
      const text = await setup.auth.save(key.trim(), controller.signal);
      setKey("");
      setSaved({ ok: true, text });
      await setup.check();
      onSaved?.();
    } catch (error) {
      if (!controller.signal.aborted)
        setSaved({ ok: false, text: message(error) });
    } finally {
      setSaving(undefined);
      onSavingChange?.(false);
    }
  };
  const form = (
    <ApiKeyForm
      label={replace ? uiT("Replace API key") : uiT("Anthropic API key")}
      description={
        replace
          ? uiT("Create a key at console.anthropic.com. GUJO Chat keeps it securely on this computer and gives it only to Claude, so commands your Claude agents run can read it.")
          : uiT("Your key will be stored securely on this computer.")
      }
      value={key}
      onValueChange={setKey}
      onSave={() => void save()}
      disabled={disabled}
      readOnly={readOnly}
      saving={!!saving}
      variant={replace ? "subtle" : "prominent"}
      feedback={
        saved && (
          <p
            role={saved.ok ? "status" : "alert"}
            className={
              saved.ok ? "m-0 text-body-sm text-subtle" : "buzz-field-error m-0"
            }
          >
            {saved.text}
          </p>
        )
      }
    />
  );
  return render ? render(form) : form;
}
