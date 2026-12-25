// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiShown } from "../shared/i18n/uiShown";
import { uiT, useUiLanguage } from "../shared/i18n/uiTranslation";
import { Button } from "../shared/design-system/ui/Button";
// FOUNDATION: Recovery must remain usable without executing any plugin.
import { useSyncExternalStore } from "react";
import type { PluginManager } from "../plugins/manager";

export function RecoveryScreen({ plugins }: { plugins: PluginManager }) {
  useUiLanguage();

  const { configuration, busy, error } = useSyncExternalStore(
    plugins.subscribe,
    plugins.snapshot,
  );
  if (configuration.status !== "recovery") return null;
  const { reason, canReset } = configuration;
  return (
    <section className="rounded-3xl border border-line bg-surface p-8 shadow-surface">
      <h1>{uiT("Couldn’t open GUJO Chat")}</h1>
      <p>{uiT("GUJO Chat couldn’t read its plugin configuration.")}</p>
      <details>
        <summary>{uiT("Error details")}</summary>
        <p>{uiShown(reason)}</p>
      </details>
      <Button type="button" disabled={busy} onClick={plugins.retry}>{uiT("Try again")}</Button>
      {canReset ? (
        <>
          <p>{uiT("Resetting saves a backup and restores bundled defaults. Installed plugin files remain on disk and can be reinstalled.")}</p>
          <Button
            variant="destructive"
            type="button"
            disabled={busy}
            onClick={plugins.recover}
          >{uiT("Back up & reset settings")}</Button>
        </>
      ) : (
        <p>{uiT("If retrying does not help, restart GUJO Chat. Share the error details with the GUJO Chat team if it still cannot open.")}</p>
      )}
      {error && <p role="alert">{uiShown(error)}</p>}
    </section>
  );
}
