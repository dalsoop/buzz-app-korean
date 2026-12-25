// New in GUJO Chat; see NOTICE-KOREAN.
// A harness's download and sign-in as one press, for the first-agent page.
import { uiT } from "../../shared/i18n/uiTranslation";
import type { AgentProviderConnect } from "./service";

type State = "missing" | "outdated" | "signed-out" | "ready" | "error";

/** Runs only what is still lacking, in order. `account` names what the person
 * signs in to when a step ended without it. A download goes on when the person
 * stops or leaves; only a sign-in of this press is ended. */
export function connectWith(
  account: string,
  setup: {
    check(): Promise<unknown>;
    state(): State | undefined;
    /** The step under way, whoever started it, and its end. */
    running(): string | undefined;
    idle(): Promise<unknown>;
    install(): Promise<unknown>;
    signIn(): Promise<unknown>;
    cancel(): unknown;
  },
): AgentProviderConnect["run"] {
  return async (onStep, signal) => {
    let signingIn = false;
    const cancel = () => {
      if (signingIn) void setup.cancel();
    };
    const lacksCopy = () =>
      setup.state() === "missing" || setup.state() === "outdated";
    /** Runs one step once none is under way, such as an automatic update. */
    const perform = async (
      step: "install" | "sign-in",
      run: () => Promise<unknown>,
    ) => {
      onStep(step);
      await setup.idle();
      signal.throwIfAborted();
      signingIn = step === "sign-in";
      await run();
      signal.throwIfAborted();
    };
    signal.addEventListener("abort", cancel, { once: true });
    try {
      const running = setup.running();
      if (running === "install") onStep("install");
      // A sign-in left open elsewhere would hold this one up.
      else if (running) void setup.cancel();
      await setup.idle();
      await setup.check();
      signal.throwIfAborted();
      if (lacksCopy()) {
        await perform("install", setup.install);
        if (lacksCopy())
          throw new Error(
            uiT(
              "The download didn’t finish. Check your internet connection, then choose it again.",
            ),
          );
      }
      if (setup.state() === "signed-out") {
        await perform("sign-in", setup.signIn);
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
