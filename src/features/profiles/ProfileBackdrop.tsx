// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import type { ReactNode } from "react";
import { loadableSource, useOutsideAsks } from "../../shared/outside-media";
import {
  StillFrame,
  useStillFrame,
} from "../../shared/design-system/ui/StillFrame";
import styles from "./ProfileHero.module.css";

/** Decorative artwork; callers resolve images through their existing media owner. */
export function ProfileBackdrop({
  src,
  children,
  panelArtwork,
  animation,
}: {
  src: string | null | undefined;
  children?: ReactNode;
  panelArtwork?: boolean;
  /** One decoded play of an animated picture, shown in place of `src`;
   * `ending` crossfades back to `src`. */
  animation?: { src: string; ending: boolean } | undefined;
}) {
  useOutsideAsks();
  const source = src ? loadableSource(src) : undefined;
  const stillFrame = useStillFrame(source);
  if (!source) return null;
  return (
    <div
      className={styles.avatarBackdrop}
      data-panel-artwork={panelArtwork ? "" : undefined}
      aria-hidden="true"
    >
      <div
        className={styles.avatarBackdropImage}
        // Pack portraits drawn as children stay; only a still picture hides.
        data-under-play={
          animation && !children
            ? animation.ending
              ? "ending"
              : "playing"
            : undefined
        }
        style={
          children || stillFrame
            ? undefined
            : { backgroundImage: `url(${JSON.stringify(source)})` }
        }
      >
        {children ??
          (stillFrame && source && (
            <StillFrame key={source} src={source} loading="eager" />
          ))}
      </div>
      {animation && !children && (
        <div
          key={animation.src}
          className={`${styles.avatarBackdropImage} ${styles.avatarBackdropPlay}`}
          data-ending={animation.ending || undefined}
          style={{ backgroundImage: `url(${JSON.stringify(animation.src)})` }}
        />
      )}
    </div>
  );
}
