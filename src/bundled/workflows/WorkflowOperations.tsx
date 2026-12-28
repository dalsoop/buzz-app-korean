// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiShown } from "../../shared/i18n/uiShown";
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { useState } from "react";
import { Button } from "../../shared/design-system/ui/Button";
import type {
  WorkflowDefinition,
  WorkflowDefinitions,
  WorkflowOperation,
  WorkflowView,
} from "../../features/workflows/types";
import { ConfirmAction } from "./ConfirmAction";
import { confirmedDeletion, deletionStatus } from "./editor-model";

export const messages = {
  save: {
    pending: "Saving configuration…",
    succeeded: "Configuration saved.",
    rejected: "Configuration was not saved.",
    unknown:
      "Save response was lost. Check the saved configuration before trying again.",
  },
  trigger: {
    pending: "Requesting a run…",
    succeeded: "Run requested. Inspect run history for its result.",
    rejected: "Failed to trigger workflow",
    unknown:
      "The run may have started, but its response was lost. Checking configuration or dismissing this notice cannot confirm a run.",
  },
} as const;

export function WorkflowOperations({
  operations,
  snapshot,
  onCheckSaved,
  onReviewSaved,
  onDismiss,
}: {
  operations: readonly WorkflowOperation[];
  snapshot: ReturnType<WorkflowView<WorkflowDefinitions>["snapshot"]>;
  onCheckSaved: () => Promise<void>;
  onReviewSaved: (definition: WorkflowDefinition) => void;
  onDismiss: (eventId: string) => Promise<void>;
}) {
  useUiLanguage();

  const [error, setError] = useState<string | null>(null);
  const [acknowledge, setAcknowledge] = useState<WorkflowOperation | null>(
    null,
  );
  const [working, setWorking] = useState(false);
  const perform = async (action: () => Promise<void>) => {
    setWorking(true);
    try {
      await action();
      setError(null);
      setAcknowledge(null);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : uiT("The request could not be completed. Try again."),
      );
    } finally {
      setWorking(false);
    }
  };
  if (!operations.length && !acknowledge) return null;
  return (
    <section aria-label={uiT("Workflow operations")} className="workflow-operations">
      <h3 className="text-heading">{uiT("Recent activity")}</h3>
      {error && !acknowledge && <p role="alert">{uiShown(error)}</p>}
      {operations.map((operation) => {
        const current = (
          snapshot.status === "ready" ? snapshot.data.items : []
        ).find(
          (definition) =>
            definition.id === operation.workflow.id &&
            definition.owner === operation.workflow.owner &&
            definition.channelId === operation.workflow.channelId,
        );
        return (
          <div key={operation.eventId}>
            <p role="status">
              {uiShown(operation.action === "delete"
                ? deletionStatus(operation, snapshot)
                : messages[operation.action][operation.outcome])}
            </p>
            {operation.action === "trigger" &&
            operation.outcome === "rejected" ? (
              <p className="text-danger">
                {operation.error || uiT("The relay did not create a workflow run.")}
              </p>
            ) : (
              operation.action !== "delete" &&
              operation.error && (
                <p className="text-danger">{uiShown(operation.error)}</p>
              )
            )}
            <div className="workflow-toolbar">
              {(operation.action === "save" || operation.action === "delete") &&
                (operation.outcome === "unknown" ||
                  operation.outcome === "succeeded") &&
                !confirmedDeletion(operation, snapshot) && (
                  <>
                    <Button
                      size="compact"
                      disabled={working || snapshot.status === "loading"}
                      onClick={() => void perform(onCheckSaved)}
                    >{uiT("Check saved configuration")}</Button>
                    {current && current.revision !== operation.eventId && (
                      <Button
                        size="compact"
                        disabled={working}
                        onClick={() => onReviewSaved(current)}
                      >{uiT("Review current configuration")}</Button>
                    )}
                  </>
                )}
              {operation.outcome !== "pending" && (
                <Button
                  size="compact"
                  disabled={working}
                  onClick={() => setAcknowledge(operation)}
                >{uiT("Dismiss notice")}</Button>
              )}
            </div>
            <details>
              <summary>{uiT("Delivery details")}</summary>
              {operation.action === "delete" && operation.error && (
                <p className="text-danger">{uiShown(operation.error)}</p>
              )}
              <p className="text-body-sm">
                {operation.action}: {operation.outcome} · delivery{" "}
                {operation.delivery}
              </p>
              <p className="text-mono-sm workflow-key">{uiT("Event ID: ")}{operation.eventId}
              </p>
              {operation.runId && (
                <p className="text-mono-sm workflow-key">{uiT("Returned run ID: ")}{operation.runId}
                </p>
              )}
            </details>
          </div>
        );
      })}
      {acknowledge && (
        <ConfirmAction
          title={uiT("Dismiss this notice?")}
          pending={working}
          error={uiShown(error)}
          description={
            acknowledge.action === "delete"
              ? uiT("Your draft is kept and editing is unlocked. Dismissing this notice does not confirm, cancel, or repeat deletion. Check saved configuration before deleting again.")
              : uiT("Dismissal only clears this notice and its editor lock. It does not undo, cancel, or repeat a command, or confirm its outcome. Review the saved configuration before saving again; a new run request may run the workflow again. Your unsaved draft is kept.")
          }
          action={uiT(working ? "Dismissing…" : "Dismiss notice and continue")}
          onConfirm={() => {
            if (!working) void perform(() => onDismiss(acknowledge.eventId));
          }}
          onCancel={() => {
            if (!working) setAcknowledge(null);
          }}
        />
      )}
    </section>
  );
}
