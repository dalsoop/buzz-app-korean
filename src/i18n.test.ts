// @vitest-environment jsdom
// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  i18n,
  LANGUAGE_STORAGE_KEY,
  readLanguagePreference,
  readStoredLanguagePreference,
  resolveAppLanguage,
  resolveSystemAppLanguage,
  setAppLanguage,
  writeLanguagePreference,
} from "./i18n";
import koV1 from "./locales/ko.v1.json";
import { uiT } from "./shared/i18n/uiTranslation";

afterEach(async () => {
  await setAppLanguage("en");
  localStorage.clear();
});

describe("language resolution", () => {
  it("starts the packaged app in Korean without overriding a saved choice", () => {
    vi.stubEnv("VITE_BUZZ_DEFAULT_LANGUAGE", "ko");
    try {
      expect(
        resolveAppLanguage(readStoredLanguagePreference(), ["fr-FR"]),
      ).toBe("ko");
      writeLanguagePreference(localStorage, "en");
      expect(
        resolveAppLanguage(readStoredLanguagePreference(), ["ko-KR"]),
      ).toBe("en");
      writeLanguagePreference(localStorage, "system");
      expect(
        resolveAppLanguage(readStoredLanguagePreference(), ["en-US"]),
      ).toBe("en");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("resolves Korean system locales to ko", () => {
    expect(resolveSystemAppLanguage(["ko"])).toBe("ko");
    expect(resolveSystemAppLanguage(["ko-KR"])).toBe("ko");
    expect(resolveSystemAppLanguage(["ko_KR"])).toBe("ko");
    expect(resolveSystemAppLanguage(["ja-JP", "ko-KR"])).toBe("ko");
  });

  it("resolves English and unknown locales to en", () => {
    expect(resolveSystemAppLanguage(["en-US"])).toBe("en");
    expect(resolveSystemAppLanguage(["fr-FR"])).toBe("en");
    expect(resolveSystemAppLanguage([])).toBe("en");
  });

  it("honors explicit preferences over system locale", () => {
    expect(resolveAppLanguage("ko", ["en-US"])).toBe("ko");
    expect(resolveAppLanguage("en", ["ko-KR"])).toBe("en");
    expect(resolveAppLanguage("system", ["ko-KR"])).toBe("ko");
  });

  it("reads and writes language preference safely", () => {
    expect(readLanguagePreference(localStorage, "ko")).toBe("ko");
    expect(writeLanguagePreference(localStorage, "ko")).toBe(true);
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("ko");
    expect(readLanguagePreference(localStorage, "system")).toBe("ko");
  });
});

describe("i18n and Korean UI catalog", () => {
  it("switches languages live and translates archived + v1.0.14 strings", async () => {
    await setAppLanguage("ko");
    expect(i18n.resolvedLanguage).toBe("ko");
    expect(document.documentElement.lang).toBe("ko");
    expect(i18n.t("settings.language.label")).toBe("언어");

    // Archived catalog entry
    expect(uiT("Appearance")).toBe("모양");
    // Newly added v1.0.14 catalog entry
    expect(uiT("Interface size")).toBe("인터페이스 크기");
    expect(uiT("Search GUJO Chat")).toBe("GUJO Chat 검색");
    // Sidebar, shell, and onboarding polish
    expect(uiT("Hide sidebar")).toBe("사이드바 숨기기");
    expect(uiT("Show sidebar")).toBe("사이드바 보이기");
    expect(uiT("More actions for {0}", { p0: "플러그인" })).toBe(
      "플러그인 추가 작업",
    );
    expect(uiT("New chat in {0}", { p0: "즐겨찾기" })).toBe(
      "즐겨찾기에서 새 채팅",
    );
    expect(uiT("New options in {0}", { p0: "즐겨찾기" })).toBe(
      "즐겨찾기 새 항목 옵션",
    );
    expect(uiT("Community switcher: {0}", { p0: "Sample" })).toBe(
      "커뮤니티 전환: Sample",
    );
    expect(uiT("Switch to {0}", { p0: "Sample" })).toBe("Sample(으)로 전환");
    expect(uiT("I’m new to GUJO Chat")).toBe("GUJO Chat이 처음입니다");
    expect(uiT("I’ve used GUJO Chat before")).toBe(
      "이전에 GUJO Chat을 사용해 봤습니다",
    );
    expect(uiT("Join with an invite link")).toBe("초대 링크로 참여");
    // Parameterized entry without double-parsing user input
    expect(uiT("Join {0} to send messages", { p0: "#general {{p0}}" })).toBe(
      "메시지를 보내려면 #general {{p0}}에 참여하세요",
    );

    await setAppLanguage("en");
    expect(i18n.resolvedLanguage).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    expect(uiT("Interface size")).toBe("Interface size");
  });

  it("contains no English em dashes in v1.0.14 Korean copy", () => {
    for (const [source, korean] of Object.entries(koV1)) {
      expect(
        korean,
        `em dash found in translation for "${source}"`,
      ).not.toContain("—");
    }
  });
});
