// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { expect, it } from "vitest";
import { bundledPlugins } from ".";

it("keeps built-in conversation features out of the optional catalog", () => {
  const ids = bundledPlugins.map(({ manifest }) => manifest.id);
  expect(ids).not.toContain("buzz.emoji");
  expect(ids).not.toContain("buzz.mentions");
});

// v1.0.23 removed buzz.pairing (leaving block.builderlab alone on "builderlab")
// and bundled buzz.webhooks with integration-specific tags.
const SINGLE_PLUGIN_TAGS = new Set([
  "builderlab",
  "PagerDuty",
  "Datadog",
  "Webhooks",
]);

it("shares every bundled discovery tag between at least two plugins unless plugin-specific", () => {
  const plugins = new Map<string, string[]>();
  for (const { manifest } of bundledPlugins)
    for (const tag of manifest.discovery?.tags ?? [])
      plugins.set(tag, [...(plugins.get(tag) ?? []), manifest.id]);
  expect(plugins.size).toBeGreaterThan(0);
  for (const [tag, ids] of plugins)
    if (!SINGLE_PLUGIN_TAGS.has(tag)) expect(ids.length, tag).toBeGreaterThan(1);
});

it("lists Claude before Codex, as its sign-in now needs no key", () => {
  const ids = bundledPlugins.map(({ manifest }) => manifest.id);
  expect(ids.indexOf("buzz.claude-code")).toBeGreaterThanOrEqual(0);
  expect(ids.indexOf("buzz.claude-code")).toBeLessThan(
    ids.indexOf("buzz.codex"),
  );
});
