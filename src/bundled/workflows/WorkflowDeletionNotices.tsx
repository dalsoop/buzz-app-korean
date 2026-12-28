// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { uiShown } from "../../shared/i18n/uiShown";
import { uiT } from "../../shared/i18n/uiTranslation";
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { useUiLanguage } from "../../shared/i18n/uiTranslation";
import { useEffect, useState } from "react";
import type {
  WorkflowDefinitions,
  WorkflowOperation,
  WorkflowView,
} from "../../features/workflows/types";
import { Button } from "../../shared/design-system/ui/Button";
import { ToastNotice } from "../../shared/design-system/ui/Toast";
import { ConfirmAction } from "./ConfirmAction";
import { confirmedDeletion } from "./editor-model";
import { readWorkflowDocumentFields } from "./workflowYamlDocument";

type Snapshot = ReturnType<WorkflowView<WorkflowDefinitions>["snapshot"]>;

/** Recovery stays on the grid and never needs to mount a workflow editor. */
export function WorkflowDeletionNotices({
  operations,
  snapshots,
  onCheck,
  onDismiss,
}: {
  operations: readonly WorkflowOperation[];
  snapshots: Readonly<Record<string, Snapshot>>;
  onCheck: (channelIds: readonly string[]) => void;
  onDismiss: (operation: WorkflowOperation) => Promise<void>;
}) {
  useUiLanguage();

  const [acknowledge, setAcknowledge] = useState<WorkflowOperation>();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string>();
  const dismiss = async () => {
    if (!acknowledge || working) return;
    setWorking(true);
    try {
      await onDismiss(acknowledge);
      setAcknowledge(undefined);
      setError(undefined);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : uiT("Couldn't dismiss this notice. Try again."),
      );
    } finally {
      setWorking(false);
    }
  };
  const acknowledgeSnapshot =
    acknowledge && snapshots[acknowledge.workflow.channelId];
  useEffect(() => {
    if (
      !acknowledgeSnapshot ||
      acknowledgeSnapshot.status === "idle" ||
      acknowledgeSnapshot.status === "unavailable"
    ) {
      setAcknowledge(undefined);
      setError(undefined);
    }
  }, [acknowledgeSnapshot]);
  return (
    <>
      {operations
        .filter(
          (operation) =>
            operation.action === "delete" &&
            // Completed outbox entries can move ahead of rejected ones. A newer
            // non-rejected attempt supersedes the old failure regardless of order.
            (operation.outcome !== "rejected" ||
              !operations.some(
                (other) =>
                  other.action === "delete" &&
                  other.outcome !== "rejected" &&
                  other.workflow.id === operation.workflow.id &&
                  other.workflow.owner === operation.workflow.owner &&
                  other.workflow.channelId === operation.workflow.channelId,
              )),
        )
        .map((operation) => {
          const snapshot = snapshots[operation.workflow.channelId];
          const definition = snapshot?.data.items.find(
            (row) =>
              row.id === operation.workflow.id &&
              row.owner === operation.workflow.owner,
          );
          if (operation.outcome === "pending") {
            if (definition) return null;
            return (
              <ToastNotice
                key={operation.eventId}
                title={uiT("Deleting workflow…")}
                description={uiT("Waiting for deletion confirmation.")}
                tone="info"
              />
            );
          }
          if (
            !snapshot ||
            snapshot.status === "idle" ||
            snapshot.status === "unavailable" ||
            confirmedDeletion(operation, snapshot)
          )
            return null;
          const rejected = operation.outcome === "rejected";
          const checking = !rejected && snapshot.status === "loading";
          const name = readWorkflowDocumentFields(definition?.yaml ?? "").name;
          return (
            <ToastNotice
              key={operation.eventId}
              tone={checking ? "info" : "error"}
              title={
                rejected
                  ? uiT("Couldn't delete {0}", { p0: name || uiT("workflow") })
                  : checking
                    ? uiT("Checking saved workflow")
                    : name
                      ? uiT("Couldn't confirm deletion of {0}", { p0: name })
                      : uiT("Couldn't confirm deletion")
              }
              description={
                rejected
                  ? uiT("Check the workflow and try again from its menu.")
                  : checking
                    ? uiT("Waiting for saved configuration.")
                    : uiT("Check saved configuration before deleting again. Work already running may continue.")
              }
            >
              <Button
                size="compact"
                disabled={working || snapshot.status === "loading"}
                onClick={() => onCheck([operation.workflow.channelId])}
              >
                {snapshot.status === "loading"
                  ? uiT("Checking deletion…")
                  : uiT("Check saved configuration")}
              </Button>
              <Button
                size="compact"
                disabled={working}
                onClick={() => {
                  setError(undefined);
                  setAcknowledge(operation);
                }}
              >{uiT("Dismiss notice")}</Button>
              {operation.error && (
                <details>
                  <summary>{uiT("Delivery details")}</summary>
                  {uiShown(operation.error)}
                </details>
              )}
            </ToastNotice>
          );
        })}
      {acknowledge &&
        acknowledgeSnapshot &&
        acknowledgeSnapshot.status !== "idle" &&
        acknowledgeSnapshot.status !== "unavailable" && (
          <ConfirmAction
            title={uiT("Dismiss this notice?")}
            pending={working}
            error={uiShown(error ?? null)}
            description={uiT("Dismissing this notice unlocks the workflow. It does not confirm, cancel, or repeat deletion. Check saved configuration before deleting again.")}
            action={working ? uiT("Dismissing…") : uiT("Dismiss notice and continue")}
            onConfirm={() => void dismiss()}
            onCancel={() => {
              if (!working) setAcknowledge(undefined);
            }}
          />
        )}
    </>
  );
}
