// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { i18n } from "../../i18n";
import { FocusBanner, FocusDialog, focusUntilLabel } from "./FocusDialog";
import { createPreferences } from "./preferences";
import { createFocus } from "./state";

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

it("starts Focus for the chosen duration and offers End while it is on", async () => {
  const user = userEvent.setup();
  const focus = createFocus();
  const onOpenChange = vi.fn();
  const dialog = (
    <FocusDialog
      open
      onOpenChange={onOpenChange}
      focus={focus}
      preferences={createPreferences()}
    />
  );
  const view = render(dialog);
  await user.click(screen.getByRole("button", { name: "Duration: 1 hour" }));
  await user.click(
    await screen.findByRole("menuitemradio", { name: "30 minutes" }),
  );
  // Hold the clock so the deadline is exact.
  const now = Date.now();
  vi.spyOn(Date, "now").mockReturnValue(now);
  await user.click(screen.getByRole("button", { name: "Start focus" }));
  expect(focus.snapshot().until).toBe(Math.floor(now / 1000) + 1800);
  expect(onOpenChange).toHaveBeenLastCalledWith(false);
  view.rerender(dialog);
  expect(screen.getByText(/^Focusing until/)).toHaveTextContent(
    /^Focusing until \S+/,
  );
  expect(screen.queryByText(/Only Solo chats show/)).toBeNull();
  await user.click(screen.getByRole("button", { name: "End focus" }));
  expect(focus.snapshot().until).toBeUndefined();
  focus.dispose();
});

it("translates an open Focus dialog and keeps the selected duration when switching languages", async () => {
  const user = userEvent.setup();
  const focus = createFocus();
  const preferences = createPreferences();
  const original = i18n.resolvedLanguage;
  const view = render(
    <FocusDialog
      open
      onOpenChange={() => {}}
      focus={focus}
      preferences={preferences}
    />,
  );
  try {
    expect(screen.getByRole("button", { name: "Close Focus" })).toBeVisible();
    await act(() => i18n.changeLanguage("ko"));
    expect(
      screen.getByRole("button", { name: "집중 모드 닫기" }),
    ).toBeVisible();
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
      "집중 모드가 끝날 때까지 솔로 채팅만 표시되고 알림도 솔로 채팅에서만 옵니다.",
    );
    await user.click(screen.getByRole("button", { name: "유지 기간: 1시간" }));
    for (const name of ["30분", "1시간", "2시간", "오늘 자정까지"]) {
      expect(await screen.findByRole("menuitemradio", { name })).toBeVisible();
    }
    await user.click(
      screen.getByRole("menuitemradio", { name: "사용자 지정" }),
    );
    expect(
      screen.getByRole("button", { name: "유지 기간: 사용자 지정" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /^집중 모드 종료 날짜:/ }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /^집중 모드 종료 시간:/ }),
    ).toBeVisible();
    await act(() => i18n.changeLanguage("en"));
    expect(
      screen.getByRole("button", { name: "Duration: Custom" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /^Focus end time:/ }),
    ).toBeVisible();
  } finally {
    view.unmount();
    await i18n.changeLanguage(original);
    focus.dispose();
    preferences.dispose();
  }
});

it("announces the same deadline in the Korean dialog and banner and ends Focus from the banner", async () => {
  const user = userEvent.setup();
  const focus = createFocus();
  const preferences = createPreferences();
  const original = i18n.resolvedLanguage;
  const until = Math.floor(Date.now() / 1000) + 3600;
  focus.start(until);
  try {
    await i18n.changeLanguage("ko");
    const view = render(
      <FocusDialog
        open
        onOpenChange={() => {}}
        focus={focus}
        preferences={preferences}
      />,
    );
    const deadline = `집중 모드 종료 예정: ${focusUntilLabel(until)}`;
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(deadline);
    view.rerender(<FocusBanner focus={focus} />);
    expect(screen.getByText(deadline)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "종료" }));
    expect(focus.snapshot().until).toBeUndefined();
    expect(screen.queryByText(deadline)).toBeNull();
  } finally {
    cleanup();
    await i18n.changeLanguage(original);
    focus.dispose();
    preferences.dispose();
  }
});

it("rejects a custom end time that has already passed", async () => {
  const user = userEvent.setup();
  const focus = createFocus();
  render(
    <FocusDialog
      open
      onOpenChange={() => {}}
      focus={focus}
      preferences={createPreferences()}
    />,
  );
  await user.click(screen.getByRole("button", { name: "Duration: 1 hour" }));
  await user.click(
    await screen.findByRole("menuitemradio", { name: "Custom" }),
  );
  expect(screen.getByRole("button", { name: /^Focus end time/ })).toBeVisible();
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 86_400_000);
  await user.click(screen.getByRole("button", { name: "Start focus" }));
  expect(screen.getByRole("alert")).toHaveTextContent("future");
  expect(focus.snapshot().until).toBeUndefined();
  focus.dispose();
});

it("starts from the length in Settings without changing it", async () => {
  const user = userEvent.setup();
  const preferences = createPreferences();
  preferences.set({ length: "7200" });
  const focus = createFocus();
  render(
    <FocusDialog
      open
      onOpenChange={() => {}}
      focus={focus}
      preferences={preferences}
    />,
  );
  await user.click(screen.getByRole("button", { name: "Duration: 2 hours" }));
  await user.click(
    await screen.findByRole("menuitemradio", { name: "30 minutes" }),
  );
  await user.click(screen.getByRole("button", { name: "Start focus" }));
  expect(preferences.snapshot().length).toBe("7200");
  focus.dispose();
});
