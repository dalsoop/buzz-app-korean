// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// Buzz source localisation: authored UI strings only; user values stay unchanged.
import { uiLocale } from "../../shared/i18n/uiLocale";
import { uiShown } from "../../shared/i18n/uiShown";
import { uiT, useUiLanguage } from "../../shared/i18n/uiTranslation";
import {
  type Ref,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  CanvasHistoryCursor,
  CanvasHistoryPage,
  ChannelCanvas,
} from "../../features/channel-templates/capability";
import {
  LIVE_CANVAS_BYTES,
  LIVE_CANVAS_LIMIT,
} from "../../features/channel-templates/model";
import type { RelayEvent } from "../../features/relay/events";
import type { ProfileQueries } from "../../features/relay/profile-directory";
import { useProfiles } from "../../features/relay/react";
import { publicKeyLabels } from "../../shared/identity/public-key";
import { Checkbox } from "../../shared/design-system/ui/Checkbox";
import { Button } from "../../shared/design-system/ui/Button";
import { LoadingRegion } from "../../shared/design-system/ui/LoadingRegion";
import { Field } from "../../shared/design-system/ui/Field";
import { Radio, RadioGroup } from "../../shared/design-system/ui/RadioGroup";
import { Textarea } from "../../shared/design-system/ui/Textarea";
import { CanvasDiff } from "./CanvasDiff";
import styles from "./ChannelTemplates.module.css";

export function CanvasHistory({
  canvas,
  channelId,
  profiles: queries,
  head,
  busy,
  loaded,
  refreshHead,
  retryHead,
  comparisonRef,
  retryRef,
  onUseRevision,
  initialRequest,
  initialRevision,
  readOnly = false,
}: {
  canvas: ChannelCanvas;
  channelId: string;
  profiles: ProfileQueries;
  head: RelayEvent | undefined;
  busy: boolean;
  /** `head` is loaded and the latest read of it succeeded. */
  loaded: boolean;
  readOnly?: boolean;
  refreshHead(): Promise<void>;
  /** Retries a failed head read from `retryRef`, which keeps focus. */
  retryHead(): void;
  comparisonRef?: Ref<HTMLDivElement>;
  retryRef?: Ref<HTMLButtonElement>;
  initialRequest?: Promise<CanvasHistoryPage> | undefined;
  initialRevision?: string | undefined;
  onUseRevision(revision: RelayEvent, trigger: HTMLButtonElement): void;
}) {
  useUiLanguage();

  const [page, setPage] = useState<CanvasHistoryPage>();
  const [selected, setSelected] = useState<RelayEvent>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [full, setFull] = useState(false);
  const [notice, setNotice] = useState("");
  const generation = useRef(0);
  const refreshButton = useRef<HTMLButtonElement>(null);
  const rows = useRef<HTMLDivElement>(null);
  const focusRevision = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (focusRevision.current && page) {
      rows.current
        ?.querySelector<HTMLElement>(
          `[data-revision="${focusRevision.current}"]`,
        )
        ?.focus();
      focusRevision.current = undefined;
    }
  }, [page]);
  const keys = (page?.revisions ?? [])
    .map((event) => event.pubkey)
    .sort()
    .join(":");
  const ids = useMemo(() => [...new Set(keys ? keys.split(":") : [])], [keys]);
  // History stays mounted read-only after the channel is lost. Its loaded
  // authors may be known only from that channel, so a purge while it is
  // read-only must not read them back.
  const profiles = useProfiles(queries, ids, { reloadOnPurge: !readOnly });
  const labels = publicKeyLabels(ids);
  const load = useCallback(
    async (
      cursor?: CanvasHistoryCursor,
      request?: Promise<CanvasHistoryPage>,
      revision?: string,
    ) => {
      const current = ++generation.current;
      setLoading(true);
      setError("");
      try {
        const result = await (request ?? canvas.history(channelId, cursor));
        if (current !== generation.current) return;
        setPage((previous) => ({
          ...result,
          revisions: cursor
            ? [...(previous?.revisions ?? []), ...result.revisions]
            : result.revisions,
        }));
        if (cursor)
          focusRevision.current =
            result.revisions[0]?.id ??
            rows.current?.querySelector<HTMLElement>('[aria-checked="true"]')
              ?.dataset.revision;
        if (!cursor)
          setSelected(
            (previous) =>
              result.revisions.find(
                (row) => row.id === (revision ?? previous?.id),
              ) ?? result.revisions[0],
          );
        setNotice(
          result.revisions.length
            ? uiT("{0} revisions loaded.", { p0: result.revisions.length })
            : "No more revisions.",
        );
      } catch (reason) {
        if (current === generation.current) setError(String(reason));
      } finally {
        if (current === generation.current) setLoading(false);
      }
    },
    [canvas, channelId],
  );
  useEffect(() => {
    void load(undefined, initialRequest, initialRevision);
    return () => {
      generation.current++;
    };
    // This panel is keyed by the owning channel/session and mounted lazily.
  }, [load, initialRequest, initialRevision]);
  // A head read that has failed stays failed through its retry, so Retry
  // keeps its place and focus until a read lands.
  const [headFailed, setHeadFailed] = useState(false);
  if (loaded ? headFailed : !busy && !headFailed) setHeadFailed(!loaded);
  const headContent = head?.content ?? "";
  const fullContent = (note?: string) => (
    <>
      {note && <p>{note}</p>}
      <Textarea
        aria-label={uiT("Revision Markdown")}
        variant="code"
        rows={10}
        readOnly
        value={selected?.content ?? ""}
      />
    </>
  );
  const tooLarge =
    selected &&
    new TextEncoder().encode(selected.content).length > LIVE_CANVAS_BYTES;
  return (
    <div className={styles.stack}>
      <div className={styles.actions}>
        <Button
          ref={refreshButton}
          loading={loading || busy}
          onClick={() => {
            void refreshHead();
            void load();
          }}
        >{uiT("Refresh history")}</Button>
        <span role="status">{uiShown(loading ? uiT("Loading history…") : notice)}</span>
      </div>
      {page && !page.revisions.length && <p>{uiT("No saved revisions.")}</p>}
      {page && page.revisions.length > 0 && (
        <>
          <div ref={rows} className={styles.choices}>
            <Field label={uiT("Saved revisions")}>
              <RadioGroup
                value={selected?.id ?? ""}
                disabled={busy}
                onValueChange={(id) =>
                  setSelected(page.revisions.find((row) => row.id === id))
                }
              >
                {page.revisions.map((event) => (
                  <Radio
                    key={event.id}
                    value={event.id}
                    data-revision={event.id}
                    label={
                      <>
                        <time
                          dateTime={new Date(
                            event.created_at * 1000,
                          ).toISOString()}
                        >
                          {new Date(event.created_at * 1000).toLocaleString(uiLocale())}
                        </time>
                        {event.id === head?.id ? uiT(" · Current") : ""}
                      </>
                    }
                    description={`${profiles.get(event.pubkey)?.name ?? labels.get(event.pubkey)} · ${event.id.slice(0, 8)}`}
                  />
                ))}
              </RadioGroup>
            </Field>
          </div>
          {page.next && (
            <Button
              disabled={busy}
              loading={loading}
              onClick={() => void load(page.next)}
            >{uiT("Load older")}</Button>
          )}
        </>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {uiShown(error)}
        </p>
      )}
      {selected && (
        <>
          <Checkbox
            label={uiT("Show full content")}
            checked={full}
            onCheckedChange={setFull}
          />
          <div ref={comparisonRef} tabIndex={-1}>
            {!loaded ? (
              <LoadingRegion
                pending={busy}
                label={uiT("Reading the current Canvas…")}
                feedback={
                  headFailed ? (
                    <div className={styles.actions}>
                      <p role="alert">{uiT("The current Canvas could not be read, so this version cannot be compared with it.")}</p>
                      <Button ref={retryRef} loading={busy} onClick={retryHead}>{uiT("Retry")}</Button>
                    </div>
                  ) : undefined
                }
              >
                {fullContent()}
              </LoadingRegion>
            ) : full ? (
              fullContent()
            ) : selected.id === head?.id || selected.content === headContent ? (
              <p>{uiT("Same as current version.")}</p>
            ) : (
              <CanvasDiff
                current={headContent}
                revision={selected.content}
                fallback={fullContent}
              />
            )}
          </div>
          {!selected.content && <p>{uiT("This version is empty.")}</p>}
          {tooLarge && (
            <p>{uiT("This version exceeds the ")}{LIVE_CANVAS_LIMIT}{uiT(" Canvas limit and cannot be restored here.")}</p>
          )}
          <div className={styles.actions}>
            <Button
              variant="prominent"
              disabled={
                readOnly ||
                !loaded ||
                busy ||
                loading ||
                !canvas.available ||
                selected.id === head?.id ||
                !!tooLarge
              }
              onClick={(event) => onUseRevision(selected, event.currentTarget)}
            >{uiT("Restore this version")}</Button>
          </div>
        </>
      )}
    </div>
  );
}
