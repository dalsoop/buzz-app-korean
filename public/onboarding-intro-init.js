// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// On first run, wait for the first usable screen. Keep the native fallback below.
(() => {
  const native = window.__TAURI_INTERNALS__;
  if (!native || !/Mac/i.test(navigator.platform)) return;
  const show = () => {
    void native.invoke("plugin:window|show", { label: "main" }).catch(() => {});
  };
  try {
    if (
      !localStorage.getItem("buzz-mac-welcome-intro.v1") &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      document.documentElement.dataset.welcomeIntro = "pending";
      // A failed bootstrap must still expose the normal launch/error surface.
      setTimeout(() => {
        if (document.documentElement.dataset.welcomeIntro === "pending") {
          delete document.documentElement.dataset.welcomeIntro;
          show();
        }
      }, 8000);
      return;
    }
  } catch {
    // Without persistence, skip the one-time effect.
  }
  show();
})();
