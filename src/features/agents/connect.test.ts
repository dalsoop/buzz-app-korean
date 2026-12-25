// New in GUJO Chat; see NOTICE-KOREAN.
import { expect, it, vi } from "vitest";
import { connectWith } from "./connect";

type State = "missing" | "outdated" | "signed-out" | "ready" | "error";

/** A harness whose install and sign-in lead to the given states. */
function harness(state: State, installed: State, signedIn?: State) {
  let now = state;
  const steps: string[] = [];
  const cancel = vi.fn();
  const run = connectWith({
    check: async () => {},
    state: () => now,
    install: async () => {
      now = installed;
    },
    signIn:
      signedIn &&
      (async () => {
        now = signedIn;
      }),
    cancel,
    reason: () => "The last line",
  });
  return {
    steps,
    cancel,
    connect: (signal = new AbortController().signal) =>
      run((step) => steps.push(step), signal),
  };
}

it("downloads, then signs in", async () => {
  const fresh = harness("missing", "signed-out", "ready");
  await fresh.connect();
  expect(fresh.steps).toEqual(["install", "sign-in"]);
});

it("asks for no sign-in when the person's own is found", async () => {
  const known = harness("missing", "ready", "ready");
  await known.connect();
  expect(known.steps).toEqual(["install"]);
});

it("rejects with the reason when it still can't run", async () => {
  await expect(harness("missing", "signed-out").connect()).rejects.toThrow(
    "The last line",
  );
  await expect(harness("missing", "missing").connect()).rejects.toThrow(
    "The last line",
  );
});

it("starts no sign-in once stopped during the download", async () => {
  const stop = new AbortController();
  const fresh = harness("missing", "signed-out", "ready");
  const connecting = fresh.connect(stop.signal);
  stop.abort();
  await expect(connecting).rejects.toThrow();
  expect(fresh.steps).not.toContain("sign-in");
  expect(fresh.cancel).toHaveBeenCalled();
});
