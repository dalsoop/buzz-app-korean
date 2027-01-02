// Verify GUJO Chat branding, upstream pins, notices, and Korean catalog parity.
// Run: node ko/check-upstream-sync.mjs
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const readText = (rel) => readFileSync(join(root, rel), "utf8");
const readJson = (rel) => JSON.parse(readText(rel));

const errors = [];
const check = (ok, message) => {
  if (!ok) errors.push(message);
};

// 1. Tauri identity & deep-link scheme
const tauri = readJson("src-tauri/tauri.conf.json");
const version = tauri.version;
check(
  tauri.identifier === "net.ranode.gujo-chat",
  `tauri.conf.json identifier must be "net.ranode.gujo-chat", got ${JSON.stringify(tauri.identifier)}`,
);
check(
  tauri.productName === "GUJO Chat",
  `tauri.conf.json productName must be "GUJO Chat", got ${JSON.stringify(tauri.productName)}`,
);
const schemes = tauri.plugins?.["deep-link"]?.desktop?.schemes ?? [];
check(
  Array.isArray(schemes) && schemes.includes("gujo-chat"),
  `tauri.conf.json deep-link schemes must include "gujo-chat", got ${JSON.stringify(schemes)}`,
);
for (const overrideRel of [
  "src-tauri/tauri.linux.conf.json",
  "src-tauri/tauri.windows.conf.json",
]) {
  const override = readJson(overrideRel);
  check(
    override.productName === "GUJO Chat",
    `${overrideRel} productName must be "GUJO Chat", got ${JSON.stringify(override.productName)}`,
  );
  const winTitles = (override.app?.windows ?? []).map((w) => w.title);
  check(
    winTitles.length > 0 && winTitles.every((t) => t === "GUJO Chat"),
    `${overrideRel} window titles must be "GUJO Chat", got ${JSON.stringify(winTitles)}`,
  );
}

// 2. Release notes for current version
for (const lang of ["ko", "en"]) {
  const rel = `ko/release-notes/${version}.${lang}.txt`;
  const full = join(root, rel);
  check(
    existsSync(full) && readFileSync(full, "utf8").trim().length > 0,
    `${rel} must exist and be non-empty`,
  );
}

// 3. NOTICE-KOREAN Base SHA, README upstream link, bundled buzz/goose pins
const noticeKorean = readText("NOTICE-KOREAN");
const baseMatch = /^Base:\s*(\S+)\s+\(([0-9a-f]{40})\)\s*$/m.exec(noticeKorean);
check(
  Boolean(baseMatch),
  "NOTICE-KOREAN must contain a `Base: <tag> (<40-hex>)` line",
);
if (baseMatch) {
  const [, baseTag, baseSha] = baseMatch;
  try {
    execFileSync("git", ["merge-base", "--is-ancestor", baseSha, "HEAD"], {
      cwd: root,
      stdio: "ignore",
    });
  } catch {
    errors.push(
      `NOTICE-KOREAN Base SHA ${baseSha} (${baseTag}) is not an ancestor of HEAD`,
    );
  }
  const readme = readText("README.md");
  const expectedUrl = `https://github.com/block/buzz-app/tree/${baseTag}`;
  check(
    readme.includes(expectedUrl),
    `README.md must link to ${expectedUrl}`,
  );
}

const cargoToml = readText("src-tauri/Cargo.toml");
const cargoBuzzMatch =
  /buzz-audio-client\s*=\s*\{[^}]*\brev\s*=\s*"([0-9a-f]{40})"/.exec(cargoToml);
const noticeBuzzMatch =
  /^- buzz:\s*https:\/\/github\.com\/block\/buzz\/tree\/([0-9a-f]{40})\s*$/m.exec(
    noticeKorean,
  );
check(
  Boolean(cargoBuzzMatch),
  "src-tauri/Cargo.toml must pin buzz-audio-client to a 40-hex rev",
);
check(
  Boolean(noticeBuzzMatch),
  "NOTICE-KOREAN must list `- buzz: https://github.com/block/buzz/tree/<40-hex>`",
);
if (cargoBuzzMatch && noticeBuzzMatch) {
  check(
    cargoBuzzMatch[1] === noticeBuzzMatch[1],
    `NOTICE-KOREAN buzz rev (${noticeBuzzMatch[1]}) must match src-tauri/Cargo.toml buzz-audio-client rev (${cargoBuzzMatch[1]})`,
  );
}

const goosePin = readJson("runtime/goose-acp.json");
const noticeGooseMatch =
  /^- goose-acp\s+(\S+):\s*https:\/\/github\.com\/aaif-goose\/goose\/tree\/([0-9a-f]{40})\s*$/m.exec(
    noticeKorean,
  );
check(
  Boolean(noticeGooseMatch),
  "NOTICE-KOREAN must list `- goose-acp <version>: https://github.com/aaif-goose/goose/tree/<40-hex>`",
);
if (noticeGooseMatch) {
  check(
    noticeGooseMatch[1] === goosePin.version &&
      noticeGooseMatch[2] === goosePin.revision,
    `NOTICE-KOREAN goose-acp (${noticeGooseMatch[1]} ${noticeGooseMatch[2]}) must match runtime/goose-acp.json (${goosePin.version} ${goosePin.revision})`,
  );
}

// 4. Required notice files
for (const rel of ["ko/ICON-NOTICE", "NOTICE.md"]) {
  check(existsSync(join(root, rel)), `${rel} must exist`);
}

// 5. No internal/Block-only hostnames in ko/ or src-tauri/tauri.conf.json
const forbiddenHosts = ["bb-block", "block.builderlab.xyz", "communities.block.xyz"];
const scanTargets = [];
const walkDir = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkDir(full);
    else if (entry.isFile()) scanTargets.push(full);
  }
};
walkDir(join(root, "ko"));
scanTargets.push(join(root, "src-tauri/tauri.conf.json"));
for (const full of scanTargets) {
  const rel = relative(root, full);
  if (rel === "ko/check-upstream-sync.mjs") continue;
  if (statSync(full).size > 2 * 1024 * 1024) continue;
  if (/\.(png|jpg|jpeg|webp|icns|ico|woff2?)$/i.test(rel)) continue;
  const text = readFileSync(full, "utf8");
  for (const host of forbiddenHosts) {
    if (text.includes(host)) {
      errors.push(`Forbidden internal hostname "${host}" found in ${rel}`);
    }
  }
}

// 6. Korean i18n catalog parity
const flatten = (obj, prefix = "", out = new Map()) => {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      flatten(v, key, out);
    } else if (typeof v === "string") {
      out.set(key, v);
    }
  }
  return out;
};

const enCore = flatten(readJson("src/locales/en.json"));
const koCore = flatten(readJson("src/locales/ko.json"));
const missingCore = [...enCore.keys()].filter((k) => !koCore.get(k)?.trim());
check(
  missingCore.length === 0,
  `src/locales/ko.json is missing ${missingCore.length} key(s) from en.json: ${missingCore.slice(0, 10).join(", ")}`,
);

const enUi = readJson("src/locales/en.ui.json");
const koUi = readJson("src/locales/ko.ui.json");
const uiKeys = readJson("src/locales/ui-keys.json");
const missingUi = Object.keys(enUi).filter(
  (k) => typeof koUi[k] !== "string" || koUi[k].trim().length === 0,
);
check(
  missingUi.length === 0,
  `src/locales/ko.ui.json is missing ${missingUi.length} key(s) from en.ui.json: ${missingUi.slice(0, 10).join(", ")}`,
);

const missingMapped = Object.entries(uiKeys).filter(
  ([, key]) =>
    typeof enUi[key] !== "string" ||
    typeof koUi[key] !== "string" ||
    koUi[key].trim().length === 0,
);
check(
  missingMapped.length === 0,
  `src/locales/ui-keys.json has ${missingMapped.length} key(s) missing from en.ui.json or ko.ui.json: ${missingMapped
    .slice(0, 10)
    .map(([src]) => src)
    .join(", ")}`,
);

const UNTRANSLATED_OK = new Set([
  "ACP",
  "API",
  "Claude",
  "Claude Code",
  "Codex",
  "CSS",
  "CSV",
  "DM",
  "DMs",
  "DNS",
  "FFmpeg",
  "GitHub",
  "Goose",
  "GUJO",
  "GUJO Chat",
  "HTML",
  "HTTP",
  "HTTPS",
  "ID",
  "JSON",
  "Kimi",
  "Linux",
  "macOS",
  "Markdown",
  "MCP",
  "Mesh",
  "MIDI",
  "Node.js",
  "Nostr",
  "OAuth",
  "OpenAI",
  "PDF",
  "Pi",
  "PNG",
  "PR",
  "QR",
  "README",
  "SSH",
  "SVG",
  "TLS",
  "TypeScript",
  "URL",
  "UTF-8",
  "UUID",
  "WebSocket",
  "Windows",
  "XML",
  "YAML",
]);

const isExpectedIdentical = (text) => {
  const trimmed = text.trim();
  if (UNTRANSLATED_OK.has(trimmed)) return true;
  if (/^[\d\s.,:;!?()[\]{}<>/@#%^&*+=|\\~`'"’“”\-–—…·×→←↑↓•]+$/.test(trimmed))
    return true;
  if (/^(\{\{p\d+\}\}[\s.,:;!?·\-–—/()[\]]*)+$/.test(trimmed)) return true;
  if (/^https?:\/\//.test(trimmed)) return true;
  if (/^[a-z0-9._-]+(\.[a-z0-9._-]+)+$/i.test(trimmed)) return true;
  return false;
};

const untranslated = Object.keys(enUi).filter(
  (k) =>
    typeof enUi[k] === "string" &&
    typeof koUi[k] === "string" &&
    koUi[k] === enUi[k] &&
    /[A-Za-z]{2,}/.test(enUi[k]) &&
    !isExpectedIdentical(enUi[k]),
);
if (untranslated.length > 0) {
  console.warn(
    `warning: ${untranslated.length} ko.ui.json entries equal en.ui.json (sample: ${untranslated
      .slice(0, 10)
      .map((k) => JSON.stringify(enUi[k]))
      .join(", ")})`,
  );
}

const koV1 = readJson("src/locales/ko.v1.json");
const emDashKeys = Object.entries(koV1)
  .filter(([, value]) => typeof value === "string" && value.includes("—"))
  .map(([key]) => key);
check(
  emDashKeys.length === 0,
  `src/locales/ko.v1.json contains em dash in ${emDashKeys.length} entry/entries: ${emDashKeys.slice(0, 10).join(", ")}`,
);
const emDashUiKeys = Object.entries(koUi)
  .filter(([, value]) => typeof value === "string" && value.includes("—"))
  .map(([key]) => key);
check(
  emDashUiKeys.length === 0,
  `src/locales/ko.ui.json contains em dash in ${emDashUiKeys.length} entry/entries: ${emDashUiKeys.slice(0, 10).join(", ")}`,
);

// 7. Every uiT("...") literal in src/ must match a real key in ui-keys.json (same normalization as uiTranslation.ts)
const uiTRegex = /\buiT\(\s*("(?:\\.|[^"\\])*")/g;
const brokenUiT = [];
const walkSrc = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkSrc(full);
    else if (
      entry.isFile() &&
      /\.(ts|tsx)$/.test(entry.name) &&
      !/\.test\.(ts|tsx)$/.test(entry.name)
    ) {
      const text = readFileSync(full, "utf8");
      for (const m of text.matchAll(uiTRegex)) {
        const raw = JSON.parse(m[1]);
        const normalized = raw.replace(/\s+/g, " ").trim();
        const ascii = normalized.replace(/[\u2018\u2019]/g, "'");
        if (
          typeof uiKeys[normalized] !== "string" &&
          typeof uiKeys[ascii] !== "string"
        ) {
          brokenUiT.push(`${relative(root, full)}: ${JSON.stringify(normalized)}`);
        }
      }
    }
  }
};
walkSrc(join(root, "src"));
check(
  brokenUiT.length === 0,
  `src/ has ${brokenUiT.length} uiT() literal(s) missing from ui-keys.json: ${brokenUiT.slice(0, 10).join(", ")}`,
);

// 8. No un-rebranded Block xyz.block.buzz IDs in crates/ or src-tauri/src/
// except explicit legacy migration constants and test fixtures.
const ALLOWED_LEGACY_BUZZ_IDS = new Map([
  [
    "crates/plugin-manager/src/secret_vault.rs",
    new Set([
      "xyz.block.buzz.desktop.plugin-vault",
      "xyz.block.buzz.desktop.plugin-vault.debug",
    ]),
  ],
  ["src-tauri/src/cli_link.rs", new Set(["xyz.block.buzz.desktop.dev"])],
  ["src-tauri/src/credential_service/tests.rs", new Set(["xyz.block.buzz.test"])],
  [
    "src-tauri/src/credential_service/tests/pairing.rs",
    new Set(["xyz.block.buzz.test"]),
  ],
]);
const buzzIdRegex = /xyz\.block\.buzz[A-Za-z0-9._-]*/g;
const unbrandedServices = [];
const walkRust = (dir) => {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkRust(full);
    else if (entry.isFile() && /\.rs$/.test(entry.name)) {
      const rel = relative(root, full).replace(/\\/g, "/");
      const allowed = ALLOWED_LEGACY_BUZZ_IDS.get(rel);
      const text = readFileSync(full, "utf8");
      for (const match of text.matchAll(buzzIdRegex)) {
        const svc = match[0];
        if (!allowed?.has(svc)) {
          unbrandedServices.push(`${rel}: ${svc}`);
        }
      }
    }
  }
};
walkRust(join(root, "crates"));
walkRust(join(root, "src-tauri/src"));
check(
  unbrandedServices.length === 0,
  `Un-rebranded xyz.block.buzz ID(s) found in Rust sources: ${unbrandedServices.join(", ")}`,
);

if (errors.length > 0) {
  console.error(`upstream-sync check FAILED (${errors.length}):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(
  `upstream-sync check OK: version=${version}, base=${baseMatch?.[1]}, core=${koCore.size}/${enCore.size}, ui=${Object.keys(koUi).length}/${Object.keys(enUi).length}, untranslated_warnings=${untranslated.length}`,
);
