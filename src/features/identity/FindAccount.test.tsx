// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { FindAccount } from "./FindAccount";
afterEach(cleanup);
const nothing = () => {};
it.each([
  [false, "Find on this Mac"],
  [true, "Try again"],
])(
  "offers to check this Mac again only after that check failed (failed: %s)",
  (lookupFailed, label) => {
    render(
      <FindAccount
        legacy={false}
        busy={false}
        signingIn={false}
        // Another choice's failure doesn't relabel the Mac check.
        error="Your key could not be saved on this device."
        canFindOnMac
        lookupFailed={lookupFailed}
        onLegacy={nothing}
        onSignIn={nothing}
        onImport={nothing}
        onBack={nothing}
      />,
    );
    // The page's main button is the way its first row describes: this Mac,
    // then the person's own key, and Block's hosted account last.
    const labels = screen
      .getAllByRole("button")
      .map((button) => button.textContent ?? "");
    expect(labels.at(-1)).toBe(label);
    const at = (start: string) =>
      labels.findIndex((text) => text.startsWith(start));
    expect(at("Find my GUJO Chat identity on this Mac")).toBe(0);
    expect(at("Use my private key")).toBe(1);
    expect(at("Sign in with Builderlab")).toBe(2);
  },
);
