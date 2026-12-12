// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { EmptyState } from "../../shared/design-system/ui/EmptyState";
import { AttentionSonar } from "./AttentionSonar";

export function AttentionEmptyState({
  name,
  picture,
}: {
  name: string;
  picture?: string | undefined;
}) {
  return (
    <section aria-label="Start watching">
      <EmptyState
        icon={
          <AttentionSonar name={name} picture={picture} size="large" hints />
        }
        title="Attention"
        description={`Attention lets ${name} watch for messages and updates across GUJO Chat, then act or notify you based on your instructions. Send ${name} a message to get started.`}
      />
    </section>
  );
}
