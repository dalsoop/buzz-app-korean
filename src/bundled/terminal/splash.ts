// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import styles from "./Terminal.module.css";

/** Show the unmodified wordmark once without interrupting terminal output. */
export function createSplash(element: HTMLElement, focus: () => void) {
  const source = () =>
    document.documentElement.dataset.colorMode === "dark"
      ? "/gujo-logo-on-dark.png"
      : "/gujo-logo-light.png";
  let consumed = false;
  let overlay: HTMLDivElement | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const dismiss = () => {
    consumed = true;
    clearTimeout(timer);
    overlay?.remove();
    overlay = undefined;
  };
  return {
    show() {
      if (
        consumed ||
        !element.isConnected ||
        !element.clientWidth ||
        !element.clientHeight
      )
        return;
      consumed = true;
      overlay = document.createElement("div");
      overlay.className = styles.splash ?? "";
      overlay.dataset.terminalSplash = "";
      overlay.setAttribute("aria-hidden", "true");
      const mark = document.createElement("img");
      mark.className = styles.splashArt ?? "";
      mark.alt = "GUJO";
      mark.draggable = false;
      mark.src = source();
      overlay.append(mark);
      overlay.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        event.stopPropagation();
        focus();
      });
      element.append(overlay);
      timer = setTimeout(dismiss, 3000);
    },
    layout() {
      const mark = overlay?.querySelector("img");
      if (!mark) return;
      const src = source();
      if (mark.getAttribute("src") !== src) mark.src = src;
    },
    dismiss,
  };
}
