// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT } from "../../shared/i18n/uiTranslation";
import { Header } from "../../shared/design-system/ui/Header";
import { AuthorSettings } from "./AuthorSettings";
import type { GitHubCli } from "./gh";
import { LinkSettings } from "./LinkSettings";

export function GitHubSettings({
  active,
  gh,
}: {
  active(): boolean;
  gh?: GitHubCli | undefined;
}) {
  return (
    <section aria-label={uiT("GitHub settings")}>
      <Header title="GitHub" />
      <div className="grid grid-cols-1 gap-section-gap">
        <LinkSettings active={active} />
        <AuthorSettings active={active} gh={gh} />
      </div>
    </section>
  );
}
