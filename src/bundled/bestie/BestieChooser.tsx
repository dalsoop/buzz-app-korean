// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiShown } from "../../shared/i18n/uiShown";
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { useState } from "react";
import type { Agent, Agents } from "../../features/agents/service";
import { useAgentChoices } from "../../features/agents/use-choices";
import { useAgents } from "../../features/agents/react";
import { useNamesRevision } from "../../features/identity-names/react";
import { matchPerson, peopleSearch } from "../../features/search/person-match";
import { avatarMedia } from "../../shared/avatar-source";
import { publicKeyLabels } from "../../shared/identity/public-key";
import type { RelaySession } from "../../features/relay/session";
import {
  chooseDefaultAgent,
  useSavedAgent,
} from "../../features/solo/default-agent";
import { BestieIcon } from "../../shared/design-system/icons";
import { Button } from "../../shared/design-system/ui/Button";
import { EmptyState } from "../../shared/design-system/ui/EmptyState";
import { Avatar } from "../../shared/design-system/ui/Avatar";
import { ChoiceRow } from "../../shared/design-system/ui/ChoiceRow";
import { Combobox } from "../../shared/design-system/ui/Combobox";
import { AgentCreateDialog } from "../agents/AgentCreateDialog";
import { RemoteBestieConfirm, remoteAgent } from "../agents/BestieChoice";
import { rememberFirstAgent } from "./FirstAgentWelcome";
import { EmptyBestieAvatar } from "./EmptyBestieAvatar";
import { FirstAgentStart } from "./FirstAgentStart";

const message = (reason: unknown) =>
  reason instanceof Error ? reason.message : String(reason);
const chooseInstruction = "Choose an eligible agent or create a new one:";

/** The one Bestie selection owner, shared by first setup and stale-choice recovery. */
export function BestieChooser({
  session,
  scope,
  community,
  agents,
  title,
  description,
  first = false,
  onStarted,
}: {
  session: RelaySession;
  scope: string;
  community?: string | undefined;
  agents: Agents;
  title?: string;
  description?: string;
  /** Asked for this computer's first agent, whichever ones the account has
   * elsewhere. */
  first?: boolean;
  /** The first agent is ready for its first message. */
  onStarted?: (agent: string) => void;
}) {
  useUiLanguage();

  const choices = useAgentChoices(session, true, true);
  useNamesRevision(session.names, true);
  const { types } = useAgents(agents);
  const saved = useSavedAgent(session, scope);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [firstCreation, setFirstCreation] = useState(false);
  const [selected, setSelected] = useState("");
  const [created, setCreated] = useState("");
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [remote, setRemote] = useState<{
    pubkey: string;
    keepsCreated: boolean;
  }>();
  const dismissRemote = () => {
    setRemote(undefined);
    setSelected("");
    setCreated("");
    setError("");
  };
  const choose = async (
    pubkey: string,
    keepsCreated = false,
    confirmedRemote = false,
  ) => {
    if (saving) return;
    if (!keepsCreated) setCreated("");
    if (
      !session.agentChoices
        .snapshot()
        .selectable.some((agent) => agent.pubkey === pubkey)
    ) {
      setSelected("");
      setError("That agent is no longer available. Choose another.");
      return;
    }
    if (!confirmedRemote && remoteAgent(agents.find(pubkey)?.place)) {
      setError("");
      setRemote({ pubkey, keepsCreated });
      return;
    }
    setSelected(pubkey);
    setSaving(true);
    setError("");
    try {
      await chooseDefaultAgent(session, scope, pubkey);
      setCreated("");
      setRemote(undefined);
      return true;
    } catch (reason) {
      setSelected("");
      setError(message(reason));
    } finally {
      setSaving(false);
    }
  };
  const retry = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setError("");
    try {
      await session.agentChoices.refresh(true, { fresh: true });
      if (created) await choose(created, true);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setRefreshing(false);
    }
  };
  const available = choices.selectable;
  const keys = available.map((agent) => agent.pubkey);
  const names = session.names?.scope(keys);
  const keyLabels = publicKeyLabels(keys);
  const items = available.map((agent) => ({
    ...agent,
    label: names?.(agent.pubkey)?.name ?? agent.managedName ?? agent.name,
    keyLabel: keyLabels.get(agent.pubkey),
  }));
  const pending =
    choices.pending ||
    choices.archives.status === "idle" ||
    choices.archives.status === "loading";
  const shownError = error || choices.error || choices.archives.error;
  const firstAgent =
    choices.complete &&
    ["ready", "unavailable"].includes(choices.archives.status) &&
    !available.length &&
    !pending &&
    !shownError &&
    !created &&
    !refreshing;
  // Only this computer's own harnesses can start an agent in one press.
  const quick =
    (firstAgent || first) &&
    !title &&
    types.some((type) => !type.remote && type.provider?.connect);
  const openForm = () => {
    setFirstCreation(firstAgent && !choices.identities.length && !title);
    setCreating(true);
  };
  /** Opens the chat with this computer's first agent. It becomes the Bestie
   * only of an account with no other agent to be it. */
  const begin = async (agent: Agent) => {
    setCreating(false);
    setCreated(agent.pubkey);
    const other = (row: { pubkey: string }) => row.pubkey !== agent.pubkey;
    try {
      await session.agentChoices.refresh(true, { fresh: true });
      const now = session.agentChoices.snapshot();
      if (
        !saved &&
        now.complete &&
        !now.selectable.some(other) &&
        // Ones on another device are no choice here, but may be Bestie there.
        !agents.snapshot().agents.some(other) &&
        !remoteAgent(agents.find(agent.pubkey)?.place)
      ) {
        if (!now.identities.some(other))
          rememberFirstAgent(scope, agent.pubkey);
        await chooseDefaultAgent(session, scope, agent.pubkey);
      }
    } catch (reason) {
      // The chat needs no Bestie, and the Bestie page still offers the choice.
      console.warn("The first agent wasn't made Bestie", reason);
    }
    onStarted?.(agent.pubkey);
  };
  /** Makes the agent just created the Bestie. */
  const adopt = (agent: Agent, welcome: boolean, started?: () => void) => {
    if (welcome) rememberFirstAgent(scope, agent.pubkey);
    setCreating(false);
    setCreated(agent.pubkey);
    setRefreshing(true);
    setError("");
    void session.agentChoices
      .refresh(true, { fresh: true })
      .then(() => choose(agent.pubkey, true))
      .then((chosen) => {
        if (chosen) started?.();
      })
      .catch((reason) => setError(message(reason)))
      .finally(() => setRefreshing(false));
  };
  const form = creating && (
    <AgentCreateDialog
      agents={agents}
      types={types}
      community={community}
      onClose={() => setCreating(false)}
      onCreated={(agent) =>
        first ? void begin(agent) : adopt(agent, firstCreation)
      }
    />
  );
  if (first && created)
    return (
      <EmptyState
        icon={<EmptyBestieAvatar />}
        title={uiT("Getting your first agent ready…")}
      />
    );
  if (quick)
    return (
      <>
        <FirstAgentStart
          session={session}
          agents={agents}
          types={types}
          community={community}
          onCreated={(agent) =>
            first
              ? void begin(agent)
              : adopt(agent, !choices.identities.length, () =>
                  onStarted?.(agent.pubkey),
                )
          }
          onCustomize={openForm}
        />
        {form}
      </>
    );
  return (
    <>
      <EmptyState
        icon={firstAgent ? <EmptyBestieAvatar /> : <BestieIcon />}
        title={
          title ??
          (firstAgent ? uiT("Create your first agent") : uiT("Choose your bestie agent"))
        }
        description={
          description ??
          (firstAgent
            ? uiT("GUJO Chat is better with your agents. Create one to get started.")
            : uiT("Choose the agent you want close at hand. Your Bestie gets a pinned DM and is selected for new Solo chats."))
        }
        action={
          <div className="flex w-full max-w-sm flex-col items-center gap-3">
            {!firstAgent && !available.length && !pending && (
              <p className="m-0 text-body-sm text-secondary">
                {uiT(chooseInstruction)}
              </p>
            )}
            {(available.length > 0 || pending) && (
              <Combobox.Root
                items={items}
                value={items.find((agent) => agent.pubkey === selected) ?? null}
                itemToStringLabel={(agent) => agent.label}
                itemToStringValue={(agent) => agent.pubkey}
                isItemEqualToValue={(a, b) => a.pubkey === b.pubkey}
                filter={(agent, query) =>
                  !!matchPerson(agent.label, query, peopleSearch) ||
                  !!matchPerson(
                    agent.managedName ?? agent.name,
                    query,
                    peopleSearch,
                  )
                }
                inputValue={search}
                onInputValueChange={setSearch}
                onOpenChange={(open) => {
                  if (open) setSearch("");
                }}
                autoHighlight
                disabled={saving || refreshing || !available.length}
                onValueChange={(agent) => {
                  if (agent) void choose(agent.pubkey);
                }}
              >
                <Combobox.Trigger
                  label={uiT(chooseInstruction)}
                  disabled={saving || refreshing || !available.length}
                >
                  {items.find((agent) => agent.pubkey === selected)?.label ??
                    (pending && !available.length
                      ? uiT("Loading agents…")
                      : uiT("Choose your bestie"))}
                </Combobox.Trigger>
                <Combobox.Popup
                  search
                  size="compact"
                  side="bottom"
                  collisionAvoidance={{ side: "none", align: "shift" }}
                  empty={uiT("No matching agents.")}
                >
                  <Combobox.List>
                    {(agent: (typeof items)[number]) => (
                      <Combobox.Item
                        key={agent.pubkey}
                        value={agent}
                        aria-label={`${agent.label} ${agent.keyLabel ?? ""}`.trim()}
                      >
                        <ChoiceRow
                          label={agent.label}
                          description={agent.keyLabel}
                          leading={
                            <Avatar
                              alt=""
                              fallback={agent.label}
                              src={avatarMedia(agent.avatar, session.media)}
                              size="large"
                              shape="squircle"
                            />
                          }
                        />
                      </Combobox.Item>
                    )}
                  </Combobox.List>
                </Combobox.Popup>
              </Combobox.Root>
            )}
            {!firstAgent && !available.length && !pending && !shownError && (
              <p className="m-0 text-body-sm text-muted" role="status">{uiT("You don’t have an eligible agent in this community yet.")}</p>
            )}
            {saving && (
              <p className="m-0 text-body-sm text-muted" role="status">{uiT("Saving your Bestie…")}</p>
            )}
            {shownError && !remote && (
              <p className="m-0 text-body-sm text-danger" role="alert">
                {uiShown(shownError)}
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant={available.length ? "outline" : "prominent"}
                size={available.length ? "sm" : "md"}
                disabled={saving || refreshing}
                onClick={openForm}
              >
                {firstAgent ? uiT("Create an agent") : uiT("Create agent")}
              </Button>
              {(choices.error || choices.archives.error || created) && (
                <Button
                  variant="outline"
                  size="sm"
                  loading={refreshing}
                  disabled={saving || refreshing}
                  onClick={() => void retry()}
                >{uiT("Try again")}</Button>
              )}
            </div>
          </div>
        }
      />
      {remote && (
        <RemoteBestieConfirm
          name={
            items.find((agent) => agent.pubkey === remote.pubkey)?.label ??
            uiT("this agent")
          }
          pending={saving}
          error={error}
          onClose={dismissRemote}
          onConfirm={() =>
            void choose(remote.pubkey, remote.keepsCreated, true)
          }
        />
      )}
      {form}
    </>
  );
}
