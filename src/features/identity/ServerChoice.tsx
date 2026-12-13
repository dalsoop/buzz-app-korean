// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// GUJO Chat first-run landing: choose the server first, as an on-premise
// install does, with Block's hosted Builderlab as an optional way in.
import { useState } from "react";
import { setAppLanguage } from "../../i18n";
import { uiMessage, uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { Button } from "../../shared/design-system/ui/Button";
import { Field } from "../../shared/design-system/ui/Field";
import { Input } from "../../shared/design-system/ui/Input";
import { Radio, RadioGroup } from "../../shared/design-system/ui/RadioGroup";
import { configuredRelayPolicy } from "../communities/destination";
import { enteredCommunity } from "./CommunityUrlField";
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

/**
 * The first-run landing for a device with nothing saved. On-premise is the
 * default: its address field is open from the start, the way in for a
 * self-hosted relay. An invite link names its own server, and recovery finds
 * an identity used before. Block's Builderlab sign-up stays as a small link.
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
  /** Receives the canonical secure origin, and an invite link's code ("" for an address). */
  onConnect: (origin: string, code: string) => void;
  onRecover: () => void;
  onBuilderlab?: (() => void) | undefined;
}) {
  const language = useUiLanguage();
  const [invalid, setInvalid] = useState(false);
  const submit = () => {
    if (route === "recover") return onRecover();
    const entered = enteredCommunity(route === "server" ? address : invite);
    if (!entered || (route === "invite" && !entered.code))
      return setInvalid(true);
    onConnect(entered.origin, entered.code);
  };
  const field =
    route === "recover" ? null : (
      <Field
        label={route === "server" ? uiT("Server address") : uiT("Invite link")}
        description={
          route === "server"
            ? prefilled && address
              ? uiT("Provided by your organization.")
              : uiT("Use an HTTPS or WSS address, or a hostname.")
            : uiT("Paste the full link, not just the code.")
        }
        error={
          invalid
            ? route === "server"
              ? uiT("Enter a server address.")
              : uiT("Enter the full invite link.")
            : undefined
        }
        disabled={disabled}
      >
        <Input
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder={
            route === "server"
              ? "https://chat.example.com"
              : "https://chat.example.com/invite/…"
          }
          value={route === "server" ? address : invite}
          disabled={disabled}
          onChange={(event) => {
            (route === "server" ? onAddressChange : onInviteChange)(
              event.target.value,
            );
            setInvalid(false);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            submit();
          }}
        />
      </Field>
    );
  return (
    <div className={styles.serverChoice}>
      <div className={styles.serverTop}>
        <span className={styles.serverSteps} aria-hidden="true">
          <i data-on="" />
          <i />
          <i />
          <span>{uiT("Server")}</span>
        </span>
        <span className={styles.serverLanguage}>
          {(["ko", "en"] as const).map((code) => (
            <Button
              key={code}
              variant={language === code ? "subtle" : "ghost"}
              size="sm"
              aria-pressed={language === code}
              onClick={() => setAppLanguage(code)}
            >
              {code === "ko" ? "한국어" : "EN"}
            </Button>
          ))}
        </span>
      </div>
      <div className={styles.serverMast}>
        <img
          src="/app-icon.png"
          alt=""
          width={44}
          height={44}
          draggable={false}
        />
        <div>
          <h1 id="welcome-title" tabIndex={-1} className={styles.serverTitle}>
            GUJO Chat
          </h1>
          <p className={styles.serverTagline}>
            {uiT("Your people, your agents, one place.")}
          </p>
          <p className={styles.serverCredit}>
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
          onValueChange={(value) => {
            onRouteChange(value as ServerRoute);
            setInvalid(false);
          }}
        >
          <Radio
            value="server"
            label={uiT("Connect to your server (on-premise)")}
            description={uiT(
              "Enter the address of the Buzz relay hosted by your organization.",
            )}
          />
          <Radio
            value="invite"
            label={uiT("Join with an invite link")}
            description={uiT("Your invite link includes the server address.")}
          />
          <Radio
            value="recover"
            data-return-focus="returning"
            label={uiT("Recover an account or key")}
            description={uiT(
              "Use a key on this Mac, a private key, or an existing account.",
            )}
          />
        </RadioGroup>
      </Field>
      {field && <div className={styles.serverEntry}>{field}</div>}
      <div className={styles.serverFooter}>
        {onBuilderlab ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={onBuilderlab}
          >
            {uiT("Start with Block’s Builderlab")}
            <span aria-hidden="true"> ↗</span>
          </Button>
        ) : (
          <span />
        )}
        <Button variant="prominent" disabled={disabled} onClick={submit}>
          {route === "server"
            ? uiT("Check connection")
            : route === "invite"
              ? uiT("Check invite")
              : uiT("Choose recovery method")}
        </Button>
      </div>
    </div>
  );
}
