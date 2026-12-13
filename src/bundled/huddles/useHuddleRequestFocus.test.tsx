// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { i18n } from "../../i18n";
import { uiT } from "../../shared/i18n/uiTranslation";
import { useHuddleRequestFocus } from "./useHuddleRequestFocus";

afterEach(cleanup);
function Request({
  shown,
  error,
  initial = false,
}: {
  shown: boolean;
  error?: string;
  initial?: boolean;
}) {
  const focus = useHuddleRequestFocus(false, error, initial);
  return (
    <>
      <button type="button" aria-label={uiT("Search GUJO Chat")}>
        Search
      </button>
      <textarea aria-label="Message" />
      {shown && (
        <section ref={focus.requestRef}>
          <button type="button" data-huddle-join="">
            Join
          </button>
          <button type="button" ref={focus.cancel}>
            Cancel
          </button>
        </section>
      )}
    </>
  );
}
it.each(["owned", "before", "after"])(
  "preserves retry focus ownership when focus moves %s teardown",
  (when) => {
    const view = render(<Request shown />);
    const editor = screen.getByRole("textbox");
    screen.getByRole("button", { name: "Cancel" }).focus();
    if (when === "before") editor.focus();
    view.rerender(<Request shown={false} />);
    if (when === "after") editor.focus();
    view.rerender(<Request shown error="Admission failed" />);
    expect(
      when === "owned" ? screen.getByRole("button", { name: "Join" }) : editor,
    ).toHaveFocus();
  },
);
it("returns focus to Search after cancellation in Korean", async () => {
  const original = i18n.resolvedLanguage;
  try {
    await i18n.changeLanguage("ko");
    const view = render(<Request shown />);
    screen.getByRole("button", { name: "Cancel" }).focus();
    view.rerender(<Request shown={false} />);
    expect(
      screen.getByRole("button", { name: "GUJO Chat 검색" }),
    ).toHaveFocus();
  } finally {
    await i18n.changeLanguage(original);
  }
});
it("gives a newly opened retry companion an initial Join target", () => {
  render(<Request shown error="Admission failed" initial />);
  expect(screen.getByRole("button", { name: "Join" })).toHaveFocus();
});
