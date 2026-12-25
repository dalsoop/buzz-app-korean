// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { Button } from "../../shared/design-system/ui/Button";
import { IconButton } from "../../shared/design-system/ui/IconButton";
import { InfoIcon } from "../../shared/design-system/icons";
import {
  PopoverRoot,
  PopoverTrigger,
  PopoverPopup,
  PopoverTitle,
  PopoverDescription,
} from "../../shared/design-system/ui/Popover";
import { profileTarget } from "../profiles/target";
import styles from "./Messages.module.css";

export function WorkflowByline({
  ownerId,
  ownerName,
  canOpenLink,
  onOpenLink,
}: {
  ownerId: string;
  ownerName: string;
  canOpenLink?: ((url: string) => boolean) | undefined;
  onOpenLink(url: string): boolean;
}) {
  useUiLanguage();

  const target = profileTarget(ownerId);
  return (
    <span className={styles.workflowAttribution}>
      <strong className={styles.author}>{uiT("Workflow")}</strong>
      <span className={styles.workflowOwner}>
        <span aria-hidden="true">· </span>{uiT("owned by")}{" "}
        {target && canOpenLink?.(target) ? (
          <Button
            variant="link"
            size="inline"
            aria-label={uiT("View workflow owner {0} profile", { p0: ownerName })}
            onClick={() => onOpenLink(target)}
          >
            {ownerName}
          </Button>
        ) : (
          ownerName
        )}
      </span>
      <PopoverRoot>
        <PopoverTrigger
          openOnHover="preview"
          render={
            <IconButton
              size="xs"
              variant="ghost"
              aria-label={uiT("Workflow message details")}
              icon={<InfoIcon />}
            />
          }
        />
        <PopoverPopup size="compact">
          <PopoverTitle>{uiT("Workflow message")}</PopoverTitle>
          <PopoverDescription>{uiT("Sent automatically by a workflow. Its owner set it up but didn’t send this message personally.")}</PopoverDescription>
        </PopoverPopup>
      </PopoverRoot>
    </span>
  );
}
