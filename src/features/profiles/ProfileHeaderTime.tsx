// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { useUiLanguage } from "../../shared/i18n/uiTranslation";
import { useSyncExternalStore } from "react";
import type { RelaySession } from "../relay/session";
import { ProfileLocalTime } from "./ProfileLocalTime";

/** Local time for full and hover profile headers. */
export function ProfileHeaderTime({
  session,
  pubkey,
}: {
  session: RelaySession;
  pubkey: string;
}) {
  useUiLanguage();

  const timeZone = useSyncExternalStore(
    session.profiles.subscribe,
    () => session.profiles.snapshot().get(pubkey)?.tz,
  );
  return (
    <ProfileLocalTime
      timeZone={timeZone}
      className="text-body-sm text-secondary"
    />
  );
}
