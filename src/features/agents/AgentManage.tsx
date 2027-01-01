// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiShown } from "../../shared/i18n/uiShown";
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
// Owner actions on an agent that every surface showing it offers: the
// Agents Build view and the profile panel.
import { useRef, useState, type ReactNode } from "react";
import { TrashIcon } from "../../shared/design-system/icons";
import { Button } from "../../shared/design-system/ui/Button";
import { Dialog } from "../../shared/design-system/ui/Dialog";
import { PreferenceRow } from "../../shared/design-system/ui/PreferenceRow";
import { useToastNotification } from "../../shared/design-system/ui/Toast";
import type { Agent, Agents } from "./service";

const message = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

const hostOf = (origin: string) => origin.replace(/^https:\/\//, "");

/** Whether the agent shown here is also in another of the owner's
 * communities that it isn't leaving, so it can be removed from this one
 * alone, or again after a Remove that didn't finish. */
export const inSeveral = (agents: Agents, agent: Agent) =>
  agent.place === "here" &&
  agents
    .memberships(agent.pubkey)
    .some((membership) => membership.key !== agent.key && !membership.deleting);

/** One field list for every surface explaining shared settings. */
export const sharedAgentSettings =
  "Name, type and settings, including instructions, model and workspace, are shared across communities.";

/** What adding the same agent to another community shares and what it keeps
 * there, as every place that adds one says it. */
export const sameAgent = (many = false) =>
  many
    ? `${sharedAgentSettings} A change to them applies in every community. Their pictures and what they pay attention to are their own in each. Memory is kept per community, so anything they saved here before comes back, and so do their conversations here.`
    : `${sharedAgentSettings} A change to them applies in every community. Its picture and what it pays attention to are its own in each. Memory is kept per community, so anything it saved here before comes back, and so do its conversations here.`;

/** What becomes of a channel only the agent owns: see `removeAgentFromChannels`. */
const takesOver =
  "You'll become the owner of channels only it owns where you're a member or admin.";

/** Delete, after a confirmation that says what it does. One that cannot
 * finish keeps the dialog open with what is left; the agent stays listed.
 * A community Delete cannot reach can then be given up on. */
export function AgentDelete({
  agents,
  agent,
  onRemoved,
  trigger,
}: {
  agents: Agents;
  agent: Agent;
  onRemoved(): void;
  trigger?: (open: () => void) => ReactNode;
}) {
  useUiLanguage();
  const notify = useToastNotification();
  const cancel = useRef<HTMLButtonElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  // Removing it from Buzz without its provider.
  const [dropping, setDropping] = useState(false);
  const busy = removing || dropping;
  const [error, setError] = useState("");
  const alert = error || agent.strandedError;
  // Forgot where it couldn't reach, so Delete is what is left to press.
  const [forgot, setForgot] = useState(false);
  const memberships =
    agent.place === "here" ? agents.memberships(agent.pubkey) : [];
  const several = memberships.length > 1;
  // Only a Delete that started can be given up on where it can't reach.
  const unreachable = memberships.filter(
    (membership) => membership.deleting && !membership.connected,
  );
  const remove = async () => {
    setRemoving(true);
    setError("");
    setForgot(false);
    try {
      const removal = await agents.remove(agent.key);
      setConfirming(false);
      onRemoved();
      // Gone from every channel it could check. The few the owner can no
      // longer open are not a failure, but not a full success either.
      const unchecked = removal?.unchecked.length ?? 0;
      if (unchecked)
        notify(
          `${agent.name} was removed from all channels except ${unchecked} you can no longer open.`,
          "info",
        );
    } catch (reason) {
      setError(message(reason));
      setRemoving(false);
    }
  };
  const removeFromBuzz = async () => {
    setDropping(true);
    setError("");
    try {
      await agents.removeFromBuzz(agent.key);
      setConfirming(false);
      onRemoved();
    } catch (reason) {
      setError(message(reason));
      setDropping(false);
    }
  };
  const forget = async (key: string) => {
    setRemoving(true);
    setError("");
    try {
      await agents.forget(key);
      if (agents.memberships(agent.pubkey).length) {
        setForgot(true);
        setRemoving(false);
      } else {
        setConfirming(false);
        onRemoved();
      }
    } catch (reason) {
      setError(message(reason));
      setRemoving(false);
    }
  };
  return (
    <>
      {trigger ? (
        trigger(() => setConfirming(true))
      ) : (
        <Button
          size="compact"
          variant="ghost"
          onClick={() => setConfirming(true)}
        >
          <TrashIcon size={14} aria-hidden="true" />{uiT(" Delete agent")}</Button>
      )}
      <Dialog
        size="compact"
        open={confirming}
        initialFocus={cancel}
        onOpenChange={(open) => {
          setConfirming(open);
          if (!open) setError("");
        }}
        title={uiT("Delete {0}?", { p0: agent.name })}
        description={
          agent.place === "hosted"
            ? uiT(
                "Permanently deletes {0} and removes it from all channels. This can't be undone.",
                { p0: agent.name },
              )
            : several
              ? uiT(
                  "Stops {0}, removes it from every community below and all their channels, and deletes it from this device. {1} This can't be undone.",
                  { p0: agent.name, p1: uiT(takesOver) },
                )
              : uiT(
                  "Stops {0}, removes it from all channels, and deletes it from this device. {1} This can't be undone.",
                  { p0: agent.name, p1: uiT(takesOver) },
                )
        }
        preventClose={busy}
        actions={
          <>
            <Button
              ref={cancel}
              onClick={() => {
                setConfirming(false);
                setError("");
              }}
              disabled={busy}
            >{uiT("Cancel")}</Button>
            <Button
              variant="destructive"
              loading={removing}
              disabled={dropping}
              onClick={() => void remove()}
            >{uiT("Delete")}</Button>
          </>
        }
      >
        {several || alert || unreachable.length || forgot ? (
          <div className="flex flex-col gap-3">
            {several && (
              <ul
                aria-label={uiT("Its communities")}
                className="m-0 flex list-none flex-col gap-1 p-0"
              >
                {memberships.map((membership) => (
                  <li
                    key={membership.key}
                    className="flex items-center justify-between gap-2 text-body-sm"
                  >
                    <span className="truncate">
                      {hostOf(membership.origin)}
                      {!membership.connected && (
                        <span className="text-secondary">{uiT(" · Not connected")}</span>
                      )}
                    </span>
                    {unreachable.includes(membership) && (
                      <Button
                        size="compact"
                        variant="outline"
                        aria-label={uiT("Forget it in {0}", { p0: hostOf(membership.origin) })}
                        disabled={busy}
                        onClick={() => void forget(membership.key)}
                      >
                        {uiT("Forget")}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {alert ? (
              <p role="alert" className="m-0 text-body-sm text-danger">
                {alert}
              </p>
            ) : null}
            {agent.strandedError && (
              <>
                <p className="m-0 text-body-sm text-secondary">{uiT("Remove from GUJO Chat anyway removes it from this community and this app without deleting it remotely.")}</p>
                <div>
                  <Button
                    size="compact"
                    variant="destructive"
                    loading={dropping}
                    disabled={removing}
                    onClick={() => void removeFromBuzz()}
                  >{uiT("Remove from GUJO Chat anyway")}</Button>
                </div>
              </>
            )}
            {unreachable.length > 0 && (
              <p className="m-0 text-body-sm text-secondary">{uiT("Forget removes it from this device without updating that community, so it may still appear in channels there.")}</p>
            )}
            {forgot &&
              !unreachable.length &&
              // A Delete marks every membership; a Remove only its own.
              memberships.every((membership) => membership.deleting) && (
                <p className="m-0 text-body-sm text-secondary">{uiT("Try deleting again to finish.")}</p>
              )}
            {!several && unreachable[0] && (
              <div>
                <Button
                  size="compact"
                  // Its last key goes with it.
                  variant="destructive"
                  disabled={busy}
                  onClick={() => void forget(unreachable[0]?.key ?? "")}
                >{uiT("Forget it")}</Button>
              </div>
            )}
          </div>
        ) : null}
      </Dialog>
    </>
  );
}

/** Takes the agent out of the community shown, after a confirmation, and
 * keeps it in its others. Offer it only while it is in another: see
 * `inSeveral`. */
export function AgentRemoveHere({
  agents,
  agent,
  onRemoved,
  trigger,
}: {
  agents: Agents;
  agent: Agent;
  onRemoved(): void;
  trigger: (open: () => void) => ReactNode;
}) {
  useUiLanguage();

  const cancel = useRef<HTMLButtonElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const place = agent.relay.replace(/^wss:\/\//, "");
  const leave = async () => {
    setRemoving(true);
    setError("");
    try {
      await agents.leave(agent.key);
      setConfirming(false);
      onRemoved();
    } catch (reason) {
      setError(message(reason));
      setRemoving(false);
    }
  };
  return (
    <>
      {trigger(() => setConfirming(true))}
      <Dialog
        size="compact"
        open={confirming}
        initialFocus={cancel}
        onOpenChange={setConfirming}
        title={uiT("Remove {0} from {1}?", { p0: agent.name, p1: place })}
        description={uiT(
          "It stops here, leaves this community's channels and is archived here. {0} It stays in your other communities with the same name, type and settings. Add it here again and its memory and conversations here come back, but what it paid attention to here doesn't.",
          { p0: uiT(takesOver) },
        )}
        preventClose={removing}
        actions={
          <>
            <Button
              ref={cancel}
              onClick={() => setConfirming(false)}
              disabled={removing}
            >{uiT("Cancel")}</Button>
            <Button
              variant="destructive"
              loading={removing}
              onClick={() => void leave()}
            >{uiT("Remove")}</Button>
          </>
        }
      >
        {error ? (
          <p role="alert" className="m-0 text-body-sm text-danger">
            {uiShown(error)}
          </p>
        ) : null}
      </Dialog>
    </>
  );
}

/** Checks again, for an imported agent, that it is not archived in its
 * community, which import could not confirm. */
export function AgentArchiveRetry({
  agents,
  agent,
}: {
  agents: Pick<Agents, "unarchive">;
  agent: Agent;
}) {
  useUiLanguage();

  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState("");
  if (!agent.archiveUnchecked && !result) return null;
  const retry = async () => {
    setChecking(true);
    setResult("");
    try {
      setResult((await agents.unarchive(agent.key)) ?? "");
    } catch (reason) {
      setResult(`Couldn't check whether it's archived: ${message(reason)}`);
    } finally {
      setChecking(false);
    }
  };
  return (
    <PreferenceRow
      title={uiT("Archive state")}
      subtitle={
        uiShown(result ||
        uiT("Not checked since import, so it may be hidden from member lists and mentions."))
      }
      trailing={
        agent.archiveUnchecked ? (
          <Button
            size="compact"
            loading={checking}
            onClick={() => void retry()}
          >{uiT("Retry")}</Button>
        ) : undefined
      }
    />
  );
}
