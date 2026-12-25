// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiShown } from "../../shared/i18n/uiShown";
import { uiT } from "../../shared/i18n/uiTranslation";
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { useUiLanguage } from "../../shared/i18n/uiTranslation";
import { MentionModelsContext } from "../../features/agents/react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createHuddleComposerClient } from "../../features/huddle/composer-client";
import { MessageComposer } from "../../features/messages/MessageComposer";
import { huddleComposerExtensions } from "./composer-extensions";

export function useHuddleComposer(token: string | undefined) {
  const [client, setClient] =
    useState<ReturnType<typeof createHuddleComposerClient>>();
  useEffect(() => {
    if (!token) {
      setClient(undefined);
      return;
    }
    const next = createHuddleComposerClient(token);
    setClient(next);
    return () => next.dispose();
  }, [token]);
  return client ? <ConnectedComposer client={client} /> : null;
}
function ConnectedComposer({
  client,
}: {
  client: ReturnType<typeof createHuddleComposerClient>;
}) {
  useUiLanguage();

  useSyncExternalStore(client.subscribe, client.revision);
  const { session, data, error } = client.snapshot();
  const modelRevision = data?.modelRevision;
  const models = useMemo(() => {
    void modelRevision;
    return (keys: readonly string[]) => client.models(keys);
  }, [client, modelRevision]);
  const keys = JSON.stringify([data?.tools ?? [], data?.completions ?? []]);
  const extensions = useMemo(() => {
    const [tools, completions] = JSON.parse(keys) as [string[], string[]];
    return huddleComposerExtensions({
      tools,
      completions,
      gifRequests: client.gifs,
    });
  }, [keys, client]);
  if (error) return <p role="alert">{uiShown(error)}</p>;
  return session && data ? (
    <MentionModelsContext.Provider value={models}>
      <MessageComposer
        session={session}
        extensions={extensions}
        scope={data.scope}
        channelId={data.room}
        channelName={uiT("Huddle")}
        forwardAudience={uiT("Everyone in this Huddle")}
        label={uiT("Message this Huddle")}
        placeholder={uiT("Message this Huddle")}
        disabled={!data.writable}
        editMessages={[]}
      />
    </MentionModelsContext.Provider>
  ) : (
    <p role="status">{uiT("Loading composer…")}</p>
  );
}
