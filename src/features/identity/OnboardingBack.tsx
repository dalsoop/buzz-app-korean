// Modified by dalsoop for the unofficial Buzz KO port; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import { ArrowLeftIcon } from "../../shared/design-system/icons";
import {
  IconButton,
  type IconButtonProps,
} from "../../shared/design-system/ui/IconButton";

export function OnboardingBack({
  "aria-label": label = uiT("Back"),
  ...props
}: Omit<IconButtonProps, "icon" | "emoji" | "aria-label"> & {
  "aria-label"?: string;
}) {
  return (
    <IconButton
      {...props}
      aria-label={label}
      icon={<ArrowLeftIcon />}
      size="lg"
      shape="round"
      variant="subtle"
      data-onboarding-back=""
    />
  );
}
