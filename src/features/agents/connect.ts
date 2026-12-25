// New in GUJO Chat; see NOTICE-KOREAN.
// A harness's download and sign-in as one press, for the first-agent page.
import { uiT } from "../../shared/i18n/uiTranslation";
import type { AgentProviderConnect } from "./service";

type State = "missing" | "outdated" | "signed-out" | "ready" | "error";

/** Runs only what is still lacking, in order. */
export function connectWith(setup: {
  check(): Promise<unknown>;
  state(): State | undefined;
  install(): Promise<unknown>;
  signIn?: (() => Promise<unknown>) | undefined;
  cancel(): unknown;
  /** Why it still isn't ready. */
  reason(): string | undefined;
}): AgentProviderConnect["run"] {
  return async (onStep, signal) => {
    const cancel = () => void setup.cancel();
    signal.addEventListener("abort", cancel, { once: true });
    try {
      await setup.check();
      signal.throwIfAborted();
      if (setup.state() === "missing" || setup.state() === "outdated") {
        onStep("install");
        await setup.install();
        signal.throwIfAborted();
      }
      if (setup.state() === "signed-out" && setup.signIn) {
        onStep("sign-in");
        await setup.signIn();
        signal.throwIfAborted();
      }
      if (setup.state() !== "ready")
        throw new Error(setup.reason() ?? uiT("It couldn’t be connected."));
    } finally {
      signal.removeEventListener("abort", cancel);
    }
  };
}

/** The last line a setup step showed. */
export const lastLine = (output: string) =>
  output.trim().split("\n").at(-1)?.trim() || undefined;
