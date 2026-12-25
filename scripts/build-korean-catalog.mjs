import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const localesDir = path.resolve(import.meta.dirname, "../src/locales");

const uiKeysPath = path.join(localesDir, "ui-keys.json");
const enUiPath = path.join(localesDir, "en.ui.json");
const koUiPath = path.join(localesDir, "ko.ui.json");
const v1Path = path.join(localesDir, "ko.v1.json");

const keys = JSON.parse(fs.readFileSync(uiKeysPath, "utf8"));
const enUi = JSON.parse(fs.readFileSync(enUiPath, "utf8"));
const koUi = JSON.parse(fs.readFileSync(koUiPath, "utf8"));
const v1 = JSON.parse(fs.readFileSync(v1Path, "utf8"));

const baseCount = Object.keys(keys).length;
let added = 0;
let updated = 0;

for (const [english, korean] of Object.entries(v1)) {
  if (typeof korean !== "string" || !korean.trim()) continue;
  const source = english.replace(/\s+/g, " ").trim();
  // A source renamed after it was catalogued keeps the key it had.
  const key =
    keys[source] ??
    "m" + crypto.createHash("sha256").update(source).digest("hex").slice(0, 16);
  const enTemplate = source.replace(/\{(\d+)\}/g, (_, n) => `{{p${n}}}`);
  const koTemplate = korean
    .replaceAll("인박스", "받은 편지함")
    .replace(/\{(\d+)\}/g, (_, n) => `{{p${n}}}`);
  if (keys[source] === undefined) {
    added++;
  } else if (koUi[key] !== koTemplate) {
    updated++;
  }
  keys[source] = key;
  enUi[key] = enTemplate;
  koUi[key] = koTemplate;
}

// Verify no English em dashes remain in newly added v1 Korean translations.
for (const [english, korean] of Object.entries(v1)) {
  if (korean.includes("—")) {
    throw new Error(
      `Korean translation contains em dash for "${english}": ${korean}`,
    );
  }
}

fs.writeFileSync(uiKeysPath, JSON.stringify(keys, null, 2) + "\n");
fs.writeFileSync(enUiPath, JSON.stringify(enUi, null, 2) + "\n");
fs.writeFileSync(koUiPath, JSON.stringify(koUi, null, 2) + "\n");

console.log(
  JSON.stringify(
    {
      archivedEntries: baseCount,
      v1Entries: Object.keys(v1).length,
      added,
      updated,
      totalCatalogEntries: Object.keys(keys).length,
    },
    null,
    2,
  ),
);
