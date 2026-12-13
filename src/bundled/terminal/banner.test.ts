// @vitest-environment jsdom
// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createSplash } from "./splash";

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

it("waits for a visible terminal, returns focus on click and dismisses only once", () => {
  vi.useFakeTimers();
  const host = document.createElement("div");
  const input = document.createElement("textarea");
  host.append(input);
  const splash = createSplash(host, () => input.focus());
  document.body.append(host);
  splash.show();
  expect(screen.queryByAltText("GUJO")).toBeNull();
  Object.defineProperties(host, {
    clientWidth: { value: 280 },
    clientHeight: { value: 78 },
  });
  splash.show();
  const mark = screen.getByAltText("GUJO");
  fireEvent.pointerDown(mark);
  expect(input).toHaveFocus();
  expect(input).toHaveValue("");
  vi.advanceTimersByTime(2999);
  expect(mark).toBeVisible();
  vi.advanceTimersByTime(1);
  expect(mark).not.toBeInTheDocument();
  splash.show();
  expect(screen.queryByAltText("GUJO")).toBeNull();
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
  expect(screen.queryByAltText("GUJO")).toBeNull();
});
