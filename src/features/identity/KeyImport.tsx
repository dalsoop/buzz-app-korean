// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiMessage, uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { OnboardingBack } from "./OnboardingBack";
import {
  OnboardingChoice,
  OnboardingChoices,
  OnboardingStatus,
} from "./OnboardingChoices";
import { type ReactNode, useId, useRef, useState } from "react";
import { npubEncode } from "nostr-tools/nip19";
import { useFileDrop } from "../messages/use-file-drop";
import { Button } from "../../shared/design-system/ui/Button";
import { Field } from "../../shared/design-system/ui/Field";
import { EyeIcon, EyeSlashIcon } from "../../shared/design-system/icons";
import { IconButton } from "../../shared/design-system/ui/IconButton";
import { InputGroup } from "../../shared/design-system/ui/InputGroup";
import { Input } from "../../shared/design-system/ui/Input";
import styles from "./IdentitySetup.module.css";
import { classifyKeyImport, readKeyFile } from "./key-import";
import { OnboardingScreen } from "./OnboardingScreen";
import { SetupProgress } from "./SetupProgress";
import { builderlabHost } from "./builderlab-hosted";

/**
 * Pause for a key the user already has: paste or type an `nsec1…` key, or
 * drop or choose a small text file holding one. Valid input previews the
 * npub; Continue hands the nsec to native import. The key exists only in this
 * component's state and is never logged or stored, so leaving the page
 * discards it. While import runs the form gives way to the progress page on
 * the same screen but stays mounted, so a native refusal returns to it with
 * the typed key kept.
 * With `expectedPubkey`, only that key continues: any other valid nsec is
 * refused under the field. With `server`, it is the sign-in to a server that
 * just answered: the key leads, and this Mac's identity and Builderlab follow.
 */
export function KeyImport({
  server,
  expectedPubkey,
  automaticBackup = false,
  onBack,
  onLost,
  onImport,
  onFindLegacy,
  onRecoverySignIn,
  recoverySignInLabel = uiT("Sign in with Builderlab"),
  next,
}: {
  /** The server the key signs in to, before any account. */
  server?: { host: string; invited: boolean } | undefined;
  /** The hex key linked to the signed-in account, when the lane has one. */
  expectedPubkey?: string | undefined;
  /** `kept`: the account holds the key's backup, so a saved opt-out stands. */
  automaticBackup?: boolean | "kept";
  onBack: () => void;
  onLost?: (() => void) | undefined;
  /** Rejects with the native refusal, shown under the field. */
  onImport: (nsec: string) => Promise<void>;
  onFindLegacy?: (() => Promise<void>) | undefined;
  onRecoverySignIn?: (() => void) | undefined;
  recoverySignInLabel?: string;
  /** What first run does after the import, shown above the actions. */
  next?: ReactNode;
}) {
  useUiLanguage();

  const [text, setText] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [legacyFailure, setLegacyFailure] = useState<string>();
  const [findingLegacy, setFindingLegacy] = useState(false);
  const findLegacy = async () => {
    if (busy || !onFindLegacy) return;
    setBusy(true);
    setFindingLegacy(true);
    setLegacyFailure(undefined);
    try {
      await onFindLegacy();
    } catch (error) {
      setLegacyFailure(
        error instanceof Error
          ? error.message
          : "Couldn’t check this Mac. Try again.",
      );
    } finally {
      setBusy(false);
      setFindingLegacy(false);
    }
  };
  const form = useRef<HTMLFormElement>(null);
  const formId = useId();
  const picker = useRef<HTMLInputElement>(null);
  const input = classifyKeyImport(text);
  const expected =
    expectedPubkey === undefined ? undefined : npubEncode(expectedPubkey);
  const mismatch =
    input.kind === "nsec" && expected !== undefined && input.npub !== expected;
  const ready = input.kind === "nsec" && !mismatch;
  const change = (next: string) => {
    setText(next);
    setFailure(undefined);
  };
  const fromFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      change(await readKeyFile(file));
    } catch (error) {
      setFailure(
        error instanceof Error ? error.message : "Couldn’t read that file.",
      );
    }
  };
  // The whole form is the drop target; the hook rebinds when the form returns.
  const dragging = useFileDrop(form, !busy, (files) => void fromFile(files[0]));
  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    try {
      await onImport(input.nsec);
    } catch (error) {
      setFailure(
        error instanceof Error ? error.message : "Couldn’t import this key.",
      );
    } finally {
      setBusy(false);
    }
  };
  const message =
    (failure && uiT(failure)) ||
    (mismatch
      ? uiMessage(
          "That isn’t the key linked to this account. It expects {0}, the key on your other device.",
          {
            p0: (
              <code className="select-text break-all font-mono text-mono">
                {expected}
              </code>
            ),
          },
        )
      : input.kind === "encrypted"
        ? uiT(
            "Password-protected backups aren’t supported here yet. Paste the nsec1 key itself.",
          )
        : input.kind === "invalid"
          ? uiT("That doesn’t look like a valid nsec. Paste an nsec1 key.")
          : undefined);
  const signInRow = onRecoverySignIn && (
    <OnboardingChoice
      label={recoverySignInLabel}
      description={server && builderlabHost()}
      onClick={onRecoverySignIn}
    />
  );
  return (
    <OnboardingScreen
      labelledBy="welcome-title"
      step="identity"
      next={next}
      intro={
        busy ? (
          <SetupProgress
            label={
              findingLegacy
                ? uiT("Finding your identity…")
                : uiT("Importing your key…")
            }
          />
        ) : (
          <>
            {/* The onboarding import layout: the actions below submit through `form`. */}
            <form
              ref={form}
              id={formId}
              className={styles.flow}
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <h1
                id="welcome-title"
                tabIndex={-1}
                className="text-heading text-standard"
              >
                {!server
                  ? uiT("Enter your private key")
                  : server.invited
                    ? uiT("Connect to the server that invited you")
                    : uiT("Sign in to your server")}
              </h1>
              {server && (
                <OnboardingStatus tone="ok">
                  {uiMessage("{0} is connected", {
                    p0: (
                      <strong className="break-all text-label-sm text-standard">
                        {server.host}
                      </strong>
                    ),
                  })}
                </OnboardingStatus>
              )}
              <p className="m-0 text-body text-subtle">
                {!server
                  ? uiT(
                      "Paste your private key to sign in to GUJO Chat. You can also select or drop a text file with your key.",
                    )
                  : server.invited
                    ? uiT(
                        "Enter the private key to use on this server. The invite code and the server’s terms are checked when you join.",
                      )
                    : uiT(
                        "Sign in with the private key of the identity registered on the server. You can also select or drop a text file with your key.",
                      )}
              </p>
              {automaticBackup && (
                <p className="m-0 text-body-sm text-subtle">
                  {automaticBackup === "kept"
                    ? uiT(
                        "GUJO Chat syncs this key with your Builderlab account unless you chose to manage it yourself. Block can use that copy to restore your identity, including anywhere else you use it.",
                      )
                    : uiT(
                        "GUJO Chat syncs this key with your Builderlab account. Block can use that copy to restore your identity, including anywhere else you use it.",
                      )}
                </p>
              )}
              <div className={styles.importForm}>
                <Field
                  label={uiT("Private key (nsec)")}
                  error={message}
                  description={
                    input.kind === "nsec" && (
                      <>
                        {uiT("Public identity:")}{" "}
                        <code className="select-text break-all font-mono text-mono">
                          {input.npub}
                        </code>
                      </>
                    )
                  }
                >
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <InputGroup
                        trailing={
                          <IconButton
                            type="button"
                            aria-label={
                              revealed
                                ? uiT("Hide private key")
                                : uiT("Reveal private key")
                            }
                            icon={revealed ? <EyeSlashIcon /> : <EyeIcon />}
                            onClick={() => setRevealed(!revealed)}
                          />
                        }
                      >
                        <Input
                          type={revealed ? "text" : "password"}
                          data-secret-input
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="off"
                          spellCheck={false}
                          placeholder="nsec1…"
                          value={text}
                          onValueChange={change}
                          autoFocus
                        />
                      </InputGroup>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => picker.current?.click()}
                    >
                      {uiT("Browse")}
                    </Button>
                  </div>
                </Field>
              </div>
              {dragging && (
                <p className="m-0 text-body-sm text-subtle">
                  {uiT("Drop to use this file.")}
                </p>
              )}
              {legacyFailure && (
                <p role="alert" className="m-0 text-body-sm text-danger">
                  {uiT(legacyFailure)}
                </p>
              )}
              <OnboardingChoices>
                {onFindLegacy && (
                  <OnboardingChoice
                    label={
                      legacyFailure
                        ? uiT("Try again")
                        : server
                          ? uiT("Find my GUJO Chat identity on this Mac")
                          : uiT("Don’t have it? Find it on this Mac")
                    }
                    description={
                      server
                        ? undefined
                        : uiT(
                            "GUJO Chat can check for your old identity and use it to sign you in. Your Mac may ask you to allow access.",
                          )
                    }
                    onClick={() => void findLegacy()}
                  />
                )}
                {(server || legacyFailure) && signInRow}
                {onLost && (
                  <OnboardingChoice
                    label={uiT("I lost my key")}
                    onClick={onLost}
                  />
                )}
              </OnboardingChoices>
            </form>
            {/* Outside the form, so the key is its only field and Enter submits. */}
            <input
              ref={picker}
              type="file"
              className="sr-only"
              tabIndex={-1}
              aria-label={uiT("Key file")}
              accept=".txt,.key,text/plain"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                void fromFile(file);
              }}
            />
          </>
        )
      }
    >
      {!busy && (
        <>
          <OnboardingBack onClick={onBack} />
          <Button
            type="submit"
            form={formId}
            variant="prominent"
            disabled={!ready}
          >
            {uiT("Continue with this key")}
          </Button>
        </>
      )}
    </OnboardingScreen>
  );
}
