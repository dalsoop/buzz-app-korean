// New in GUJO Chat; see NOTICE-KOREAN.
// A harness's download and sign-in as one press, for the first-agent page.
import { uiT } from "../../shared/i18n/uiTranslation";
import type { AgentProviderConnect } from "./service";

type State = "missing" | "outdated" | "signed-out" | "ready" | "error";

/** Runs only what is still lacking, in order. `account` names what the person
 * signs in to when a step ended without it. */
export function connectWith(
  account: string,
  setup: {
    check(): Promise<unknown>;
    state(): State | undefined;
    install(): Promise<unknown>;
    signIn(): Promise<unknown>;
    cancel(): unknown;
  },
): AgentProviderConnect["run"] {
  return async (onStep, signal) => {
    const cancel = () => void setup.cancel();
    const lacksCopy = () =>
      setup.state() === "missing" || setup.state() === "outdated";
    signal.addEventListener("abort", cancel, { once: true });
    try {
      await setup.check();
      signal.throwIfAborted();
      if (lacksCopy()) {
        onStep("install");
        await setup.install();
        signal.throwIfAborted();
        if (lacksCopy())
          throw new Error(
            uiT(
              "The download didn’t finish. Check your internet connection, then choose it again.",
            ),
          );
      }
      if (setup.state() === "signed-out") {
        onStep("sign-in");
        await setup.signIn();
        signal.throwIfAborted();
        if (setup.state() === "signed-out")
          throw new Error(
            uiT(
              "The {0} sign-in wasn’t finished. Choose it again to start over.",
              { p0: account },
            ),
          );
      }
      if (setup.state() !== "ready")
        throw new Error(
          uiT("{0} didn’t start. Choose it again in a moment.", {
            p0: account,
          }),
        );
    } finally {
      signal.removeEventListener("abort", cancel);
    }
  };
}
