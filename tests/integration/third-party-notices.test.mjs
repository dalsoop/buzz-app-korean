import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  gooseNotices,
  licenseFiles,
  render,
  standardTexts,
} from "../../ko/third-party-notices.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (file) => readFileSync(path.join(root, file), "utf8");

test("the committed list belongs to the goose-acp that the app ships", () => {
  const pin = JSON.parse(read("runtime/goose-acp.json"));
  const list = read("ko/THIRD-PARTY-goose-acp.txt");
  assert.equal(gooseNotices(list, pin), list);
  assert.throws(
    () => gooseNotices(list, { ...pin, version: "0.0.0" }),
    /--goose/,
  );
});

test("a library without a license text ends the build", (t) => {
  const folder = mkdtempSync(path.join(tmpdir(), "notices-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const entry = (name, license) => ({
    kind: "crate",
    name,
    version: "1.0.0",
    license,
    by: "Someone",
    url: `https://crates.io/crates/${name}/1.0.0`,
    files: licenseFiles(folder),
  });
  assert.throws(
    () => render("List", [entry("bare", "LicenseRef-Own")]),
    /bare 1\.0\.0/,
  );
  assert.match(render("List", [entry("known", "MIT")]), /Authors: Someone/);

  mkdirSync(path.join(folder, "vendored"));
  writeFileSync(path.join(folder, "vendored/COPYING"), "Its own text");
  writeFileSync(path.join(folder, "license.rs"), "// code");
  const listed = render("List", [entry("carries", "LicenseRef-Own")]);
  assert.match(listed, /Its own text/);
  assert.doesNotMatch(listed, /\/\/ code/);
});

test("a choice of licenses needs one text, a combination all of them", () => {
  const names = (expression) =>
    standardTexts(expression).map((file) => path.basename(file));
  assert.deepEqual(names("MIT/Apache-2.0"), ["Apache-2.0.txt"]);
  assert.deepEqual(names("(MIT OR Zlib) AND ISC"), ["MIT.txt", "ISC.txt"]);
  assert.deepEqual(names("MIT AND LicenseRef-Own"), []);
});
