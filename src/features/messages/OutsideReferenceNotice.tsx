// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage, uiMessage } from "../../shared/i18n/uiTranslation";
import { BellSlashIcon } from "../../shared/design-system/icons";
import styles from "./OutsideMentions.module.css";

/**
 * Where nobody a draft names can be added (a DM, a Solo chat): says who is
 * outside it and won't be notified. Nothing to decide, so no control and no
 * question (mentions spec §7).
 */
export function OutsideReferenceNotice({
  people,
  place,
}: {
  people: readonly { pubkey: string; name: string }[];
  place: "DM" | "chat";
}) {
  useUiLanguage();

  const named = people.filter(
    (person, index) =>
      people.findIndex((item) => item.pubkey === person.pubkey) === index,
  );
  if (!named.length) return null;
  return (
    <div
      role="status"
      className={`${styles.strip} text-body-sm`}
      aria-label={uiT("People outside this {0}", { p0: uiT(place) })}
      data-outside-mentions=""
    >
      {named.map((person) => (
        <div
          key={person.pubkey}
          className={styles.row}
          data-outside-person={person.pubkey}
        >
          <span className={styles.icon} aria-hidden="true">
            <BellSlashIcon size={16} />
          </span>
          <span className={styles.text}>
            {uiMessage("{0} isn't in this {1} and won't be notified.", { p0: <strong>{person.name}</strong>, p1: uiT(place) })}</span>
        </div>
      ))}
    </div>
  );
}
