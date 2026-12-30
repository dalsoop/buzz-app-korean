import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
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
  ensureRustSrc,
  gooseNotices,
  licenseFiles,
  render,
  rustSrcArchive,
  rustSrcHashes,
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

test("rust-src archive requires a pinned version and valid hash", () => {
  for (const version of ["1.100.1", "1.99.0"]) {
    assert.deepEqual(rustSrcArchive(version), {
      url: `https://static.rust-lang.org/dist/rust-src-${version}.tar.gz`,
      sha256: rustSrcHashes[version],
    });
  }
  assert.throws(
    () => rustSrcArchive("1.0.0"),
    /No pinned SHA-256 for rust-src 1\.0\.0.*rustSrcHashes/,
  );
  assert.throws(() => rustSrcArchive("toString"), /No pinned SHA-256/);
  assert.throws(
    () => rustSrcArchive("1.0.0", { "1.0.0": "not-a-hash" }),
    /Invalid rust-src SHA-256/,
  );
});

test("ensureRustSrc refuses a wrong hash or HTTP error before unpacking", async (t) => {
  const cache = mkdtempSync(path.join(tmpdir(), "notices-rust-src-"));
  t.after(() => rmSync(cache, { recursive: true, force: true }));

  await assert.rejects(
    () =>
      ensureRustSrc("1.100.1", {
        cache,
        download: async () => new Response("tampered"),
      }),
    /SHA-256 mismatch/,
  );
  assert.equal(
    existsSync(path.join(cache, `${rustSrcHashes["1.100.1"]}.tar.gz`)),
    false,
  );
  assert.equal(existsSync(path.join(cache, rustSrcHashes["1.100.1"])), false);

  await assert.rejects(
    () =>
      ensureRustSrc("1.100.1", {
        cache,
        download: async () => new Response(null, { status: 404 }),
      }),
    /HTTP 404/,
  );
});

test("ensureRustSrc verifies, unpacks, and reuses the cached archive", async (t) => {
  const work = mkdtempSync(path.join(tmpdir(), "notices-rust-src-"));
  t.after(() => rmSync(work, { recursive: true, force: true }));

  const version = "1.0.0";
  const stage = path.join(work, "src");
  const libDir = path.join(
    stage,
    `rust-src-${version}/rust-src/lib/rustlib/src/rust/library`,
  );
  mkdirSync(path.join(libDir, "vendor"), { recursive: true });
  writeFileSync(path.join(libDir, "Cargo.lock"), "[[package]]\n");
  writeFileSync(path.join(libDir, "LICENSE-MIT"), "MIT text\n");

  const tarball = path.join(work, "rust-src.tar.gz");
  const tar = spawnSync(
    "tar",
    ["-czf", tarball, "-C", stage, `rust-src-${version}`],
    { encoding: "utf8" },
  );
  assert.equal(tar.status, 0, tar.stderr);

  const bytes = readFileSync(tarball);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const hashes = { [version]: sha256 };
  const cache = path.join(work, "cache");
  let downloads = 0;
  const download = async () => {
    downloads += 1;
    return new Response(bytes);
  };

  const library = await ensureRustSrc(version, { cache, hashes, download });
  assert.equal(downloads, 1);
  assert.equal(
    readFileSync(path.join(library, "LICENSE-MIT"), "utf8"),
    "MIT text\n",
  );

  const cached = await ensureRustSrc(version, { cache, hashes, download });
  assert.equal(cached, library);
  assert.equal(downloads, 1);
});
