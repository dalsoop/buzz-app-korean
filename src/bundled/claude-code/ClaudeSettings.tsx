// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { isApplePlatform } from "../../features/shortcuts/format";
import { AlertDialog } from "../../shared/design-system/ui/AlertDialog";
import { Button } from "../../shared/design-system/ui/Button";
import { Dialog } from "../../shared/design-system/ui/Dialog";
import { Header } from "../../shared/design-system/ui/Header";
import { LoadingRegion } from "../../shared/design-system/ui/LoadingRegion";
import { PreferenceRow } from "../../shared/design-system/ui/PreferenceRow";
import { SettingsGroup } from "../../shared/design-system/ui/SettingsGroup";
import {
  ClaudeTerms,
  type InUse,
  inUseText,
  KEY_BILLING,
  SignIn,
  SignInPage,
  signInEnded,
} from "./auth";
import { SavedApiKey } from "../../features/settings/SavedApiKey";
import type { ClaudeSetup } from "./setup";

export type ClaudeConnection = {
  open: boolean;
  onOpenChange(open: boolean): void;
};

type Credentials = Readonly<{
  /** Whether the person has a Claude setup of their own, which Claude uses
   * over a saved key. */
  own: boolean;
  /** Whether a key is saved; security reviews always use it. */
  key: boolean;
  /** Whether that setup is a Claude account, which signing in again renews. */
  renewable?: boolean;
  /** Set up in a settings file, which protected agents don't read. */
  fromSettings?: boolean;
  /** What Claude's turns run with. */
  uses?: InUse | undefined;
}>;

/** The person's Claude sign-in: what it is, and the button that makes or
 * renews it. */
function AccountRow({
  setup,
  credentials,
  disabled,
}: {
  setup: ClaudeSetup;
  credentials: Credentials | undefined;
  disabled: boolean;
}) {
  const state = useSyncExternalStore(setup.subscribe, setup.snapshot);
  useEffect(() => {
    if (!setup.snapshot().status) void setup.check();
  }, [setup]);
  const [undownloaded, setUndownloaded] = useState(false);
  const own = !!credentials?.own;
  const start = async () => {
    const lacksCopy = () =>
      ["missing", "outdated"].includes(setup.snapshot().status?.state ?? "");
    if (lacksCopy()) await setup.run("install");
    setUndownloaded(lacksCopy());
    if (!lacksCopy()) await setup.run("sign-in");
  };
  const ended = undownloaded
    ? uiT(
        "The download didn’t finish. Check your internet connection, then try again.",
      )
    : signInEnded(state);
  return (
    <PreferenceRow
      title={uiT("Claude account")}
      subtitle={
        state.running === "sign-in" ? (
          <>
            {uiT("Finish signing in in your browser.")}{" "}
            <SignInPage output={state.output} />
          </>
        ) : state.running === "install"
            ? uiT("Downloading what the agent needs…")
            : own
              ? credentials.renewable
                ? uiT("Signed in.")
                : `${uiT("Already connected on this computer.")}${credentials.fromSettings ? ` ${uiT("Protected agents don’t read a connection from a settings file. They use a Claude sign-in.")}` : ""}`
              : (ended ??
                (credentials && (
                  <>
                    {uiT("Not signed in.")}{" "}
                    {state.status?.state === "missing" && <ClaudeTerms />}
                  </>
                )))
      }
      trailing={
        state.running === "sign-in" ? (
          <Button size="sm" onClick={() => void setup.cancel()}>
            {uiT("Cancel")}
          </Button>
        ) : (
          <Button
            size="sm"
            disabled={disabled || !credentials || !!state.running}
            onClick={() => void start()}
          >
            {credentials?.renewable ? uiT("Sign in again") : uiT("Sign in")}
          </Button>
        )
      }
    />
  );
}

/** Credentials are independent of the installed Claude version, so a missing
 * or outdated runtime never prevents removing a saved key. */
export function ClaudeSettings({
  setup,
  active,
  read,
  connect,
  clearKey,
  connection,
}: {
  setup: ClaudeSetup;
  active(): boolean;
  read(): Promise<Credentials>;
  /** What to say while Claude has neither a setup of its own nor a key. */
  connect: string;
  clearKey(): Promise<void>;
  connection?: ClaudeConnection | undefined;
}) {
  useUiLanguage();

  const [configured, setConfigured] = useState<boolean>();
  const [credentials, setCredentials] = useState<Credentials>();
  const own = credentials?.own;
  const [checking, setChecking] = useState(true);
  const [readError, setReadError] = useState("");
  const request = useRef(0);
  const [confirm, setConfirm] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState("");
  const [saving, setSaving] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [connectionId, setConnectionId] = useState(0);
  const connectionOpen = connection?.open ?? connecting;
  const changeConnection = useCallback(
    (open: boolean) => {
      setConnecting(open);
      if (!open) setConnectionId((id) => id + 1);
      connection?.onOpenChange(open);
    },
    [connection],
  );
  const section = useRef<HTMLElement>(null);
  const actionsButton = useRef<HTMLButtonElement>(null);
  const setButton = useRef<HTMLButtonElement>(null);
  const connectForm = useRef<HTMLDivElement>(null);
  const storage = isApplePlatform(navigator.platform)
    ? "this Mac’s Keychain"
    : "this device’s secure storage";
  const check = useCallback(async () => {
    const current = ++request.current;
    setChecking(true);
    setReadError("");
    try {
      const credentials = await read();
      if (request.current === current) {
        setConfigured(credentials.key);
        setCredentials(credentials);
      }
      return credentials;
    } catch (error) {
      if (request.current === current) {
        setReadError(String(error));
      }
    } finally {
      if (request.current === current) setChecking(false);
    }
  }, [read]);
  useEffect(() => {
    const unsubscribe = setup.auth.subscribe(() => void check());
    void check();
    return () => {
      request.current++;
      unsubscribe();
    };
  }, [setup, check]);
  /** Looks again for the person's own setup, made with the Claude CLI, which
   * ends key entry once it is found. */
  const refresh = async () => {
    await setup.check().catch(() => undefined);
    if ((await check())?.own) changeConnection(false);
  };
  useEffect(() => {
    if (connection?.open) void check();
  }, [connection?.open, check]);
  useEffect(() => {
    if (connectionOpen && configured === true) changeConnection(false);
  }, [connectionOpen, configured, changeConnection]);

  const clear = async () => {
    if (!active() || saving || clearing) return;
    setClearing(true);
    setClearError("");
    try {
      await clearKey();
      setConfigured(false);
      setConfirm(false);
      // A runtime refresh cannot undo the completed credential removal.
      await setup.check().catch(() => undefined);
    } catch (error) {
      setClearError(String(error));
    } finally {
      setClearing(false);
    }
  };
  const disabled = checking || saving || clearing || !!readError || !active();
  const feedback = readError ? (
    <div className="flex flex-wrap items-center gap-3">
      <p role="alert" className="buzz-field-error m-0">
        {readError}
      </p>
      <Button
        onClick={() => {
          void check();
          if (connectionOpen)
            connectForm.current
              ?.querySelector<HTMLInputElement>("input")
              ?.focus();
        }}
      >{uiT("Retry")}</Button>
    </div>
  ) : undefined;
  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-labelledby="claude-settings-title"
    >
      <Header
        id="claude-settings-title"
        title="Claude"
        subtitle={
          credentials?.uses
            ? inUseText(credentials.uses)
            : configured === false && !own && !checking && !readError
              ? connect
              : uiT("Manage Claude’s sign-in on this computer.")
        }
      />
      <div className="mt-section-gap grid gap-section-gap">
        <LoadingRegion
          pending={checking}
          label={uiT("Checking for a saved key…")}
          statusVisibility="screen-reader"
          feedback={
            connectionOpen && configured === false ? undefined : feedback
          }
        >
          {setup.auth.signIn && (
            <SettingsGroup>
              <AccountRow
                setup={setup}
                credentials={credentials}
                disabled={disabled}
              />
            </SettingsGroup>
          )}
          {configured === true ? (
            <SettingsGroup layout="form">
              <SavedApiKey
                label={uiT("Anthropic API key")}
                labelVisibility="visible"
                {...(own && {
                  description: `${uiT("Protected agents and Claude’s security reviews run with this key.")} ${uiT(KEY_BILLING)}`,
                })}
                credential={setup.auth}
                onSaved={() => setup.check()}
                active={active}
                disabled={disabled}
                conceal={confirm || clearing || !!readError || !active()}
                onSavingChange={setSaving}
                trigger={actionsButton}
                onRemove={() => {
                  if (active()) {
                    setClearError("");
                    setConfirm(true);
                  }
                }}
              />
            </SettingsGroup>
          ) : setup.auth.signIn ? null : (
            <SettingsGroup>
              <PreferenceRow
                title={uiT("Anthropic API key")}
                subtitle={
                  configured === false && !readError
                    ? uiT("No key saved.")
                    : undefined
                }
                trailing={
                  <Button
                    ref={setButton}
                    size="sm"
                    disabled={disabled || configured === undefined}
                    onClick={() => {
                      if (active() && !disabled) changeConnection(true);
                    }}
                  >{uiT("Set")}</Button>
                }
              />
            </SettingsGroup>
          )}
        </LoadingRegion>
      </div>
      {configured === false && !setup.auth.signIn && (
        <SignIn
          key={connectionId}
          variant="dialog"
          setup={setup}
          disabled={disabled}
          readOnly={checking || !!readError}
          active={active}
          onSavingChange={setSaving}
          onSaved={() => changeConnection(false)}
          render={(form) => (
            <Dialog
              open={connectionOpen && active()}
              visit
              title={uiT("Connect Claude")}
              description={
                <>
                  {!own && <>{connect} </>}{uiT("Create an API key at")}{" "}
                  <Button
                    variant="link"
                    size="text"
                    nativeButton={false}
                    role="link"
                    render={
                      <a
                        href="https://console.anthropic.com/settings/keys"
                        target="_blank"
                        rel="noreferrer"
                      />
                    }
                  >
                    console.anthropic.com
                  </Button>{" "}{uiT("and paste it below.")}</>
              }
              actions={
                !own && (
                  <Button
                    disabled={checking || saving}
                    // Natively disabled, it would blur out of the open dialog.
                    focusableWhenDisabled
                    onClick={() => void refresh()}
                  >{uiT("Refresh")}</Button>
                )
              }
              preventClose={saving}
              onOpenChange={(open) => !open && changeConnection(false)}
              initialFocus={() =>
                connectForm.current?.querySelector("input") ?? null
              }
              finalFocus={() =>
                actionsButton.current ?? setButton.current ?? section.current
              }
            >
              <LoadingRegion
                pending={checking}
                label={uiT("Checking for a saved key…")}
                statusVisibility="screen-reader"
                feedback={feedback}
              >
                <div ref={connectForm}>{form}</div>
              </LoadingRegion>
            </Dialog>
          )}
        />
      )}
      {confirm && (
        <AlertDialog
          title={uiT("Remove Claude API key?")}
          description={
            own
              ? uiT("This removes the key from {0}. Claude’s security reviews stop. A turn already running can finish.", { p0: storage })
              : uiT("This removes the key from {0}. New local Claude sessions need a Claude sign-in. A turn already running can finish.", { p0: storage })
          }
          pending={clearing}
          onClose={() => setConfirm(false)}
          finalFocus={() =>
            actionsButton.current ??
            setButton.current ??
            section.current?.querySelector<HTMLInputElement>("input") ??
            section.current
          }
          actions={
            <>
              <Button disabled={clearing} onClick={() => setConfirm(false)}>{uiT("Cancel")}</Button>
              <Button
                variant="destructive"
                loading={clearing}
                onClick={() => void clear()}
              >{uiT("Remove key")}</Button>
            </>
          }
        >
          {clearError && (
            <p role="alert" className="buzz-field-error m-0">
              {clearError}
            </p>
          )}
        </AlertDialog>
      )}
    </section>
  );
}
