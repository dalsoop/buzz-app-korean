// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { EmptyState } from "../../shared/design-system/ui/EmptyState";
import { AttentionSonar } from "./AttentionSonar";

export function AttentionEmptyState({
  name,
  picture,
}: {
  name: string;
  picture?: string | undefined;
}) {
  useUiLanguage();

  return (
    <section aria-label={uiT("Start watching")}>
      <EmptyState
        icon={
          <AttentionSonar name={name} picture={picture} size="large" hints />
        }
        title={uiT("Attention")}
        description={`Attention lets ${name} watch for messages and updates across GUJO Chat, then act or notify you based on your instructions. Send ${name} a message to get started.`}
      />
    </section>
  );
}
