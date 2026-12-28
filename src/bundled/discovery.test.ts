// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { expect, it } from "vitest";
import { bundledPlugins } from ".";

it("keeps built-in conversation features out of the optional catalog", () => {
  const ids = bundledPlugins.map(({ manifest }) => manifest.id);
  expect(ids).not.toContain("buzz.emoji");
  expect(ids).not.toContain("buzz.mentions");
});

it("shares every bundled discovery tag between at least two plugins", () => {
  const plugins = new Map<string, string[]>();
  for (const { manifest } of bundledPlugins)
    for (const tag of manifest.discovery?.tags ?? [])
      plugins.set(tag, [...(plugins.get(tag) ?? []), manifest.id]);
  expect(plugins.size).toBeGreaterThan(0);
  for (const [tag, ids] of plugins) expect(ids.length, tag).toBeGreaterThan(1);
});

it("lists Claude before Codex, as its sign-in now needs no key", () => {
  const ids = bundledPlugins.map(({ manifest }) => manifest.id);
  expect(ids.indexOf("buzz.claude-code")).toBeGreaterThanOrEqual(0);
  expect(ids.indexOf("buzz.claude-code")).toBeLessThan(
    ids.indexOf("buzz.codex"),
  );
});
