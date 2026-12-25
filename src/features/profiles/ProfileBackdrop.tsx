// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import type { ReactNode } from "react";
import { loadableSource, useOutsideAsks } from "../../shared/outside-media";
import styles from "./ProfileHero.module.css";

/** Decorative artwork; callers resolve images through their existing media owner. */
export function ProfileBackdrop({
  src,
  children,
  panelArtwork,
}: {
  src: string | null | undefined;
  children?: ReactNode;
  panelArtwork?: boolean;
}) {
  useOutsideAsks();
  const source = src ? loadableSource(src) : undefined;
  if (!source) return null;
  return (
    <div
      className={styles.avatarBackdrop}
      data-panel-artwork={panelArtwork ? "" : undefined}
      aria-hidden="true"
    >
      <div
        className={styles.avatarBackdropImage}
        style={
          children
            ? undefined
            : { backgroundImage: `url(${JSON.stringify(source)})` }
        }
      >
        {children}
      </div>
    </div>
  );
}
