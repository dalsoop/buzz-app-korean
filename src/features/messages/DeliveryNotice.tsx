// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiShown } from "../../shared/i18n/uiShown";
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { Button } from "../../shared/design-system/ui/Button";
import { ArrowsClockwiseIcon } from "../../shared/design-system/icons";
import { useEffect, useState } from "react";
import type { ChannelMessage } from "../relay/contracts";
import {
  DELIVERY_GRACE_MS,
  deliveryFeedback,
  RESEND_WINDOW_MS,
  tooOldToRetry,
} from "./delivery";
import styles from "./Messages.module.css";

export function DeliveryNotice({
  row,
  retry,
  offline = false,
}: {
  row: ChannelMessage;
  retry?: ((id: string) => void) | undefined;
  offline?: boolean;
}) {
  useUiLanguage();

  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!row.delivery || row.delivery === "seen") return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      setNow(Date.now());
      const age = Date.now() - row.createdAt * 1000;
      const next = [DELIVERY_GRACE_MS, RESEND_WINDOW_MS].find((at) => at > age);
      if (next) timer = setTimeout(update, next - age);
    };
    update();
    return () => clearTimeout(timer);
  }, [row.createdAt, row.delivery]);
  // A refused retry explains itself until the delivery changes.
  const [refusal, setRefusal] = useState<{
    delivery: ChannelMessage["delivery"];
    reason: string;
  }>();
  const refused =
    refusal && refusal.delivery === row.delivery ? refusal.reason : undefined;
  const tooOld = tooOldToRetry(row);
  const status = deliveryFeedback(row, now, offline);
  const feedback = status && refused ? `${status} ${uiShown(refused)}` : status;
  if (!feedback) return null;
  const canRetry =
    !refused &&
    (row.delivery === "failed" || row.delivery === "unknown") &&
    retry;
  return (
    <div className={styles.delivery}>
      <span role="status" className={canRetry && !tooOld ? "sr-only" : undefined}>
        {feedback}
      </span>
      {canRetry && (
        <Button
          size="inline"
          variant="ghost"
          title={feedback}
          onClick={() => {
            try {
              retry(row.id);
            } catch (error) {
              setRefusal({
                delivery: row.delivery,
                reason: error instanceof Error ? error.message : String(error),
              });
            }
          }}
        >
          <ArrowsClockwiseIcon size={12} aria-hidden="true" />{tooOld ? uiT(" Send again as a new message") : uiT(" Retry")}</Button>
      )}
    </div>
  );
}
