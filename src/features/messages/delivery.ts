// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiShown } from "../../shared/i18n/uiShown";
import { uiT } from "../../shared/i18n/uiTranslation";
import type { ChannelMessage } from "../relay/contracts";
import { tooOldToResend } from "../relay/outbox";

export const DELIVERY_GRACE_MS = 10_000;
export function deliveryFeedback(
  row: Pick<
    ChannelMessage,
    "delivery" | "createdAt" | "deliveryError" | "deliveryRefused" | "deliveryNoticeOnError"
  >,
  now: number,
  /** Nothing can be sent now; the app sends a recent message once it can. */
  offline = false,
) {
  if (
    !row.delivery ||
    row.delivery === "seen" ||
    (row.deliveryNoticeOnError &&
      !row.deliveryError &&
      (row.delivery === "sending" || row.delivery === "accepted")) ||
    // Only an unconfirmed send waits; a failed one is already known, and
    // without a connection no answer comes.
    (row.delivery !== "failed" &&
      !(offline && row.delivery === "unknown") &&
      now < row.createdAt * 1000 + DELIVERY_GRACE_MS)
  )
    return undefined;
  if (tooOldToRetry(row)) return uiT(TOO_OLD_TO_RETRY);
  if (
    offline &&
    !row.deliveryRefused &&
    (row.delivery === "failed" || row.delivery === "unknown") &&
    now < row.createdAt * 1000 + RESEND_WINDOW_MS
  )
    return uiT(SENDS_ITSELF);
  if (row.delivery === "failed") return uiT("Couldn’t send this message.");
  return row.deliveryError
    ? `${uiT("Delivery not yet confirmed.")} ${uiShown(row.deliveryError)}`
    : uiT("Delivery not yet confirmed.");
}

/** How long the relay takes a message after it was written. */
export const RESEND_WINDOW_MS = 15 * 60_000;
export const SENDS_ITSELF =
  "Not sent yet. It goes out by itself once you’re connected again.";

export const TOO_OLD_TO_RETRY = "This message wasn’t sent.";
/** This device refused to resend a message the relay would refuse as too
 * old and could not find, so only a new message can deliver it. The
 * relay's own timestamp refusal is left retryable: it also covers a message
 * signed by a clock running ahead, which the relay accepts later. */
export function tooOldToRetry(
  row: Pick<ChannelMessage, "delivery" | "deliveryError">,
) {
  if (row.delivery !== "failed" && row.delivery !== "unknown") return false;
  return tooOldToResend(row.deliveryError);
}
