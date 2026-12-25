// New in GUJO Chat; see NOTICE-KOREAN.
import { soloDraftTarget } from "../../features/channel-navigation/routes";
import type { Navigation } from "../../features/navigation/controller";
import type { RelaySnapshot } from "../../features/relay/service";
import { savedAgentStore } from "../../features/solo/default-agent";
import { uiT } from "../../shared/i18n/uiTranslation";
import { readView, writeView } from "../../shared/view-state";

/** Where a Solo chat keeps its unsent message. */
const DRAFT = "solo:new-draft";

/** Opens a new chat with the Bestie, its request for an agent begun. The
 * Bestie drafts one with its own tool, and the owner approves the draft.
 * Undefined without a Bestie to ask. */
export function askForAgent(
  connection: RelaySnapshot,
  navigator: Navigation | undefined,
) {
  const { scope } = connection;
  if (!navigator || connection.status !== "ready" || !scope) return undefined;
  const agent = savedAgentStore(connection.session, scope).snapshot();
  if (!agent) return undefined;
  return () => {
    if (!readView<unknown>(scope, DRAFT, null))
      writeView(scope, DRAFT, uiT("Make me an agent that does this work:"));
    void navigator.open(soloDraftTarget(scope, { agent }));
  };
}
