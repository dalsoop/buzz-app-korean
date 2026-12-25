// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { TypingDots } from "../../shared/design-system/ui/TypingDots";
import type { Profile } from "../../features/relay/contracts";
import { publicKeyLabels } from "../../shared/identity/public-key";
import styles from "./Channels.module.css";

export function WorkingAgentsBadge({
  agents,
  profiles,
  channelName,
  waiting = false,
}: {
  agents: readonly string[];
  profiles: ReadonlyMap<string, Profile>;
  channelName: string;
  waiting?: boolean;
}) {
  useUiLanguage();
  if (!agents.length) return null;
  const labels = publicKeyLabels(agents);
  const name = (agent: string) =>
    profiles.get(agent)?.name ?? labels.get(agent) ?? uiT("Agent");
  return (
    <span
      className={`${styles.thinkingBadge} buzz-arrive`}
      data-channel-working=""
      data-indicator-layer="working"
      role="img"
      aria-label={uiT(`{0} ${waiting ? "waiting" : "working"} in {1}`, { p0: agents.map(name).join(", "), p1: channelName })}
    >
      <TypingDots state={waiting ? "waiting" : "working"} />
    </span>
  );
}
