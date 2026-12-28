// Added by dalsoop for GUJO Chat; see NOTICE-KOREAN.
// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { i18n } from "../i18n";
import { uiLocale } from "../shared/i18n/uiLocale";
import { pluginDescription, pluginName } from "./plugin-name";
import type { PluginInfo } from "./types";

const manifests = Object.entries(
  import.meta.glob<PluginInfo["manifest"]>("../bundled/*/manifest.json", {
    eager: true,
    import: "default",
  }),
);
afterEach(() => i18n.changeLanguage("en"));

it("says in Korean what each plugin of ours does, and leaves others' words alone", async () => {
  await i18n.changeLanguage("ko");
  expect(manifests.length).toBeGreaterThan(40);
  const english = manifests
    .filter(
      ([, manifest]) =>
        manifest.description &&
        !/[가-힣]/.test(
          pluginDescription({ manifest, source: "bundled" }) ?? "",
        ),
    )
    .map(([path]) => path);
  expect(english).toEqual([]);
  const [, manifest] = manifests[0] ?? [];
  if (!manifest) throw new Error("no manifest");
  expect(pluginName({ manifest, source: "external" })).toBe(manifest.name);
  expect(pluginDescription({ manifest, source: "external" })).toBe(
    manifest.description,
  );
});

it("writes dates in the app's language on a Mac of another language", async () => {
  await i18n.changeLanguage("ko");
  expect(
    new Date(2026, 11, 25).toLocaleDateString(uiLocale(), {
      month: "long",
      day: "numeric",
    }),
  ).toBe("12월 25일");
});
