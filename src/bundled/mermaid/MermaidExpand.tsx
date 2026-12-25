// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { useRef, useState } from "react";
import { ArrowsOutIcon, CopyIcon } from "../../shared/design-system/icons";
import { Button } from "../../shared/design-system/ui/Button";
import { Dialog } from "../../shared/design-system/ui/Dialog";
import { IconButton } from "../../shared/design-system/ui/IconButton";
import { MermaidDiagram } from "./MermaidDiagram";
import { writeClipboardText } from "../../shared/clipboard";
import { CopyLabel, useCopyFeedback } from "../../shared/CopyFeedback";

/** Opens a complex diagram at full size, with its source a click away. */
export function MermaidExpand({ code }: { code: string }) {
  useUiLanguage();

  const [open, setOpen] = useState(false);
  const expand = useRef<HTMLButtonElement>(null);
  return (
    <>
      <IconButton
        hint="familiar"
        ref={expand}
        aria-label={uiT("Expand diagram")}
        title={uiT("Expand diagram")}
        icon={<ArrowsOutIcon />}
        onClick={() => setOpen(true)}
      />
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={uiT("Mermaid diagram")}
        size="expanded"
        closeLabel={uiT("Close diagram")}
        finalFocus={expand}
        leadingActions={<CopyCode code={code} />}
      >
        <MermaidDiagram code={code} expanded />
      </Dialog>
    </>
  );
}

/** The dialog's Copy code button, which shows its own result. It mounts with
 * the dialog, so a refusal it is still showing does not outlast a close. */
function CopyCode({ code }: { code: string }) {
  useUiLanguage();

  const [copying, setCopying] = useState(false);
  const { copied, failed, copy, status } = useCopyFeedback({
    reportsRefusal: true,
  });
  return (
    <>
      <Button
        aria-label={uiT("Copy code")}
        disabled={copying}
        focusableWhenDisabled
        onClick={() => {
          setCopying(true);
          void copy(() => writeClipboardText(code)).then(() =>
            setCopying(false),
          );
        }}
      >
        <CopyLabel
          label={uiT("Copy code")}
          icon={<CopyIcon size={16} aria-hidden="true" />}
          copied={copied}
          failed={failed}
        />
      </Button>
      {status}
    </>
  );
}
