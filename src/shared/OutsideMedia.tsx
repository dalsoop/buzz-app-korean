// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import {
  type CSSProperties,
  type RefCallback,
  useCallback,
  useLayoutEffect,
  useRef,
} from "react";
import { GlobeIcon, ImageIcon, PlayIcon } from "./design-system/icons/index";
import { uiMessage, uiT, useUiLanguage } from "./i18n/uiTranslation";
import styles from "./OutsideMedia.module.css";
import { askForOutside } from "./outside-media";

const kinds = {
  picture: { label: "Show picture from {0}", Icon: ImageIcon },
  video: { label: "Show video from {0}", Icon: PlayIcon },
  preview: { label: "Show preview from {0}", Icon: GlobeIcon },
} as const;

const focusable =
  "a[href], button:not([disabled]), [tabindex]:not([tabindex='-1'])";

/** Longer names lose their start: the end says whose server it is. */
const LONGEST_HOST = 60;

/** Stands where an item from an outside server will, until the reader asks for
 * it. The owner gives it the item's own geometry through `className` and
 * `style`, and draws the item once `outside-media` lets its source through. */
export function OutsideMedia({
  address,
  host,
  kind,
  className = "",
  style,
  ref,
}: {
  /** What the click asks for. */
  address: string;
  host: string;
  kind: keyof typeof kinds | "inline";
  className?: string | undefined;
  style?: CSSProperties | undefined;
  ref?: RefCallback<HTMLElement> | undefined;
}) {
  useUiLanguage();

  const button = useRef<HTMLButtonElement>(null);
  const clicked = useRef(false);
  const attach = useCallback(
    (node: HTMLButtonElement) => {
      button.current = node;
      const release = ref?.(node);
      return () => {
        button.current = null;
        if (typeof release === "function") release();
        else ref?.(null);
      };
    },
    [ref],
  );
  // The item takes this button's place, and its keyboard focus with it.
  // Layout cleanup runs while the button is still attached.
  useLayoutEffect(() => {
    const node = button.current;
    const parent = node?.parentElement;
    return () => {
      if (!clicked.current || !node || !parent) return;
      const page = node.ownerDocument;
      if (page.activeElement !== node) return;
      const place = [...parent.children].indexOf(node);
      requestAnimationFrame(() => {
        if (page.activeElement && page.activeElement !== page.body) return;
        const item = parent.children[place];
        const target = item?.matches(focusable)
          ? item
          : item?.querySelector(focusable);
        if (target instanceof HTMLElement)
          target.focus({ preventScroll: true });
      });
    };
  }, []);
  const { label, Icon } = kinds[kind === "inline" ? "picture" : kind];
  const shown =
    host.length > LONGEST_HOST ? `…${host.slice(1 - LONGEST_HOST)}` : host;
  return (
    <button
      ref={attach}
      type="button"
      className={`${styles.outside} ${className}`}
      data-kind={kind}
      style={style}
      title={uiT(
        kind === "preview"
          ? "This loads only when you click. {0} and the servers its page leads to then see your network address."
          : "This loads only when you click. {0} then sees your network address.",
        { p0: host },
      )}
      onClick={() => {
        clicked.current = true;
        askForOutside(address);
      }}
    >
      <span className={styles.content}>
        <Icon size={kind === "inline" ? 16 : 24} aria-hidden />
        <span className={styles.label}>
          {uiMessage(label, {
            p0: (
              <bdi className={styles.host} dir="ltr">
                {shown}
              </bdi>
            ),
          })}
        </span>
      </span>
    </button>
  );
}
