// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// GUJO Chat first-run landing: choose the server first, as an on-premise
// install does, with Block's hosted Builderlab as an optional way in.
import { useEffect, useRef, useState } from "react";
import { uiShown } from "../../shared/i18n/uiShown";
import { uiMessage, uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import {
  CaretDownIcon,
  CaretUpIcon,
  XIcon,
} from "../../shared/design-system/icons";
import { Button } from "../../shared/design-system/ui/Button";
import { Field } from "../../shared/design-system/ui/Field";
import { IconButton } from "../../shared/design-system/ui/IconButton";
import { Input } from "../../shared/design-system/ui/Input";
import { InputGroup } from "../../shared/design-system/ui/InputGroup";
import { Radio, RadioGroup } from "../../shared/design-system/ui/RadioGroup";
import { configuredRelayPolicy } from "../communities/destination";
import {
  failureDetail,
  type FindFailure,
  findCommunity,
  type FoundCommunity,
  lookupFailure,
  nativeRelayFetch,
  type RelayFetch,
} from "../communities/find-community";
import { LOOKUP_FAILURES } from "../communities/FindCommunity";
import { enteredCommunity } from "./CommunityUrlField";
import { OnboardingAside } from "./OnboardingBack";
import { OnboardingStatus } from "./OnboardingChoices";
import styles from "./IdentitySetup.module.css";

export type ServerRoute = "server" | "invite" | "recover";

/** Block's upstream app, which GUJO Chat is forked from. */
export const UPSTREAM_URL = "https://github.com/block/buzz-app";

/**
 * The address an organisation's build names for first run: the relay policy's
 * pinned community wins over the packaged default community. Neither is a
 * saved choice; the landing only fills its empty field with it.
 */
export function defaultServerAddress(
  policy = configuredRelayPolicy,
  packaged: string = import.meta.env?.VITE_BUZZ_OPEN_RELAY ?? "",
): string {
  return policy?.pinned ?? packaged ?? "";
}

/** The address in the open field, once somebody asked whether it answers. */
type Check =
  | { status: "empty" }
  | { status: "checking" }
  | { status: "found"; found: FoundCommunity; code: string }
  | { status: "failed"; failure: FindFailure; detail: string };

/**
 * The first-run landing for a device with nothing saved. On-premise is the
 * default: its address field is open from the start, the way in for a
 * self-hosted relay. An invite link names its own server, and recovery finds
 * an identity used before. Block's Builderlab sign-up stays as a small link.
 * An address is checked where it was typed: nothing leaves this page until
 * its server answered.
 */
export function ServerChoice({
  route,
  onRouteChange,
  address,
  onAddressChange,
  invite,
  onInviteChange,
  prefilled,
  disabled = false,
  onConnect,
  onRecover,
  onBuilderlab,
  request = nativeRelayFetch,
}: {
  route: ServerRoute;
  onRouteChange: (route: ServerRoute) => void;
  address: string;
  onAddressChange: (address: string) => void;
  invite: string;
  onInviteChange: (invite: string) => void;
  /** The address came from the build, not from the person. */
  prefilled: boolean;
  disabled?: boolean;
  /** Takes over the server that answered, with an invite link's code ("" for an address). */
  onConnect: (found: FoundCommunity, code: string) => void;
  onRecover: () => void;
  onBuilderlab?: (() => void) | undefined;
  request?: RelayFetch;
}) {
  useUiLanguage();

  const [check, setCheck] = useState<Check>();
  const lookup = useRef<AbortController>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => lookup.current?.abort(), []);
  /** Whatever was found or failed was said of another address. */
  const reset = () => {
    lookup.current?.abort();
    setCheck(undefined);
  };
  const value = route === "server" ? address : invite;
  // An invite link lets whoever reads it in, so its code shows only while it
  // is typed: not once its server answered, nor on the way back here.
  const [typing, setTyping] = useState(false);
  const settled = typing ? undefined : enteredCommunity(value);
  const hidden = settled?.code ? `${settled.origin}/invite/••••••` : undefined;
  const change = (next: string) => {
    reset();
    setTyping(true);
    (route === "server" ? onAddressChange : onInviteChange)(next);
  };
  const submit = () => {
    if (route === "recover") return onRecover();
    if (check?.status === "checking") return;
    if (check?.status === "found") return onConnect(check.found, check.code);
    const entered = enteredCommunity(value);
    if (!entered || (route === "invite" && !entered.code))
      return setCheck({ status: "empty" });
    const { origin, code } = entered;
    const host = new URL(origin).host;
    const controller = new AbortController();
    lookup.current?.abort();
    lookup.current = controller;
    setCheck({ status: "checking" });
    findCommunity(origin, request, controller.signal).then(
      (found) => {
        if (controller.signal.aborted) return;
        setTyping(false);
        setCheck({ status: "found", found, code });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const detail = failureDetail(error);
        // The page shows `detail` too; the log also keeps the original error.
        console.warn("[server-choice] lookup failed", { host, detail }, error);
        setCheck({ status: "failed", failure: lookupFailure(error), detail });
      },
    );
  };
  const error =
    check?.status === "empty" ? (
      route === "server" ? (
        uiT("Enter a server address.")
      ) : (
        uiT("Enter the full invite link.")
      )
    ) : check?.status === "failed" ? (
      <>
        {check.failure === "unreachable"
          ? uiT("Check your network and server address.")
          : LOOKUP_FAILURES[check.failure].message}
        {/* A reference to quote to support. */}
        <span className="block break-words font-mono text-caption text-subtle">
          {uiShown(check.detail)}
        </span>
      </>
    ) : undefined;
  const entry = (
    // biome-ignore lint/a11y/noStaticElementInteractions: The radio group around it moves its choice with the arrow keys; in here they move the text cursor.
    <div
      className={styles.serverEntry}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <Field
        label={route === "server" ? uiT("Server address") : uiT("Invite link")}
        labelVisibility="hidden"
        description={
          check?.status === "checking" ? (
            <OnboardingStatus>{uiT("Checking the relay…")}</OnboardingStatus>
          ) : check?.status === "found" ? (
            <OnboardingStatus tone="ok">
              {uiT("Connected · {0}", { p0: check.found.host })}
            </OnboardingStatus>
          ) : route === "invite" ? (
            uiT("Paste the full link, not just the code.")
          ) : prefilled && address ? (
            uiT("Provided by your organization.")
          ) : (
            uiT("Use an HTTPS or WSS address, or a hostname.")
          )
        }
        error={error}
        disabled={disabled}
      >
        <InputGroup
          trailing={
            value && !disabled ? (
              <IconButton
                variant="bare"
                size="sm"
                aria-label={uiT("Clear")}
                icon={<XIcon />}
                onClick={() => {
                  change("");
                  input.current?.focus();
                }}
              />
            ) : undefined
          }
        >
          <Input
            ref={input}
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder={
              route === "server"
                ? "https://chat.example.com"
                : "https://chat.example.com/invite/…"
            }
            value={hidden ?? value}
            readOnly={!!hidden}
            disabled={disabled}
            onChange={(event) => change(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing)
                return;
              event.preventDefault();
              submit();
            }}
          />
        </InputGroup>
      </Field>
    </div>
  );
  const choices: readonly {
    value: ServerRoute;
    label: string;
    description: string;
  }[] = [
    {
      value: "server",
      label: uiT("Connect to your server (on-premise)"),
      description: uiT(
        "Enter the address of the Buzz relay hosted by your organization.",
      ),
    },
    {
      value: "invite",
      label: uiT("Join with an invite link"),
      description: uiT("Your invite link includes the server address."),
    },
    {
      value: "recover",
      label: uiT("Recover an account or key"),
      description: uiT(
        "Use a key on this Mac, a private key, or an existing account.",
      ),
    },
  ];
  return (
    <div className={styles.serverChoice}>
      <div className={styles.serverMast}>
        <img
          src="/app-icon.png"
          alt=""
          width={44}
          height={44}
          draggable={false}
        />
        <div>
          <h1
            id="welcome-title"
            tabIndex={-1}
            className={`${styles.serverTitle} text-label`}
          >
            GUJO Chat
          </h1>
          <p className="text-body-sm">
            {uiT("Your people, your agents, one place.")}
          </p>
          <p className="text-caption">
            {uiMessage("Forked from Block’s {0}", {
              p0: (
                <a href={UPSTREAM_URL} target="_blank" rel="noreferrer">
                  Buzz
                </a>
              ),
            })}
          </p>
        </div>
      </div>
      <Field label={uiT("How to connect")} labelVisibility="hidden">
        <RadioGroup
          name="first-run-route"
          aria-label={uiT("How to connect")}
          value={route}
          disabled={disabled}
          onValueChange={(next) => {
            reset();
            onRouteChange(next as ServerRoute);
          }}
        >
          <div className={styles.serverRoutes}>
            {choices.map((choice) => {
              const open = choice.value === route;
              const Caret = open ? CaretUpIcon : CaretDownIcon;
              return (
                <div key={choice.value} className={styles.serverRoute}>
                  <Radio
                    value={choice.value}
                    data-return-focus={
                      choice.value === "recover" ? "returning" : undefined
                    }
                    label={choice.label}
                    description={choice.description}
                  />
                  {choice.value !== "recover" && (
                    <Caret
                      className={styles.serverCaret}
                      size={16}
                      aria-hidden="true"
                    />
                  )}
                  {open && choice.value !== "recover" && entry}
                </div>
              );
            })}
          </div>
        </RadioGroup>
      </Field>
      <div data-onboarding-actions="">
        {onBuilderlab && (
          <OnboardingAside disabled={disabled} onClick={onBuilderlab}>
            {uiT("Start with Block’s Builderlab")}
            <span aria-hidden="true"> ↗</span>
          </OnboardingAside>
        )}
        {check?.status === "checking" ? (
          <Button onClick={reset}>{uiT("Cancel")}</Button>
        ) : (
          <Button
            variant="prominent"
            disabled={disabled || (route !== "recover" && !value.trim())}
            onClick={submit}
          >
            {check?.status === "found"
              ? uiT("Continue")
              : check?.status === "failed" &&
                  LOOKUP_FAILURES[check.failure].retry
                ? uiT("Try again")
                : route === "server"
                  ? uiT("Check connection")
                  : route === "invite"
                    ? uiT("Check invite")
                    : uiT("Choose recovery method")}
          </Button>
        )}
      </div>
    </div>
  );
}
