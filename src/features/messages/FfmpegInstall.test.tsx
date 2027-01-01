// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// @vitest-environment jsdom
import { File } from "node:buffer";
import { invoke } from "@tauri-apps/api/core";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { i18n } from "../../i18n";
import { FfmpegInstall } from "./FfmpegInstall";

vi.mock("@tauri-apps/api/core", async (original) => ({
  ...(await original<typeof import("@tauri-apps/api/core")>()),
  isTauri: () => true,
  invoke: vi.fn(),
}));

afterEach(cleanup);

it("requests repair before retrying a recording when FFmpeg cannot start", async () => {
  vi.mocked(invoke).mockResolvedValueOnce(undefined);
  const retry = vi.fn();
  render(
    <FfmpegInstall
      file={new File(["voice"], "note.wav") as unknown as globalThis.File}
      disabled={false}
      repair
      retry={retry}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Repair for note.wav" }));
  await waitFor(() => expect(retry).toHaveBeenCalledOnce());
  expect(invoke).toHaveBeenCalledWith("install_ffmpeg", {
    repair: true,
    requireVersion8: false,
  });
});

it.each(["replaced", "dismissed"])(
  "skips the abandoned upload when the card is %s during installation",
  async (action) => {
    let finish!: () => void;
    vi.mocked(invoke).mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const retry = vi.fn();
    const card = (name: string) => (
      <FfmpegInstall
        file={new File(["photo"], name) as unknown as globalThis.File}
        disabled={false}
        retry={retry}
      />
    );
    const view = render(card("first.heic"));
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(finish).toBeDefined());
    if (action === "replaced") view.rerender(card("second.heic"));
    else view.unmount();
    await act(async () => finish());
    expect(retry).not.toHaveBeenCalled();
  },
);

it.each([
  ["clip.mkv", "MacIntel"],
  ["photo.heic", "Win32"],
  ["clip.mkv", "Linux x86_64"],
  ["photo.heic", "Linux x86_64"],
])("asks for FFmpeg in Korean for %s on %s", async (name, platform) => {
  const language = i18n.resolvedLanguage;
  vi.spyOn(navigator, "platform", "get").mockReturnValue(platform);
  await i18n.changeLanguage("ko");
  // Only names stay as they are written.
  const english = (text = "") =>
    text.replace(name, "").replace(/GUJO Chat|FFmpeg|Homebrew|Mac|JPEG/g, "");
  try {
    render(
      <FfmpegInstall
        file={new File(["media"], name) as unknown as globalThis.File}
        disabled={false}
        retry={() => {}}
      />,
    );
    const button = screen.getByRole("button");
    const card = button.parentElement;
    expect(card?.textContent).toContain("FFmpeg");
    expect(english(card?.textContent)).not.toMatch(/[a-z]/i);
    expect(english(button.getAttribute("aria-label") ?? "")).not.toMatch(
      /[a-z]/i,
    );
    if (platform.startsWith("Linux")) return;
    for (const failure of [
      "Automatic installation requires Homebrew on this Mac.",
      new Error("ipc"),
    ]) {
      vi.mocked(invoke).mockRejectedValueOnce(failure);
      const before = card?.textContent;
      fireEvent.click(button);
      await waitFor(() => expect(card?.textContent).not.toBe(before));
      expect(english(card?.textContent)).not.toMatch(/[a-z]/i);
    }
  } finally {
    await i18n.changeLanguage(language);
    vi.restoreAllMocks();
  }
});
