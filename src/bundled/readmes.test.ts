// Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN.
import { expect, it } from "vitest";
import { bundledPlugins } from ".";
import { orgPlugins } from "./org";
import { bundledReadmes } from "./readmes";

it("opens every bundled plugin's README with the same short Getting started guide", () => {
  // An organization's build may bundle plugins without one (org.ts).
  for (const { manifest } of bundledPlugins.filter(
    (plugin) => !orgPlugins.includes(plugin),
  )) {
    // Specs and other contributor material may follow the first rule.
    const [guide = ""] = (bundledReadmes.get(manifest.id) ?? "")
      .replace(
        /^<!-- Modified by dalsoop for GUJO Chat; see NOTICE-KOREAN\. -->\n/,
        "",
      )
      .split("\n---\n");
    expect(guide.split("\n")[0], manifest.id).toBe(`# ${manifest.name}`);
    expect(guide.match(/^## .*/gm), manifest.id).toEqual([
      "## Getting started",
    ]);
  }
});
