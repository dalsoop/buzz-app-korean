// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import type { PluginModule } from "../../plugins/api";
import type { RelaySession } from "../../features/relay/session";
import {
  ActivityAccessory,
  ActivityTypingReplacement,
} from "./ActivityAccessory";
import { ModelUnavailable } from "../../features/agents/ModelUnavailable";
export const inject = ["relay", "conversation", "agents"];
export const apply: PluginModule["apply"] = (ctx) => {
  const relay = ctx.relay;
  ctx.effect(() => {
    let session: RelaySession | undefined;
    let release: (() => void) | undefined;
    const bind = () => {
      const connection = relay.snapshot();
      const next =
        connection.status === "ready" ? connection.session : undefined;
      if (next === session) return;
      release?.();
      session = next;
      release = next?.agentActivity.activate();
    };
    const stop = relay.subscribe(bind);
    bind();
    return () => {
      stop();
      release?.();
    };
  });
  ctx.conversation.registerAccessory({
    id: "activity",
    get title() { return uiT("Agent Activity"); },
    component: (props) => <ActivityAccessory {...props} agents={ctx.agents} />,
    placement: "response",
  });
  ctx.conversation.registerAccessory({
    id: "model-unavailable",
    title: "Pick another model after a failed turn",
    placement: "message",
    component: (props) => <ModelUnavailable {...props} agents={ctx.agents} />,
  });
  ctx.conversation.registerAccessory({
    id: "typing-presentation",
    get title() { return uiT("Agent typing presentation"); },
    component: ActivityTypingReplacement,
  });
};
