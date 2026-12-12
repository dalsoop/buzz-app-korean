// Modified by dalsoop for the unofficial Buzz KO port; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import type { RefObject } from "react";
import { createPortal } from "react-dom";
import { CloudUploadIcon } from "../../shared/design-system/icons";
import styles from "./Messages.module.css";

/** The existing nearest-pane drop owner also owns its visible affordance. */
export function FileDropOverlay({
  composer,
}: {
  composer: RefObject<HTMLFormElement | null>;
}) {
  const zone =
    composer.current?.closest<HTMLElement>("[data-attachment-drop-zone]") ??
    composer.current;
  return zone
    ? createPortal(
        // The frame leaves the pane readable, so a thread summary under the
        // drag can still be found and seen to spring open.
        <div className={styles.fileDropOverlay} role="status">
          <span className={styles.fileDropBadge}>
            <CloudUploadIcon size={16} />{uiT("Drop files into this conversation")}</span>
        </div>,
        zone,
      )
    : null;
}
