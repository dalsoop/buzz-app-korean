// Collect the license texts of the libraries that GUJO Chat ships into one file.
//
//   node ko/third-party-notices.mjs <out> <target triple>
//       the app: npm packages, the Rust crates of its three own programs, and the
//       committed list of goose-acp, whose bytes we take as released
//   node ko/third-party-notices.mjs --goose <checkout of the pinned revision> <target triple>
//       writes ko/THIRD-PARTY-goose-acp.txt again, after a change of runtime/goose-acp.json
//
// A package without a license text ends the build: whoever adds a library sees it here.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buzzPin } from "../scripts/build-buzz-cli.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const gooseList = join(root, "ko/THIRD-PARTY-goose-acp.txt");
const standard = (id) => join(root, `ko/licenses/${id}.txt`);
const licenseName =
  /^(licen[sc]e|copying|copyright|notice|unlicense|patents|ofl|third.?party)/i;
const codeName =
  /\.(rs|py|go|js|mjs|cjs|ts|tsx|json|toml|c|h|html|css|map|png)$/i;
const skipped = new Set([
  "node_modules",
  "target",
  ".git",
  "tests",
  "test",
  "testdata",
  "examples",
  "benches",
  "fuzz",
]);

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 512 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(`${command} ${args[0]} failed: ${result.stderr}`);
  return result.stdout;
}

/** License files in a package, its vendored C sources included. */
export function licenseFiles(folder) {
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!skipped.has(entry.name)) walk(join(dir, entry.name));
      } else if (
        entry.isFile() &&
        licenseName.test(entry.name) &&
        !codeName.test(entry.name)
      )
        found.push(join(dir, entry.name));
    }
  };
  walk(folder);
  return found.sort();
}

/** The nearest license files above a crate of a git workspace, up to its checkout. */
function workspaceLicenseFiles(folder) {
  for (let dir = dirname(folder); dir !== dirname(dir); dir = dirname(dir)) {
    const files = readdirSync(dir)
      .filter((name) => licenseName.test(name) && !codeName.test(name))
      .map((name) => join(dir, name));
    if (files.length) return files;
    if (existsSync(join(dir, ".git"))) return [];
  }
  return [];
}

/** Standard texts for a package that carries none: one license of each choice, all that "AND" joins. */
export function standardTexts(expression) {
  const ids = (expression ?? "")
    .replaceAll("/", " OR ")
    .split(/\s+AND\s+/)
    .map((part) => {
      const choices = part.replace(/[()]/g, "").split(/\s+OR\s+/);
      return ["Apache-2.0", ...choices.map((id) => id.trim())].find(
        (id) =>
          choices.some((c) => c.trim() === id) && existsSync(standard(id)),
      );
    });
  return ids.every(Boolean) ? ids.map(standard) : [];
}

function crates(manifest, name, target, features = []) {
  const packages = new Map(
    JSON.parse(
      run("cargo", [
        ...["metadata", "--format-version", "1", "--locked"],
        ...["--filter-platform", target, "--manifest-path", manifest],
      ]),
    ).packages.map((entry) => [`${entry.name} ${entry.version}`, entry]),
  );
  const tree = (edges) =>
    run("cargo", [
      ...["tree", "--locked", "--manifest-path", manifest, "-p", name],
      ...["--target", target, "-e", edges, "--prefix", "none", ...features],
    ])
      .split("\n")
      .filter((line) => line && !line.includes("(proc-macro)"))
      .map((line) => line.split(" v", 2))
      .map(([crate, rest]) => `${crate} ${rest.split(" ")[0]}`);
  // A crate named *-src brings C sources (openssl-src) that end up in the program.
  const keys = new Set([
    ...tree("normal"),
    ...tree("normal,build").filter((key) => key.split(" ")[0].endsWith("-src")),
  ]);
  return [...keys].flatMap((key) => {
    const entry = packages.get(key);
    if (!entry) throw new Error(`cargo metadata has no ${key}`);
    const folder = dirname(entry.manifest_path);
    const own = licenseFiles(folder);
    // Crates of the workspace itself stand in NOTICE-KOREAN; a vendored one brings its own text.
    if (!entry.source && !own.length) return [];
    const git = /^git\+(.+?)(?:\.git)?\?.*#([0-9a-f]{40})$/.exec(
      entry.source ?? "",
    );
    return {
      kind: "crate",
      name: entry.name,
      version: entry.version,
      license: entry.license ?? "see the text",
      by: entry.authors.join(", "),
      url: git
        ? `${git[1]}/tree/${git[2]}`
        : `https://crates.io/crates/${entry.name}/${entry.version}`,
      folder,
      files: own.length ? own : git ? workspaceLicenseFiles(folder) : [],
    };
  });
}

function npmPackages() {
  const listed = Object.values(
    JSON.parse(run("pnpm", ["licenses", "list", "--prod", "--json"])),
  ).flat();
  const found = listed.flatMap((entry) =>
    entry.paths.map((folder, at) => ({
      name: entry.name,
      version: entry.versions[at] ?? entry.versions[0],
      license: entry.license,
      by: entry.author ?? "",
      folder,
    })),
  );
  // Its base styles are part of the app's style sheet although it is a build tool.
  const folder = join(root, "node_modules/tailwindcss");
  const { version, license } = JSON.parse(
    readFileSync(join(folder, "package.json"), "utf8"),
  );
  found.push({ name: "tailwindcss", version, license, by: "", folder });
  return found.map((entry) => ({
    ...entry,
    kind: "npm",
    url: `https://www.npmjs.com/package/${entry.name}/v/${entry.version}`,
    files: licenseFiles(entry.folder),
  }));
}

/** The crates in the linker's call for an empty program, looked up in the lock file of Rust's library. */
function linkedCrates(call, lock) {
  const linked = new Set(
    [...call.matchAll(/\/lib(\w+)-[0-9a-f]+\.rlib/g)].map((match) => match[1]),
  );
  if (!linked.has("std"))
    throw new Error(`The linker's call names no libraries of Rust:\n${call}`);
  const locked = lock
    .split("[[package]]")
    .slice(1)
    .map((part) => ({
      name: /^name = "(.*)"/m.exec(part)[1],
      version: /^version = "(.*)"/m.exec(part)[1],
      vendored: /^source = /m.test(part),
    }));
  return [...linked].flatMap((name) => {
    const found = locked.filter(
      (entry) => entry.name.replaceAll("-", "_") === name,
    );
    if (found.length !== 1)
      throw new Error(`${name} is ${found.length} times in Rust's Cargo.lock`);
    return found[0].vendored ? found : [];
  });
}

/** The files of Rust's library that have other owners or another license, and those licenses. */
function inTreeNotices(html) {
  const section = /<h2 id="in-tree-files">([\s\S]*?)<h2 /.exec(html)?.[1];
  if (!section) throw new Error("Rust's COPYRIGHT-library.html has a new form");
  const text = section
    .replace(/<[^>]+>/g, "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
  const ids = [...text.matchAll(/^License: (.*)/gm)].flatMap((match) =>
    match[1].match(/[\w.-]+/g).filter((word) => !/^(AND|OR|WITH)$/.test(word)),
  );
  if (!ids.length)
    throw new Error("Rust's COPYRIGHT-library.html names no license");
  return { text, ids: [...new Set(ids)].sort() };
}

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");

export const rustSrcHashes = {
  "1.100.1": "6371047fbdd595fa0df700f45b829d2c26e69b35e8556f8fe43b0c5ac6656e92",
  "1.99.0": "82b978093b33c71bcbe69005b92181bfb76d3d0e434ef303e637812e21badcd7",
};

export function rustSrcArchive(version, hashes = rustSrcHashes) {
  const url = `https://static.rust-lang.org/dist/rust-src-${version}.tar.gz`;
  if (!Object.hasOwn(hashes, version))
    throw new Error(
      `No pinned SHA-256 for rust-src ${version}. Add "${version}" to rustSrcHashes in ko/third-party-notices.mjs (from ${url}).`,
    );
  const sha256 = hashes[version];
  if (!/^[a-f0-9]{64}$/.test(sha256))
    throw new Error(`Invalid rust-src SHA-256 pin for ${version}`);
  return { url, sha256 };
}

/** Download, verify, and unpack the pinned rust-src archive into a cache that outlives render(). */
export async function ensureRustSrc(
  version,
  {
    cache = join(root, "target/rust-src-download"),
    hashes = rustSrcHashes,
    download = fetch,
  } = {},
) {
  const { url, sha256 } = rustSrcArchive(version, hashes);
  const cacheDir = resolve(cache);
  const libraryRel = `rust-src-${version}/rust-src/lib/rustlib/src/rust/library`;
  const archive = join(cacheDir, `${sha256}.tar.gz`);
  const unpacked = join(cacheDir, sha256);
  const library = join(unpacked, libraryRel);
  if (
    existsSync(join(library, "Cargo.lock")) &&
    existsSync(join(library, "vendor"))
  )
    return library;
  mkdirSync(cacheDir, { recursive: true });
  const temporary = mkdtempSync(join(cacheDir, "stage-"));
  try {
    if (!existsSync(archive) || hash(readFileSync(archive)) !== sha256) {
      console.log(`Downloading rust-src ${version}`);
      const response = await download(url, {
        signal: AbortSignal.timeout(120_000),
      });
      if (!response.ok)
        throw new Error(`rust-src download failed: HTTP ${response.status}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (hash(bytes) !== sha256)
        throw new Error(`rust-src ${version} archive SHA-256 mismatch`);
      const pending = join(temporary, "download");
      writeFileSync(pending, bytes);
      renameSync(pending, archive);
    }
    const extract = join(temporary, "extract");
    mkdirSync(extract);
    run("tar", ["-xzf", archive, "-C", extract], cacheDir);
    const staged = join(extract, libraryRel);
    if (
      !existsSync(join(staged, "Cargo.lock")) ||
      !existsSync(join(staged, "vendor"))
    )
      throw new Error(`rust-src ${version} archive lacks ${libraryRel}`);
    rmSync(unpacked, { recursive: true, force: true });
    renameSync(extract, unpacked);
    return library;
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

/**
 * Rust's own library and the crates built into it: in every Rust program, in no lock file of ours.
 * `cwd` decides which Rust is asked, by its rust-toolchain.toml.
 */
async function rustLibrary(cwd, target) {
  const rustc = (...args) => run("rustc", args, cwd);
  const version = rustc("--version").split(" ")[1];
  const sysroot = rustc("--print", "sysroot").trim();
  const docs = ["rust", "rustc"]
    .map((name) => join(sysroot, "share/doc", name))
    .find((dir) => existsSync(join(dir, "COPYRIGHT-library.html")));
  if (!docs) throw new Error(`${sysroot} lacks the notices of Rust's library`);
  const library = await ensureRustSrc(version);
  const work = mkdtempSync(join(tmpdir(), "notices-"));
  let call;
  try {
    writeFileSync(join(work, "empty.rs"), "fn main() {}");
    call = rustc(
      ...["--print", "link-args", "--target", target],
      ...["--out-dir", work, join(work, "empty.rs")],
    );
  } finally {
    rmSync(work, { recursive: true });
  }
  const lock = readFileSync(join(library, "Cargo.lock"), "utf8");
  const vendor = join(library, "vendor");
  const { text, ids } = inTreeNotices(
    readFileSync(join(docs, "COPYRIGHT-library.html"), "utf8"),
  );
  return [
    ...linkedCrates(call, lock).map(({ name, version }) => {
      const folder = join(vendor, `${name}-${version}`);
      return {
        kind: "crate",
        name,
        version,
        license: /^license = "(.*)"/m.exec(
          readFileSync(join(folder, "Cargo.toml"), "utf8"),
        )[1],
        by: "",
        url: `https://crates.io/crates/${name}/${version}`,
        files: licenseFiles(folder),
      };
    }),
    {
      kind: "Rust",
      name: "standard library",
      version,
      license: "MIT OR Apache-2.0, with the exceptions in its first text",
      by: "The Rust Project Contributors",
      url: "https://github.com/rust-lang/rust",
      texts: [text],
      files: [
        ...ids.map((id) => join(docs, "licenses", `${id}.txt`)),
        ...licenseFiles(library).filter((file) => !file.startsWith(vendor)),
      ],
    },
  ];
}

/** One list of the packages and every different license text once, numbered. */
export function render(title, packages) {
  const texts = new Map();
  const seen = new Set();
  const lines = [];
  const bare = [];
  for (const entry of packages.sort(
    (a, b) =>
      a.name.localeCompare(b.name, "en") ||
      a.version.localeCompare(b.version, "en"),
  )) {
    const key = `${entry.kind} ${entry.name} ${entry.version}`;
    if (seen.has(key)) continue;
    seen.add(key);
    // A short file only names the license (siphasher), so its text has to follow.
    const own = entry.files.some((file) => readFileSync(file).length > 500);
    const files = own
      ? entry.files
      : [...entry.files, ...standardTexts(entry.license)];
    if (!files.length) {
      bare.push(`${key} (${entry.license})`);
      continue;
    }
    const numbers = [
      ...(entry.texts ?? []),
      ...files.map((file) => readFileSync(file, "utf8")),
    ].map((raw) => {
      const text = raw.replaceAll("\r\n", "\n").trim();
      const normal = text.replace(/\s+/g, " ");
      if (!texts.has(normal))
        texts.set(normal, { number: texts.size + 1, text });
      return texts.get(normal).number;
    });
    lines.push(
      `${entry.name} ${entry.version} (${entry.kind})`,
      `  License: ${entry.license}; text ${[...new Set(numbers)].join(", ")}`,
      ...(entry.by && !entry.files.length ? [`  Authors: ${entry.by}`] : []),
      `  Source: ${entry.url}`,
    );
  }
  if (bare.length)
    throw new Error(
      `No license text for: ${bare.join("; ")}. Add its text to ko/licenses/ or leave the library out.`,
    );
  const rule = "=".repeat(72);
  return [
    title,
    rule,
    "",
    `${seen.size} libraries. Each names its license and the numbers of its texts below.`,
    "Where a library offers a choice of licenses (zstd: BSD or GPLv2), the app uses the permissive one.",
    "",
    ...lines,
    "",
    ...[...texts.values()].flatMap(({ number, text }) => [
      rule,
      `Text ${number}`,
      rule,
      "",
      text,
      "",
    ]),
  ].join("\n");
}

const goosePin = () =>
  JSON.parse(readFileSync(join(root, "runtime/goose-acp.json"), "utf8"));
const gooseTitle = ({ version, revision }) =>
  `Libraries in goose-acp ${version} (${revision})`;

/** The committed list of goose-acp, which has to belong to the pinned release. */
export function gooseNotices(text, pin) {
  if (text.split("\n", 1)[0] !== gooseTitle(pin))
    throw new Error(
      `ko/THIRD-PARTY-goose-acp.txt is not the list of goose-acp ${pin.version}; write it again with --goose`,
    );
  return text;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args[0] === "--goose") {
    // The features of goose's .github/workflows/build-acp.yml, which builds its releases.
    const manifest = join(resolve(args[1]), "crates/goose/Cargo.toml");
    const list = [
      ...crates(manifest, "goose", args[2], [
        "--no-default-features",
        "--features",
        "rustls-tls,system-keyring,online-model-meta,live-voice",
      ]),
      ...(await rustLibrary(resolve(args[1]), args[2])),
    ];
    writeFileSync(gooseList, render(gooseTitle(goosePin()), list));
    console.log(`${relative(root, gooseList)}: ${list.length} libraries`);
  } else {
    const [out, target] = args;
    const goose = gooseNotices(readFileSync(gooseList, "utf8"), goosePin());
    const app = join(root, "Cargo.toml");
    const { git, rev } = buzzPin(
      readFileSync(join(root, "src-tauri/Cargo.toml"), "utf8"),
    );
    const buzz = JSON.parse(
      run("cargo", [
        "metadata",
        "--format-version",
        "1",
        "--locked",
        "--manifest-path",
        app,
      ]),
    ).packages.find((entry) =>
      entry.source?.startsWith(`git+${git}?rev=${rev}`),
    );
    const list = [
      ...npmPackages(),
      ...crates(app, "Buzz", target),
      ...crates(app, "buzz-agent-command", target),
      ...crates(
        resolve(dirname(buzz.manifest_path), "../../Cargo.toml"),
        "buzz-cli",
        target,
      ),
      ...(await rustLibrary(root, target)),
    ];
    writeFileSync(out, `${render("Libraries in GUJO Chat", list)}\n${goose}`);
    console.log(`${out}: libraries of the app and of goose-acp`);
  }
}
