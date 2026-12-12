// Modified by dalsoop for the unofficial Buzz KO port; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../shared/i18n/uiTranslation";
export function RecommendationCount({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="text-caption text-muted">
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">
        {count === 1 ? uiT("1 recommended plugin") : uiT("{0} recommended plugins", { p0: count })}
      </span>
    </span>
  );
}
