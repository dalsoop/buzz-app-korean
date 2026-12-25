// New in GUJO Chat; see NOTICE-KOREAN.
import { expect, it, vi } from "vitest";
import { connectWith } from "./connect";

type State = "missing" | "outdated" | "signed-out" | "ready" | "error";

/** A harness whose install and sign-in lead to the given states. */
function harness(state: State, installed: State, signedIn: State = "ready") {
  let now = state;
  let running: "install" | "sign-in" | undefined;
  let end = Promise.resolve();
  const steps: string[] = [];
  const cancel = vi.fn();
  const run = connectWith("Claude", {
    check: async () => {},
    state: () => now,
    running: () => running,
    idle: () => end,
    install: async () => {
      now = installed;
    },
    signIn: async () => {
      now = signedIn;
    },
    cancel,
  });
  return {
    /** A step someone else started, which leads to `after`. */
    elsewhere: (step: "install" | "sign-in", after: State) => {
      let finish!: () => void;
      running = step;
      end = new Promise((resolve) => {
        finish = () => {
          running = undefined;
          now = after;
          resolve();
        };
      });
      return finish;
    },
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

it("says which step ended without a connection, and how to go on", async () => {
  await expect(
    harness("missing", "signed-out", "signed-out").connect(),
  ).rejects.toThrow(
    "The Claude sign-in wasn’t finished. Choose it again to start over.",
  );
  await expect(harness("missing", "missing").connect()).rejects.toThrow(
    "The download didn’t finish. Check your internet connection, then choose it again.",
  );
  await expect(harness("missing", "error").connect()).rejects.toThrow(
    "Claude didn’t start. Choose it again in a moment.",
  );
});

it("starts no sign-in once stopped during the download", async () => {
  const stop = new AbortController();
  const fresh = harness("missing", "signed-out", "ready");
  const connecting = fresh.connect(stop.signal);
  stop.abort();
  await expect(connecting).rejects.toThrow();
  expect(fresh.steps).not.toContain("sign-in");
  // The download itself goes on, so choosing again finds it.
  expect(fresh.cancel).not.toHaveBeenCalled();
});

it("waits for a download under way instead of calling it failed", async () => {
  const known = harness("outdated", "outdated");
  const finish = known.elsewhere("install", "ready");
  const connecting = known.connect();
  expect(known.steps).toEqual(["install"]);
  finish();
  await connecting;
  expect(known.steps).toEqual(["install"]);
});

it("replaces a sign-in left open elsewhere", async () => {
  const known = harness("signed-out", "signed-out");
  const finish = known.elsewhere("sign-in", "signed-out");
  known.cancel.mockImplementation(finish);
  await known.connect();
  expect(known.cancel).toHaveBeenCalledOnce();
  expect(known.steps).toEqual(["sign-in"]);
});

it("takes the sign-in an earlier press began as its own, and never opens a second", async () => {
  const known = harness("missing", "signed-out", "missing");
  const download = known.elsewhere("install", "signed-out");
  const stop = new AbortController();
  const connecting = known.connect(stop.signal);
  // The earlier press goes on to its sign-in as soon as the download ends.
  download();
  const finish = known.elsewhere("sign-in", "ready");
  await vi.waitFor(() => expect(known.steps).toEqual(["install", "sign-in"]));
  finish();
  // One more sign-in would end in "missing".
  await connecting;
  expect(known.cancel).not.toHaveBeenCalled();
});

it("ends a sign-in an earlier press began when the person stops", async () => {
  const known = harness("missing", "signed-out");
  const download = known.elsewhere("install", "signed-out");
  const stop = new AbortController();
  const connecting = known.connect(stop.signal);
  download();
  const finish = known.elsewhere("sign-in", "signed-out");
  known.cancel.mockImplementation(finish);
  await vi.waitFor(() => expect(known.steps).toContain("sign-in"));
  stop.abort();
  await expect(connecting).rejects.toThrow();
  expect(known.cancel).toHaveBeenCalledOnce();
});
