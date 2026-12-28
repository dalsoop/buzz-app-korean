// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { ComposerAccessoryProps } from "../../features/conversation/contracts";
import { Button } from "../../shared/design-system/ui/Button";
import { InlineHeader } from "../../shared/design-system/ui/Header";
import { NavigationItem } from "../../shared/design-system/ui/NavigationItem";
import { targetFor } from "./target";
import type { Turn, TurnCheckout, Turns } from "./turns";
import { Counts, totals } from "./Counts";
import styles from "./Changesets.module.css";
import { useLoaded } from "./useLoaded";

const FIRST = 8;

/** Under an agent's last message in a turn: a card for each checkout the turn
 * changed. Nothing for any other message. */
export function TurnCards({
  turns,
  message,
  canOpen,
  open,
}: ComposerAccessoryProps & { turns: Turns }) {
  useUiLanguage();

  useSyncExternalStore(turns.subscribe, turns.version);
  useEffect(() => {
    if (message) turns.claim(message);
  });
  const cards = message ? turns.cardsFor(message.id) : [];
  if (!cards.length) return null;
  return (
    <div className={styles.cards}>
      {cards.flatMap((turn) =>
        turn.checkouts.map((checkout, index) =>
          checkout.files ? (
            <ChangesetCard
              key={`${turn.id}:${checkout.dir}:${checkout.prefix}`}
              turns={turns}
              turn={turn}
              checkout={checkout}
              index={index}
              canOpen={canOpen}
              open={open}
            />
          ) : null,
        ),
      )}
    </div>
  );
}

function ChangesetCard({
  turns,
  turn,
  checkout,
  index,
  canOpen,
  open,
}: {
  turns: Turns;
  turn: Turn;
  checkout: TurnCheckout;
  index: number;
  canOpen(target: string): boolean;
  open(target: string): boolean;
}) {
  useUiLanguage();

  const [all, setAll] = useState(false);
  const {
    value: files,
    error,
    retry,
  } = useLoaded(() => turns.summary(turn.id, index), [turns, turn.id, index]);
  const shown = files && !all ? files.slice(0, FIRST) : files;
  const sum = files && totals(files);
  const opens = canOpen(targetFor(turn.id, index));
  return (
    <section
      className={styles.card}
      aria-label={`Changeset: ${checkout.label}`}
    >
      <InlineHeader
        level={4}
        title={checkout.label}
        subtitle={
          files && sum ? (
            <>
              {uiT(files.length === 1 ? "{0} file changed" : "{0} files changed", { p0: files.length })}{" "}
              <Counts {...sum} />
            </>
          ) : (
            checkout.files === 1
              ? uiT("1 file")
              : uiT("{0} files", { p0: checkout.files ?? 0 })
          )
        }
      />
      {checkout.late && (
        <p className={styles.note}>{uiT("Recording began a moment after the agent started, so its first edits may be missing.")}</p>
      )}
      {checkout.shared && (
        <p className={styles.note}>{uiT("Another agent was working here too, so some of this may not be this turn's.")}</p>
      )}
      {error && (
        <div role="alert" className={styles.note}>
          <p>{uiT("Couldn't read this changeset. ")}{error}</p>
          {retry && (
            <Button size="sm" variant="ghost" onClick={retry}>{uiT("Try again")}</Button>
          )}
        </div>
      )}
      {shown && (
        <ul className={styles.files} aria-label="Changed files">
          {shown.map((file) => (
            <li key={file.path}>
              <NavigationItem
                variant="row"
                label={file.path}
                title={file.from ? `${file.from} → ${file.path}` : file.path}
                disabled={!opens}
                onClick={() => open(targetFor(turn.id, index, file.path))}
                trailing={file.binary ? "binary" : <Counts {...file} />}
              />
            </li>
          ))}
        </ul>
      )}
      {files && files.length > FIRST && (
        <Button size="sm" variant="ghost" onClick={() => setAll(!all)}>
          {all ? uiT("Show fewer") : `Show all ${files.length} files`}
        </Button>
      )}
    </section>
  );
}
