// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { SurfaceButton } from "../../shared/design-system/ui/SurfaceButton";
import { useId, type ReactNode } from "react";
import { useClockPreference } from "../../shared/clock-preference";
import { profileTimeZone } from "../../features/profiles/local-time";
import { ProfileLocalTime } from "../../features/profiles/ProfileLocalTime";
import {
  AtIcon,
  GlobeIcon,
  ClockIcon,
  CopyIcon,
} from "../../shared/design-system/icons";
import { CopyLabel, useCopyFeedback } from "../../shared/CopyFeedback";
import { writeClipboardText } from "../../shared/clipboard";
import styles from "./ProfileInfoBento.module.css";
import { InlineHeader } from "../../shared/design-system/ui/Header";

function CopyTile({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: ReactNode;
}) {
  useUiLanguage();

  const valueId = useId();
  const { copy, copied, failed, status } = useCopyFeedback({
    reportsRefusal: true,
  });
  return (
    <div>
      <SurfaceButton
        type="button"
        className={`${styles.tile} ${styles.copyTile}`}
        aria-describedby={valueId}
        aria-label={uiT("Copy {0}", { p0: label.toLowerCase() })}
        onClick={() => void copy(() => writeClipboardText(value))}
      >
        <span className={styles.icon}>{icon}</span>
        <span className={styles.content}>
          <span className={styles.label}>
            <span className="text-body">{label}</span>
          </span>
          <span id={valueId} className={`${styles.value} text-body-sm`}>
            {value}
          </span>
        </span>
        <span
          className={styles.copyAction}
          data-idle={(!copied && !failed) || undefined}
        >
          <CopyLabel
            label={uiT("Copy")}
            icon={<CopyIcon size={16} aria-hidden="true" />}
            copied={copied}
            failed={failed}
          />
        </span>
      </SurfaceButton>
      {status}
    </div>
  );
}

function ProfileTimeRows({ timeZone }: { timeZone: string | undefined }) {
  useUiLanguage();

  const { localTimeDetails } = useClockPreference();
  const zone = profileTimeZone(timeZone);
  if (!zone) return null;
  return (
    <>
      {localTimeDetails && (
        <div className={styles.tile}>
          <span className={styles.icon} aria-hidden="true">
            <GlobeIcon size={24} />
          </span>
          <span className="sr-only">{uiT("Time zone")}</span>
          <span className="text-body-sm">{zone.replaceAll("_", " ")}</span>
        </div>
      )}
      <div className={styles.tile}>
        <span className={styles.icon} aria-hidden="true">
          <ClockIcon size={24} />
        </span>
        <span className="sr-only">{uiT("Local time")}</span>
        <ProfileLocalTime timeZone={zone} className="text-body-sm" />
      </div>
    </>
  );
}

export function ProfileInfoBento({
  ownerRow,
  publicKeyRow,
  username,
  about,
  timeZone,
}: {
  ownerRow?: ReactNode;
  publicKeyRow?: ReactNode;
  username: string | undefined;
  about: string | undefined;
  timeZone: string | undefined;
}) {
  if (
    !publicKeyRow &&
    !username &&
    !about?.trim() &&
    !profileTimeZone(timeZone)
  )
    return null;
  return (
    <section className={styles.grid} aria-label={uiT("Profile information")}>
      <section aria-label={uiT("About")}>
        <InlineHeader title={uiT("About")} />
        {about?.trim() && (
          <p className={`text-body ${styles.about}`}>{about}</p>
        )}
        <div className={styles.aboutFacts}>
          {username && (
            <CopyTile
              label={uiT("Username")}
              value={username.replace(/^@/, "")}
              icon={<AtIcon size={24} />}
            />
          )}
          {ownerRow}
          <ProfileTimeRows timeZone={timeZone} />
          {publicKeyRow}
        </div>
      </section>
    </section>
  );
}
