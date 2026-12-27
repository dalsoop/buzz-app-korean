// New in GUJO Chat; see NOTICE-KOREAN.
// The first agent in one press: this page finds the AI connection this
// computer already has and offers one ready agent on it. Without a connection
// it offers only the ways to connect. The full form stays one press away.
import {
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { randomAgentAvatar } from "../../features/agents/avatar-packs";
import { CHECK_MS } from "../../features/agents/recommended";
import type {
  Agent,
  Agents,
  RegisteredAgentType,
} from "../../features/agents/service";
import type { RelaySession } from "../../features/relay/session";
import {
  CaretRightIcon,
  LockIcon,
  MonitorIcon,
  PlugIcon,
} from "../../shared/design-system/icons";
import { Avatar } from "../../shared/design-system/ui/Avatar";
import { Button } from "../../shared/design-system/ui/Button";
import { EmptyState } from "../../shared/design-system/ui/EmptyState";
import { Field } from "../../shared/design-system/ui/Field";
import { Input } from "../../shared/design-system/ui/Input";
import { PreferenceRow } from "../../shared/design-system/ui/PreferenceRow";
import { SettingsGroup } from "../../shared/design-system/ui/SettingsGroup";
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { EmptyBestieAvatar } from "./EmptyBestieAvatar";
import portrait from "./EmptyBestieAvatar.module.css";

const message = (reason: unknown) =>
  reason instanceof Error ? reason.message : String(reason);

/** Claude leads when several are ready, as in the harness list. */
const rank = ({ id }: RegisteredAgentType) => (id === "claude-code" ? 0 : 1);
const offered = (type: RegisteredAgentType) => !!type.provider?.connect;

type Connection =
  | Readonly<{ status: "checking" | "none" }>
  | Readonly<{ status: "ready"; type: RegisteredAgentType }>;

/** The harness the first agent runs on, once every one ahead of it answered
 * or `CHECK_MS` passed. */
function useConnection(types: readonly RegisteredAgentType[]): Connection {
  const local = useMemo(
    () =>
      [...types]
        .filter((type) => !type.remote && offered(type))
        .sort((a, b) => rank(a) - rank(b)),
    [types],
  );
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    for (const type of local) void type.provider?.check();
    const timer = setTimeout(() => setWaited(true), CHECK_MS);
    return () => clearTimeout(timer);
  }, [local]);
  const [subscribe, read] = useMemo(
    () => [
      (listener: () => void) => {
        const stops = local.map((type) => type.provider?.subscribe(listener));
        return () => {
          for (const stop of stops) stop?.();
        };
      },
      () => local.map((type) => type.provider?.snapshot().readiness).join(" "),
    ],
    [local],
  );
  const readiness = useSyncExternalStore(subscribe, read, read).split(" ");
  const open = readiness.findIndex(
    (state) => state === "ready" || (state === "checking" && !waited),
  );
  const answered = readiness[open] !== "checking";
  // Once answered, a later check, such as a press on Connect, changes nothing
  // until it finds a connection.
  useEffect(() => {
    if (answered) setWaited(true);
  }, [answered]);
  if (!answered) return { status: "checking" };
  const type = local[open];
  return type ? { status: "ready", type } : { status: "none" };
}

/** `{name}의 에이전트`, so agents of several people stay apart in one
 * community. */
function useSuggestedName(session: RelaySession) {
  const viewer = session.viewer;
  const name = useSyncExternalStore(session.profiles.subscribe, () => {
    const profile = viewer
      ? session.profiles.snapshot().get(viewer)
      : undefined;
    return profile && !profile.nameIsFallback ? profile.name.trim() : "";
  });
  return name ? uiT("{0}’s agent", { p0: name }) : uiT("My agent");
}

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <span className="flex h-5 items-center text-subtle">{icon}</span>
      <span>{children}</span>
    </li>
  );
}

export function FirstAgentStart({
  session,
  agents,
  types,
  community,
  onCreated,
  onCustomize,
}: {
  session: RelaySession;
  agents: Agents;
  types: readonly RegisteredAgentType[];
  community?: string | undefined;
  onCreated(agent: Agent): void;
  /** Opens the full form. */
  onCustomize(): void;
}) {
  useUiLanguage();
  const connection = useConnection(types);
  const customize = (
    <Button variant="ghost" size="sm" onClick={onCustomize}>
      {uiT("Set it up myself")}
    </Button>
  );
  if (connection.status === "ready")
    return (
      <ReadyAgent
        key={connection.type.key}
        type={connection.type}
        session={session}
        agents={agents}
        community={community}
        onCreated={onCreated}
        customize={customize}
      />
    );
  if (connection.status === "none")
    return <Connect types={types} customize={customize} />;
  return (
    <EmptyState
      icon={<EmptyBestieAvatar />}
      title={uiT("Getting your first agent ready…")}
      description={uiT("Looking for the AI connection on this computer.")}
      action={customize}
    />
  );
}

function ReadyAgent({
  type,
  session,
  agents,
  community,
  onCreated,
  customize,
}: {
  type: RegisteredAgentType;
  session: RelaySession;
  agents: Agents;
  community: string | undefined;
  onCreated(agent: Agent): void;
  customize: ReactNode;
}) {
  const suggested = useSuggestedName(session);
  const [name, setName] = useState<string>();
  const [avatar] = useState(randomAgentAvatar);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const start = async () => {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const held = await type.admitsCreation?.check();
      if (held !== undefined) throw new Error(held);
      onCreated(
        await agents.create({
          type: type.key,
          name: name?.trim() || suggested,
          picture: avatar.url,
          config: type.defaults().config,
          ...(community ? { community } : {}),
        }),
      );
    } catch (reason) {
      setError(message(reason));
      setPending(false);
    }
  };
  return (
    <EmptyState
      icon={
        <span className={portrait.portrait}>
          <Avatar
            src={avatar.preview}
            alt=""
            fallback={suggested}
            shape="squircle"
            size="fill"
          />
        </span>
      }
      title={uiT("Your first agent is ready")}
      action={
        <form
          className="flex w-full max-w-sm flex-col gap-4 text-left"
          onSubmit={(event) => {
            event.preventDefault();
            void start();
          }}
        >
          <Field label={uiT("Name")}>
            <Input
              value={name ?? suggested}
              disabled={pending}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-body-sm text-secondary">
            <Fact icon={<PlugIcon size={16} aria-hidden="true" />}>
              {type.provider?.connect?.inUse ??
                uiT("Works on the {0} already connected on this computer.", {
                  p0: type.provider?.connect?.account ?? type.title,
                })}
            </Fact>
            <Fact icon={<MonitorIcon size={16} aria-hidden="true" />}>
              {uiT(
                "Can read and change files and run commands on this computer.",
              )}
            </Fact>
            <Fact icon={<LockIcon size={16} aria-hidden="true" />}>
              {uiT("Only you can give it work.")}
            </Fact>
          </ul>
          {error && (
            <p className="m-0 text-body-sm text-danger" role="alert">
              {error}
            </p>
          )}
          <div className="flex flex-col items-center gap-2">
            <Button
              type="submit"
              variant="prominent"
              loading={pending}
              focusableWhenDisabled
            >
              {uiT("Get started")}
            </Button>
            {customize}
          </div>
        </form>
      }
    />
  );
}

function Connect({
  types,
  customize,
}: {
  types: readonly RegisteredAgentType[];
  customize: ReactNode;
}) {
  const [busy, setBusy] = useState<{
    type: RegisteredAgentType;
    step?: "install" | "sign-in";
  }>();
  const [error, setError] = useState("");
  const [stopped, setStopped] = useState(false);
  // Leaving the page ends neither: the browser may still be signing in.
  const work = useRef<AbortController>(undefined);
  const connect = async (type: RegisteredAgentType) => {
    const { provider } = type;
    if (busy || !provider?.connect) return;
    const running = new AbortController();
    work.current = running;
    setError("");
    setStopped(false);
    setBusy({ type });
    try {
      await provider.connect.run(
        (step) => setBusy({ type, step }),
        running.signal,
      );
    } catch (reason) {
      if (!running.signal.aborted) setError(message(reason));
    } finally {
      setBusy(undefined);
    }
  };
  return (
    <EmptyState
      icon={<EmptyBestieAvatar />}
      title={uiT("Which AI should your agent use?")}
      description={uiT(
        "It works on a subscription you already have. Connect one to get started.",
      )}
      action={
        <div className="flex w-full max-w-sm flex-col items-center gap-3 text-left">
          <div className="w-full">
            <SettingsGroup>
              {types.filter(offered).map((type) => {
                const Icon = type.icon;
                return (
                  <PreferenceRow
                    key={type.key}
                    icon={Icon && <Icon size={20} aria-hidden="true" />}
                    title={type.provider?.connect?.account}
                    subtitle={type.provider?.connect?.hint}
                    loading={busy?.type === type}
                    disabled={!!busy}
                    trailing={<CaretRightIcon size={16} aria-hidden="true" />}
                    onClick={() => void connect(type)}
                  />
                );
              })}
            </SettingsGroup>
          </div>
          <p className="m-0 text-body-sm text-subtle" role="status">
            {stopped
              ? uiT("Cancelled. Choose one to start over.")
              : busy?.step === "sign-in"
                ? uiT("Finish signing in in your browser.")
                : busy?.step === "install"
                  ? uiT("Downloading what the agent needs…")
                  : uiT("The first time, 180 to 340 MB is downloaded.")}
          </p>
          {types.filter(offered).map(({ key, provider }) => {
            const Terms = provider?.connect?.Terms;
            return (
              Terms && (
                <p key={key} className="m-0 text-body-sm text-subtle">
                  <Terms />
                </p>
              )
            );
          })}
          {error && (
            <p
              className="m-0 text-center text-body-sm text-danger"
              role="alert"
            >
              {error}
            </p>
          )}
          {/* A download can't be stopped once started. */}
          {busy?.step === "sign-in" && !stopped ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setStopped(true);
                work.current?.abort();
              }}
            >
              {uiT("Cancel")}
            </Button>
          ) : (
            !busy && customize
          )}
        </div>
      }
    />
  );
}
