// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiShown } from "../../shared/i18n/uiShown";
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { useState } from "react";
import { writeClipboardText } from "../../shared/clipboard";
import { CopyIcon } from "../../shared/design-system/icons/index";
import { Button } from "../../shared/design-system/ui/Button";
import { WireframePanel } from "./Wireframe";

/**
 * A full npub — never hex or an abbreviation — with Copy and inline copy
 * feedback, for first-run pages that render outside ToastProvider. The
 * Profile panel's public-key recipe.
 */
export function PublicKeyPanel({
  publicKey,
  heading = uiT("Your public key (npub)"),
}: {
  publicKey: string;
  heading?: string;
}) {
  useUiLanguage();

  const [copyStatus, setCopyStatus] = useState("");
  return (
    <WireframePanel>
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-label-sm text-standard">{heading}</h2>
        <Button
          size="sm"
          variant="ghost"
          aria-label={uiT("Copy npub")}
          onClick={() => {
            setCopyStatus("");
            writeClipboardText(publicKey).then(
              () => setCopyStatus(uiT("Public key copied.")),
              () =>
                setCopyStatus(
                  uiT("Could not copy. Select the key above to copy it."),
                ),
            );
          }}
        >
          <CopyIcon size={16} aria-hidden="true" />
          {uiT("Copy")}
        </Button>
      </div>
      <code className="block select-text break-all font-mono text-mono">
        {publicKey}
      </code>
      <p className="m-0 text-body-sm text-subtle">
        {uiT("This is your public identity — it’s safe to share.")}
      </p>
      <span role="status" className="text-body-sm text-subtle">
        {uiShown(copyStatus)}
      </span>
    </WireframePanel>
  );
}
