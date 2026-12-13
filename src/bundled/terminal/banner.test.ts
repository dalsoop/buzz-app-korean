// @vitest-environment jsdom
// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { afterEach, expect, it, vi } from "vitest";
import { createSplash } from "./splash";

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

it("waits for a visible terminal, returns focus on click and dismisses only once", () => {
  vi.useFakeTimers();
  const host = document.createElement("div");
  const focus = vi.fn();
  const splash = createSplash(host, focus);
  document.body.append(host);
  splash.show();
  expect(host.childElementCount).toBe(0);
  Object.defineProperties(host, {
    clientWidth: { value: 280 },
    clientHeight: { value: 78 },
  });
  splash.show();
  const mark = host.querySelector("img");
  expect(mark?.alt).toBe("GUJO");
  const pointer = new Event("pointerdown", { bubbles: true, cancelable: true });
  mark?.dispatchEvent(pointer);
  expect(pointer.defaultPrevented).toBe(true);
  expect(focus).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(2999);
  expect(mark?.isConnected).toBe(true);
  vi.advanceTimersByTime(1);
  expect(mark?.isConnected).toBe(false);
  splash.show();
  expect(host.childElementCount).toBe(0);
});

it("keeps a terminal clear after typing before the first output", () => {
  const host = document.createElement("div");
  document.body.append(host);
  Object.defineProperties(host, {
    clientWidth: { value: 360 },
    clientHeight: { value: 180 },
  });
  const splash = createSplash(host, vi.fn());
  splash.dismiss();
  splash.show();
  expect(host.childElementCount).toBe(0);
});
