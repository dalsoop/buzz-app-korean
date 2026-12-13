import { invoke } from "@tauri-apps/api/core";
import { useEffect } from "react";

/** Release the native first-launch hold without resizing or taking focus. */
export function useWelcomeWindow(welcome: boolean) {
  useEffect(() => {
    const root = document.documentElement;
    if (!welcome || root.dataset.welcomeIntro !== "pending") return;
    delete root.dataset.welcomeIntro;
    try {
      localStorage.setItem("buzz-mac-welcome-intro.v1", "seen");
    } catch {
      // Storage may have become unavailable since the parser's first check.
    }
    void invoke("plugin:window|show", { label: "main" }).catch(() => {});
  }, [welcome]);
}
