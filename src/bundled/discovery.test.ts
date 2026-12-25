import { expect, it } from "vitest";
import { bundledPlugins } from ".";
import builderlabManifest from "./builderlab/manifest.json";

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

it("lists Claude, then Codex, before the hosted service, so no new agent starts there unasked", () => {
  const ids = bundledPlugins.map(({ manifest }) => manifest.id);
  const [claude, codex, hosted] = [
    "buzz.claude-code",
    "buzz.codex",
    builderlabManifest.id,
  ].map((id) => ids.indexOf(id)) as [number, number, number];
  expect(claude).toBeGreaterThanOrEqual(0);
  expect(claude).toBeLessThan(codex);
  expect(codex).toBeLessThan(hosted);
});
