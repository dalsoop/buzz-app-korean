// Modified by dalsoop for the unofficial Buzz KO port; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import { ArrowDownIcon } from "../../shared/design-system/icons/index";
import { Button } from "../../shared/design-system/ui/Button";
import styles from "./Messages.module.css";

export function JumpToLatestButton({
  visible,
  newMessageCount,
  onClick,
}: {
  visible: boolean;
  newMessageCount: number;
  onClick(): void;
}) {
  const label =
    newMessageCount > 0
      ? uiT("{0} new message{1}", { p0: newMessageCount, p1: newMessageCount === 1 ? "" : "s" })
      : uiT("Jump to latest");
  return (
    <div
      className={styles.jumpToLatest}
      inert={!visible}
      aria-hidden={!visible}
      data-visible={visible}
    >
      <div className={styles.jumpToLatestSurface}>
        <Button
          data-jump-to-latest=""
          size="xs"
          shape="capsule"
          variant="ghost"
          onClick={onClick}
        >
          <ArrowDownIcon size={16} aria-hidden="true" />
          {label}
        </Button>
      </div>
    </div>
  );
}
