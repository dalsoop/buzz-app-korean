// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import type { ReactNode } from "react";
import type { PluginModule } from "../../plugins/api";
import type { Navigation } from "../../features/navigation/controller";
import type { PageNavigation } from "../../features/navigation/service";
import { soloDraftTarget } from "../../features/channel-navigation/routes";
import { useSavedAgentState } from "../../features/solo/default-agent";
import type { ConversationExtensions } from "../../features/conversation/contracts";
import type { ConversationHostServices } from "../../features/conversation/ConversationHost";
import type { Agents } from "../../features/agents/service";
import type { RelayData } from "../../features/relay/service";
import { useRelayConnection } from "../../features/relay/react";
import { BestieIcon } from "../../shared/design-system/icons";
import { Button } from "../../shared/design-system/ui/Button";
import { EmptyState } from "../../shared/design-system/ui/EmptyState";
import { FullPageSurface } from "../../shared/design-system/ui/FullPageSurface";
import {
  PanelHeader,
  PanelHeaderLabel,
} from "../../shared/design-system/ui/PanelHeader";
import { BestieChooser } from "./BestieChooser";
import { PinnedBestie } from "./PinnedBestie";
import {
  bestieRoute,
  bestieDetailRoute,
  bestieInlineRoute,
  firstAgentRoute,
} from "./routes";
import { onBestieMade } from "../agents/BestieChoice";
import { bestieTab, formerBestieTab } from "./BestieTab";
import {
  readFormerHosted,
  rememberNewBestie,
  stopFormerCheckIns,
} from "./former";

export const inject = [
  "pages",
  "relay",
  "navigation",
  "agents",
  "conversation",
  "panels",
  "settingsCards",
];
export const apply: PluginModule["apply"] = (ctx) => {
  ctx.agents.registerTab(
    bestieTab(ctx.relay, ctx.agents, ctx.navigation, ctx.settingsCards),
  );
  ctx.agents.registerTab(
    formerBestieTab(ctx.relay, ctx.agents, ctx.navigation, ctx.settingsCards),
  );
  // Whoever is Bestie, on any device, only it checks in.
  ctx.effect(() => stopFormerCheckIns(ctx.relay, ctx.agents));
  // A hosted former Bestie's memory is on its provider, read here for its tab.
  ctx.effect(() => readFormerHosted(ctx.relay, ctx.agents));
  // A Bestie made on this device starts out remembering its owner. One made
  // elsewhere keeps what it has, so memory turned off stays off.
  ctx.effect(() =>
    onBestieMade((pubkey) => {
      rememberNewBestie(ctx.relay, ctx.agents, pubkey).catch((error) =>
        console.warn("Bestie's memory wasn't turned on", error),
      );
    }),
  );
  ctx.pages.register({
    id: "bestie",
    get title() { return uiT("Bestie"); },
    layout: "workspace",
    primary: true,
    route: {
      version: 1,
      validate: (params) =>
        !!(
          bestieRoute(params) ||
          bestieDetailRoute(params) ||
          bestieInlineRoute(params) ||
          firstAgentRoute(params)
        ),
    },
    component: ({ navigation: pageNavigation }) => (
      <BestieDestination
        relay={ctx.relay}
        navigation={ctx.navigation}
        extensions={ctx.conversation}
        host={ctx}
        agents={ctx.agents}
        pageNavigation={pageNavigation}
      />
    ),
  });
};

function BestieStatus({
  title = uiT("Bestie"),
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className="h-full min-h-0">
      <FullPageSurface aria-label={title}>
        <div className="flex h-full min-h-0 flex-col">
          <PanelHeader
            title={
              <PanelHeaderLabel
                title={title}
                icon={<BestieIcon size="1rem" />}
              />
            }
          />
          <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-6">
            <div className="w-full max-w-md">{children}</div>
          </div>
        </div>
      </FullPageSurface>
    </div>
  );
}

function BestieDestination({
  relay,
  ...props
}: {
  relay: RelayData;
  navigation: Navigation;
  extensions: ConversationExtensions;
  host: ConversationHostServices;
  agents: Agents;
  pageNavigation?: PageNavigation | undefined;
}) {
  useUiLanguage();

  const connection = useRelayConnection(relay);
  const saved = useSavedAgentState(connection.session, connection.scope ?? "");
  const established =
    connection.status === "ready" &&
    !!connection.viewer &&
    !!connection.scope?.endsWith(`:${connection.viewer}`);
  if (!established && !saved.agent)
    return (
      <BestieStatus>
        <EmptyState
          icon={<BestieIcon />}
          title={
            connection.status === "connecting"
              ? uiT("Connecting…")
              : connection.status === "error"
                ? uiT("This community is unavailable")
                : uiT("No community selected")
          }
          description={
            connection.status === "connecting"
              ? uiT("Your Bestie opens once this community is connected.")
              : (connection.error ??
                uiT("Choose a community to continue with your Bestie."))
          }
          action={
            connection.status === "error" ? (
              <Button onClick={relay.tryAgain}>{uiT("Retry connection")}</Button>
            ) : undefined
          }
        />
      </BestieStatus>
    );
  if (!saved.read || saved.error)
    return (
      <BestieStatus>
        <EmptyState
          icon={<BestieIcon />}
          title={
            saved.error ? uiT("Your Bestie is unavailable") : uiT("Loading your Bestie…")
          }
          description={
            saved.error ? (
              <span role="alert">{saved.error}</span>
            ) : (
              <span role="status">{uiT("Reading your saved choice.")}</span>
            )
          }
          action={
            saved.error ? (
              <Button onClick={saved.retry}>{uiT("Try again")}</Button>
            ) : undefined
          }
        />
      </BestieStatus>
    );
  const target = props.pageNavigation?.target;
  const first =
    target?.kind === "page" && firstAgentRoute(target.route?.params);
  return saved.agent && !first ? (
    <PinnedBestie
      relay={relay}
      host={props.host}
      extensions={props.extensions}
      navigator={props.navigation}
      agents={props.agents}
      navigation={props.pageNavigation}
    />
  ) : (
    <BestieStatus {...(first && { title: uiT("New agent") })}>
      <BestieChooser
        key={connection.scope}
        session={connection.session}
        scope={connection.scope ?? ""}
        community={connection.origin}
        agents={props.agents}
        first={first}
        // Answers show in a Solo chat itself, not in a thread as in a DM.
        onStarted={(agent) => {
          if (connection.scope && !props.pageNavigation?.signal.aborted)
            void props.navigation.open(
              soloDraftTarget(connection.scope, { agent }),
              // Back must not offer the first agent once more.
              { replace: first },
            );
        }}
      />
    </BestieStatus>
  );
}
