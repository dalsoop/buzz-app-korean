// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { pluginName } from "../plugins/plugin-name";
import { uiShown } from "../shared/i18n/uiShown";
import { uiT, useUiLanguage } from "../shared/i18n/uiTranslation";
import {
  PluginSetupDialog,
  usePluginReview,
  type PluginSetup,
} from "../features/marketplace/PluginProductDialog";
import { useRef, useState } from "react";
import type { PluginInfo } from "../plugins/types";
import type { PluginManager } from "../plugins/manager";
import { DotsThreeIcon } from "../shared/design-system/icons";
import {
  MenuRoot,
  MenuTrigger,
  MenuPopup,
  MenuItem,
  MenuCheckboxItem,
} from "../shared/design-system/ui/Menu";
import { IconButton } from "../shared/design-system/ui/IconButton";
import { Button } from "../shared/design-system/ui/Button";
import { AlertDialog } from "../shared/design-system/ui/AlertDialog";
import { Dialog } from "../shared/design-system/ui/Dialog";
import { PluginAccessReview } from "./PluginAccessReview";
import { useProtectionNotice } from "./plugin-protection";

export function PluginMenu({
  plugin,
  plugins,
  busy,
  label = uiT("More plugin actions"),
  productDialog,
  setup,
  onRemoved,
  onReinstall,
  openUpdateSettings = false,
}: {
  plugin: PluginInfo;
  plugins: PluginManager;
  busy: boolean;
  label?: string;
  productDialog?: HTMLElement | undefined;
  setup?: PluginSetup | undefined;
  onRemoved?: () => void;
  onReinstall?: ((trigger: HTMLElement | null) => void) | undefined;
  openUpdateSettings?: boolean;
}) {
  useUiLanguage();

  const deleteTrigger = useRef<HTMLButtonElement>(null);
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const rollBack = useRef<HTMLButtonElement>(null);
  const updateChoice = useRef<HTMLDivElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const protection = useProtectionNotice(
    plugins,
    plugin.manifest.id,
    confirmDelete,
  );
  const [confirmRollback, setConfirmRollback] = useState(false);
  const [rollingBack, setRollingBack] = useState(false);
  const [rollbackError, setRollbackError] = useState<string | null>(null);
  const [showSetup, setShowSetup] = useState(false);
  const [showAccess, setShowAccess] = useState(false);
  usePluginReview(!!productDialog && (showAccess || (showSetup && !!setup)));
  if (plugin.source !== "external") return null;
  const updates =
    plugin.updateSource && !("url" in plugin.updateSource)
      ? plugin.manifest.updates
      : undefined;
  const openUpdateChoice = openUpdateSettings && !!updates;
  return (
    <>
      <MenuRoot
        defaultOpen={openUpdateChoice}
        onOpenChangeComplete={(open) => {
          if (open && openUpdateChoice) updateChoice.current?.focus();
        }}
      >
        <MenuTrigger
          render={
            <IconButton
              ref={deleteTrigger}
              aria-label={label}
              size="sm"
              disabled={busy}
              icon={<DotsThreeIcon size={16} aria-hidden="true" />}
            />
          }
        />
        <MenuPopup
          align="end"
          aria-label={uiT("Plugin actions")}
          finalFocus={
            confirmDelete || confirmRollback || showAccess || showSetup
              ? false
              : deleteTrigger
          }
        >
          <MenuItem onClick={() => setShowAccess(true)}>{uiT("Review access")}</MenuItem>
          {setup && (
            <MenuItem onClick={() => setShowSetup(true)}>
              {uiT("Review setup steps")}
            </MenuItem>
          )}
          {updates && (
            <MenuCheckboxItem
              ref={updateChoice}
              checked={plugin.updateChecks ?? updates.defaultEnabled}
              disabled={busy}
              onCheckedChange={(checked) =>
                void plugins.change(
                  checked ? "enable-update-checks" : "disable-update-checks",
                  plugin.manifest.id,
                )
              }
            >
              {uiT("Check for updates automatically")}
            </MenuCheckboxItem>
          )}
          {onReinstall && (
            <MenuItem onClick={() => onReinstall(deleteTrigger.current)}>
              {uiT("Reinstall")}
            </MenuItem>
          )}
          {plugin.source === "external" && plugin.previous && (
            <MenuItem
              disabled={busy || !!plugin.rollbackBlockedReason}
              onClick={() => {
                setRollbackError(null);
                setConfirmRollback(true);
              }}
            >{uiT("Roll back")}</MenuItem>
          )}
          {plugin.source === "external" && (
            <MenuItem
              tone="danger"
              disabled={busy}
              onClick={() => {
                setDeleteError(null);
                setConfirmDelete(true);
              }}
            >{uiT("Delete")}</MenuItem>
          )}
        </MenuPopup>
      </MenuRoot>
      {setup && showSetup && (
        <PluginSetupDialog
          container={productDialog}
          setup={setup}
          onDone={() => setShowSetup(false)}
          finalFocus={deleteTrigger}
        />
      )}
      <Dialog
        container={productDialog}
        placement={productDialog ? "inline" : undefined}
        size={productDialog ? "medium" : "default"}
        closeVariant={productDialog ? "glass" : "subtle"}
        open={showAccess}
        onOpenChange={setShowAccess}
        title={uiT("What this plugin can do")}
        finalFocus={deleteTrigger}
        actions={<Button onClick={() => setShowAccess(false)}>{uiT("Done")}</Button>}
      >
        <PluginAccessReview manifest={plugin.manifest} />
      </Dialog>
      {confirmRollback && (
        <AlertDialog
          title={uiT("Roll back {0}?", { p0: pluginName(plugin) })}
          description={uiT("Restore the previous installed version. You can update again from the source folder or repository.")}
          pending={busy || rollingBack}
          initialFocus={rollBack}
          finalFocus={deleteTrigger}
          onClose={() => setConfirmRollback(false)}
          actions={
            <>
              <Button
                disabled={busy || rollingBack}
                onClick={() => setConfirmRollback(false)}
              >{uiT("Cancel")}</Button>
              <Button
                ref={rollBack}
                variant="prominent"
                disabled={
                  busy ||
                  rollingBack ||
                  !plugin.previous ||
                  !!plugin.rollbackBlockedReason
                }
                onClick={async () => {
                  if (
                    busy ||
                    rollingBack ||
                    !plugin.previous ||
                    plugin.rollbackBlockedReason
                  )
                    return;
                  setRollingBack(true);
                  setRollbackError(null);
                  try {
                    if (await plugins.change("rollback", plugin.manifest.id))
                      setConfirmRollback(false);
                    else
                      setRollbackError(
                        plugins.snapshot().error ??
                          "Plugin rollback wasn’t confirmed. Try again.",
                      );
                  } finally {
                    setRollingBack(false);
                  }
                }}
              >{uiT("Roll back")}</Button>
            </>
          }
        >
          {rollbackError && (
            <p role="alert" className="error text-body-sm">
              {uiShown(rollbackError)}
            </p>
          )}
        </AlertDialog>
      )}
      {confirmDelete && (
        <AlertDialog
          title={uiT("Delete {0}?", { p0: pluginName(plugin) })}
          description={`${uiT("Removes this plugin and its rollback history from GUJO Chat. You can install it again later.")}${protection ?? ""}`}
          pending={busy || deleting}
          finalFocus={deleteTrigger}
          initialFocus={cancelDelete}
          onClose={() => setConfirmDelete(false)}
          actions={
            <>
              <Button
                ref={cancelDelete}
                disabled={busy || deleting}
                onClick={() => setConfirmDelete(false)}
              >{uiT("Cancel")}</Button>
              <Button
                variant="destructive"
                disabled={busy || deleting || protection === undefined}
                onClick={async () => {
                  if (busy || deleting) return;
                  setDeleting(true);
                  setDeleteError(null);
                  try {
                    if (await plugins.change("remove", plugin.manifest.id)) {
                      setConfirmDelete(false);
                      onRemoved?.();
                    } else
                      setDeleteError(
                        plugins.snapshot().error ??
                          "Plugin deletion wasn’t confirmed. Try again.",
                      );
                  } finally {
                    setDeleting(false);
                  }
                }}
              >{uiT("Delete plugin")}</Button>
            </>
          }
        >
          {deleteError && (
            <p role="alert" className="error text-body-sm">
              {uiShown(deleteError)}
            </p>
          )}
        </AlertDialog>
      )}
    </>
  );
}
