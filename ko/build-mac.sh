#!/usr/bin/env bash
# Build, sign, notarize, and publish the Korean "GUJO Chat" macOS app (buzz-app-korean).
#
# Fork-only (dalsoop/buzz-app-korean, branch `korean`). Uses an isolated bundle
# identity (`net.ranode.gujo-chat`, deep-link `gujo-chat://`) so GUJO Chat
# installs beside the upstream app without sharing its bundle ID, keychain
# entries, deep-link scheme, or app data directory.
#
# Signing follows the unattended Mac release setup (no keychain, so it works
# over SSH and from timers): the release host supplies encrypted files via
# SOPS. Each signing input is decrypted only for its consumer, in a 0600
# file inside a 0700 temporary directory, and removed after use.
#   - code signing: rcodesign with a PEM key and certificate
#   - notarization: notarytool --key with an App Store Connect API key
#   - updater:      optional; public half is ko/updater.pub
#
# Usage:
#   ko/build-mac.sh setup
#   ko/build-mac.sh build [version] [--no-notarize] [--unsigned]
#   ko/build-mac.sh test-build [version]
#   ko/build-mac.sh register|promote <publisher options>
#   ko/build-mac.sh publish [version]
#
# The packaged product version is independent of upstream release tags.

set +x # Never trace key material, even under bash -x.
set -euo pipefail

REPO="dalsoop/buzz-app-korean"
PRODUCT_NAME="GUJO Chat"
BUNDLE_IDENTIFIER="net.ranode.gujo-chat"
DEEP_LINK_SCHEME="gujo-chat"
LATEST_TAG="buzz-ko-latest"
UPDATER_ENDPOINT="https://github.com/$REPO/releases/download/$LATEST_TAG/latest.json"
# Host configuration contains paths, never key material. No updater by default.
UPDATER_SECRET="${BUZZ_KO_UPDATER_FILE:-}"
SIGNING_SECRET="${BUZZ_KO_SIGNING_FILE:-}"
NOTARY_SECRET="${BUZZ_KO_NOTARY_FILE:-}"
SOPS_IDENTITY="${SOPS_AGE_KEY_FILE:-}"
PNPM_VERSION="11.28.8"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST="$ROOT/ko/dist"
DIST_TEST="$ROOT/ko/dist-test"
UPDATER_PUB="$ROOT/ko/updater.pub"
cd "$ROOT"

export PATH="$HOME/.cargo/bin:$HOME/.local/bin:$PATH"

KEY_DIR=""
SHIM_DIR=""
CONFIG_DIR=""
STAGE=""

die() { echo "error: $*" >&2; exit 1; }

require_macos() {
  [[ "$(uname -s)" == "Darwin" ]] || die "macOS에서 실행해야 해요 (Mac app builds need macOS)"
}

target_triple() {
  case "$(uname -m)" in
    arm64) echo "aarch64-apple-darwin" ;;
    x86_64) echo "x86_64-apple-darwin" ;;
    *) die "unsupported architecture: $(uname -m)" ;;
  esac
}

resolve_version() {
  local version="${1:-}"
  if [[ -z "$version" ]]; then
    version="$(node -p "require('./src-tauri/tauri.conf.json').version")"
  fi
  version="${version#v}"
  [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "version must be X.Y.Z, got '$version'"
  echo "$version"
}

# Ensure `pnpm` invocations (including Tauri's beforeBuildCommand) resolve to
# pnpm@11.28.8 via `npx --yes pnpm@11.28.8` instead of any older global pnpm.
ensure_pnpm_shim() {
  if [[ -z "$SHIM_DIR" ]]; then
    SHIM_DIR="$(mktemp -d)"
    cat >"$SHIM_DIR/pnpm" <<EOF
#!/usr/bin/env bash
exec npx --yes "pnpm@${PNPM_VERSION}" "\$@"
EOF
    chmod +x "$SHIM_DIR/pnpm"
    export PATH="$SHIM_DIR:$PATH"
  fi
}

run_pnpm() {
  npx --yes "pnpm@${PNPM_VERSION}" "$@"
}

# Decrypt one field of a SOPS file to stdout. Callers
# capture it or redirect it into a private temp file; it never reaches argv,
# logs, or the terminal.
secret_field() { # secret_field <value-file> <field>
  SOPS_AGE_KEY_FILE="$SOPS_IDENTITY" \
    sops decrypt --extract "[\"$2\"]" "$1"
}

has_signing_secrets() {
  [[ -f "$SOPS_IDENTITY" ]] \
    && [[ -f "$SIGNING_SECRET" ]] \
    && command -v sops >/dev/null 2>&1 \
    && command -v rcodesign >/dev/null 2>&1
}

has_notary_secrets() {
  [[ -f "$SOPS_IDENTITY" ]] \
    && [[ -f "$NOTARY_SECRET" ]] \
    && command -v sops >/dev/null 2>&1 \
    && xcrun notarytool --version >/dev/null 2>&1
}

has_updater_secrets() {
  [[ -f "$SOPS_IDENTITY" ]] \
    && [[ -f "$UPDATER_SECRET" ]] \
    && [[ -f "$UPDATER_PUB" ]] \
    && command -v sops >/dev/null 2>&1
}

# Keep the path in the shell that owns the EXIT trap, not a command substitution.
private_dir() {
  [[ -z "$KEY_DIR" ]] || die "signing directory already in use"
  KEY_DIR="$(mktemp -d "${TMPDIR:-/tmp}/buzz-ko-keys.XXXXXXXX")"
  chmod 700 "$KEY_DIR"
}

remove_keys() {
  if [[ -n "$KEY_DIR" ]]; then
    rm -rf -- "$KEY_DIR"
    KEY_DIR=""
  fi
}

cleanup() {
  remove_keys
  [[ -z "$SHIM_DIR" ]] || rm -rf -- "$SHIM_DIR"
  [[ -z "$CONFIG_DIR" ]] || rm -rf -- "$CONFIG_DIR"
  [[ -z "$STAGE" ]] || rm -rf -- "$STAGE"
}
trap cleanup EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

sign() {
  private_dir
  (
    umask 077
    secret_field "$SIGNING_SECRET" private_key_pem >"$KEY_DIR/signing-key.pem"
    secret_field "$SIGNING_SECRET" certificate_pem >"$KEY_DIR/signing-cert.pem"
  )
  rcodesign sign --pem-file "$KEY_DIR/signing-key.pem" --pem-file "$KEY_DIR/signing-cert.pem" "$@"
  remove_keys
}

notarize() {
  local file="$1" key_id issuer result
  key_id="$(secret_field "$NOTARY_SECRET" key_id)"
  issuer="$(secret_field "$NOTARY_SECRET" issuer_id)"
  private_dir
  (umask 077; secret_field "$NOTARY_SECRET" p8 >"$KEY_DIR/notary.p8")
  echo "Notarizing ${file##*/}…"
  result="$(xcrun notarytool submit "$file" --wait --output-format json \
    --key "$KEY_DIR/notary.p8" --key-id "$key_id" --issuer "$issuer")"
  remove_keys
  # shellcheck disable=SC2016 # JavaScript template literals.
  printf '%s' "$result" | node -e '
    const {id, status} = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
    console.log(`Notarization ${id}: ${status}`);
    if (!id || status !== "Accepted") process.exit(1);
  '
}

cmd_setup() {
  require_macos
  command -v node >/dev/null 2>&1 || die "node not on PATH"
  command -v npx >/dev/null 2>&1 || die "npx not on PATH"
  command -v cargo >/dev/null 2>&1 || die "cargo not on PATH"
  command -v app-release-publisher >/dev/null 2>&1 || die "app-release-publisher not on PATH"
  app-release-publisher profile show production --json | node -e '
    const {result} = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
    if (!result?.profile?.notary) process.exit(1);
  ' || die "production publisher profile needs a notary configuration"
  command -v rcodesign >/dev/null 2>&1 || die "rcodesign not on PATH"
  command -v sops >/dev/null 2>&1 || die "sops not on PATH"
  xcrun notarytool --version >/dev/null 2>&1 || die "notarytool missing"

  has_signing_secrets || die "set SOPS_AGE_KEY_FILE and BUZZ_KO_SIGNING_FILE"
  has_notary_secrets || die "set BUZZ_KO_NOTARY_FILE"
  local f field
  for f in \
    "$SIGNING_SECRET:private_key_pem" \
    "$SIGNING_SECRET:certificate_pem" \
    "$NOTARY_SECRET:p8" \
    "$NOTARY_SECRET:key_id" \
    "$NOTARY_SECRET:issuer_id"; do
    field="${f##*:}"; f="${f%:*}"
    secret_field "$f" "$field" >/dev/null || die "cannot decrypt field $field"
    echo "ok  $field"
  done

  if has_updater_secrets; then
    secret_field "$UPDATER_SECRET" value >/dev/null || die "cannot decrypt updater key"
    [[ "$(secret_field "$UPDATER_SECRET" pubkey)" == "$(tr -d '\n' < "$UPDATER_PUB")" ]] \
      || die "ko/updater.pub does not match the configured public key"
    echo "ok  updater enabled"
  else
    echo "Updater not configured; no auto-updater artifacts will be built."
  fi
  echo "Setup complete."
}

create_dmg() {
  local app="$1" dmg="$2"
  STAGE="$(mktemp -d)"
  ditto "$app" "$STAGE/$PRODUCT_NAME.app"
  ditto "$app/Contents/Resources/Notices" "$STAGE/Notices"
  ln -s /Applications "$STAGE/Applications"
  hdiutil create -quiet -volname "$PRODUCT_NAME" -srcfolder "$STAGE" -format UDZO -ov "$dmg"
  rm -rf -- "$STAGE"
  STAGE=""
}

# The names of this Mac's folders are not for the people who get the app. Prints what stands for each folder, a
# "folder=name" in each line, also for the folder behind a link: Cargo and rustc write either.
folder_names() {
  local sysroot cargo rust
  sysroot="$(rustc --print sysroot)"
  cargo="${CARGO_HOME:-$HOME/.cargo}"
  mkdir -p "$cargo"
  rust="/rustc/$(rustc -vV | sed -n 's/^commit-hash: //p')"
  printf '%s\n' "$ROOT=/gujo-chat" "$(cd "$ROOT" && pwd -P)=/gujo-chat" \
    "$cargo=/cargo" "$(cd "$cargo" && pwd -P)=/cargo" \
    "$sysroot/lib/rustlib/src/rust=$rust" "$(cd "$sysroot" && pwd -P)/lib/rustlib/src/rust=$rust"
}

# goose-acp comes built and names the folders of its makers' server.
refuse_folder_names() { # refuse_folder_names <app>
  local found status=0
  found="$(LC_ALL=C grep -raoE --exclude=goose-acp \
    '/Users/[A-Za-z0-9._-]+/|/Volumes/[A-Za-z0-9._-]+/|/\.rustup/|/\.cargo/(registry|git)/' "$1/Contents")" || status=$?
  [[ "$status" -le 1 ]] || die "cannot search $1"
  [[ -z "$found" ]] || die "the app names folders of this Mac:"$'\n'"$(sort <<<"$found" | uniq -c)"
}

cmd_build() {
  require_macos
  local version="" no_notarize=0 unsigned=0 out_dir="$DIST"
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --no-notarize) no_notarize=1 ;;
      --unsigned) unsigned=1; no_notarize=1 ;;
      --test-out) out_dir="$DIST_TEST" ;;
      -*) die "unknown option: $1" ;;
      *)
        [[ -z "$version" ]] || die "unexpected argument: $1"
        version="$1"
        ;;
    esac
    shift
  done

  version="$(resolve_version "$version")"
  [[ -s "$ROOT/ko/release-notes/$version.ko.txt" && -s "$ROOT/ko/release-notes/$version.en.txt" ]] \
    || die "ko/release-notes/$version.ko.txt and .en.txt say what is new; write both first"
  [[ -f "$ROOT/ko/app-icon.png" ]] || die "supply the approved 1024px ko/app-icon.png before building"
  local target arch
  target="$(target_triple)"
  arch="${target%%-*}"
  [[ "$arch" == "x86_64" ]] && arch="x64"

  local use_rcodesign=0 use_notary=0 use_updater=0
  if [[ "$unsigned" -eq 0 ]]; then
    has_signing_secrets || die "Developer ID signing unavailable; run setup"
    use_rcodesign=1
    if [[ "$no_notarize" -eq 0 ]]; then
      has_notary_secrets || die "notarization unavailable; run setup"
      use_notary=1
    fi
    if has_updater_secrets; then
      use_updater=1
    fi
  fi

  # Capture source state before prepare-icon regenerates tracked build inputs.
  local commit dirty=false status
  commit="$(git rev-parse HEAD)"
  status="$(git status --porcelain)"
  [[ -z "$status" ]] || dirty=true

  # The updater archive is created only after signing and stapling. Never
  # pass updater private keys to dependency installs or the app build.
  unset TAURI_SIGNING_PRIVATE_KEY TAURI_SIGNING_PRIVATE_KEY_PASSWORD
  unset BUZZ_UPDATER_PUBLIC_KEY BUZZ_UPDATER_ENDPOINT BUZZ_UPDATER_CHANNELS
  ensure_pnpm_shim
  run_pnpm install --frozen-lockfile
  "$ROOT/ko/prepare-icon.sh"

  CONFIG_DIR="$(mktemp -d "${TMPDIR:-/tmp}/buzz-ko-config.XXXXXX")"
  local config_file="$CONFIG_DIR/config.json"
  node -e '
    const fs = require("node:fs");
    const [out, productName, version, identifier, scheme, useUpdater, pubkey, endpoint] = process.argv.slice(1);
    const config = {
      productName,
      version,
      identifier,
      bundle: {
        copyright: "GUJO Chat is based on Buzz by Block, Inc. (Apache-2.0). It is not made, endorsed or supported by Block.",
        publisher: "GUJO",
        macOS: {
          entitlements: "entitlements.plist",
          minimumSystemVersion: "12.0",
        },
      },
      plugins: {
        "deep-link": {
          desktop: { schemes: [scheme] },
        },
      },
    };
    if (useUpdater === "1") {
      config.bundle.createUpdaterArtifacts = false;
      config.plugins.updater = { pubkey, endpoints: [endpoint] };
    }
    fs.writeFileSync(out, JSON.stringify(config, null, 2) + "\n");
  ' "$config_file" "$PRODUCT_NAME" "$version" "$BUNDLE_IDENTIFIER" "$DEEP_LINK_SCHEME" \
    "$use_updater" "$( [[ "$use_updater" -eq 1 ]] && tr -d '\n' < "$UPDATER_PUB" || true )" "$UPDATER_ENDPOINT"

  local names name rust_flags="" c_flags=""
  names="$(folder_names)"
  while IFS= read -r name; do
    rust_flags+=" --remap-path-prefix=$name"
    c_flags+=" -ffile-prefix-map=$name"
  done <<<"$names"

  local build_env=(
    "RUSTFLAGS=${rust_flags# }"
    "CFLAGS=${c_flags# }"
    "CXXFLAGS=${c_flags# }"
    # In a linked worktree the buzz program would come from the main checkout, built without these names.
    "CARGO_TARGET_DIR=$ROOT/target"
    "VITE_BUZZ_DEFAULT_LANGUAGE=ko"
    "MACOSX_DEPLOYMENT_TARGET=12.0"
    "CMAKE_OSX_DEPLOYMENT_TARGET=12.0"
  )
  if [[ "$use_updater" -eq 1 ]]; then
    build_env+=(
      "BUZZ_UPDATER_PUBLIC_KEY=$(tr -d '\n' < "$UPDATER_PUB")"
      "BUZZ_UPDATER_ENDPOINT=$UPDATER_ENDPOINT"
    )
  fi

  env "${build_env[@]}" \
    npx --yes "pnpm@${PNPM_VERSION}" tauri build \
      --target "$target" \
      --bundles app \
      --no-sign \
      --config "$config_file"

  rm -rf -- "$CONFIG_DIR"
  CONFIG_DIR=""

  local app_dir app
  app_dir="$ROOT/target/$target/release/bundle/macos"
  app="$app_dir/$PRODUCT_NAME.app"
  [[ -d "$app" ]] || die "app bundle not found: $app"

  /usr/libexec/PlistBuddy -c "Set :CFBundleDisplayName $PRODUCT_NAME" "$app/Contents/Info.plist" 2>/dev/null \
    || /usr/libexec/PlistBuddy -c "Add :CFBundleDisplayName string $PRODUCT_NAME" "$app/Contents/Info.plist"
  /usr/libexec/PlistBuddy -c "Set :CFBundleName $PRODUCT_NAME" "$app/Contents/Info.plist"

  # The publisher validates the feed and signing key against the release profile. Stamp before signing.
  local plist="$app/Contents/Info.plist" product key registry
  product="$(node -p "require('./gujo-product.json').binding.product_id")"
  key="$(tr -d '\n' < "$ROOT/ko/sparkle.pub")"
  registry="$(node -p "require('./ko/store-release.json').registry_base_url")"
  plutil -replace GujoProductID -integer "$product" "$plist"
  plutil -replace SUPublicEDKey -string "$key" "$plist"
  plutil -replace SUFeedURL -string "$registry/distribution/v1/products/$product/appcast.xml" "$plist"
  plutil -replace SASourceCommit -string "$commit" "$plist"
  plutil -replace SASourceDirty -bool "$dirty" "$plist"

  local notices="$app/Contents/Resources/Notices"
  mkdir -p "$notices"
  cp LICENSE NOTICE.md NOTICE-KOREAN ko/ICON-NOTICE ko/LICENSE-goose "$notices/"
  cp public/recipient-removal/LICENSE.txt "$notices/LICENSE-recipient-removal"
  node ko/third-party-notices.mjs "$notices/THIRD-PARTY-NOTICES.txt" "$target"

  # What is new in this version, by language; the publisher reads it from the signed app.
  local language note
  for language in ko en; do
    note="$ROOT/ko/release-notes/$version.$language.txt"
    mkdir -p "$app/Contents/Resources/ReleaseNotes"
    cp "$note" "$app/Contents/Resources/ReleaseNotes/$language.txt"
  done
  refuse_folder_names "$app"

  rm -rf "$out_dir" && mkdir -p "$out_dir"
  local stem="${PRODUCT_NAME// /_}_${version}_${arch}"
  local dmg="$out_dir/$stem.dmg"

  if [[ "$use_rcodesign" -eq 1 ]]; then
    sign --for-notarization --code-signature-flags runtime \
      --entitlements-xml-file "$ROOT/src-tauri/entitlements.plist" "$app"
    codesign --verify --deep --strict --verbose=2 "$app"

    # Staple the app first so even the copy inside the DMG works offline.
    if [[ "$use_notary" -eq 1 ]]; then
      app-release-publisher notarize "$app" --profile production
    fi
    create_dmg "$app" "$dmg"
    sign "$dmg"
    codesign --verify --deep --strict --verbose=2 "$dmg"
    if [[ "$use_notary" -eq 1 ]]; then
      notarize "$dmg"
      xcrun stapler staple "$dmg"
      xcrun stapler validate "$dmg"
      spctl -a -vv --type open --context context:primary-signature "$dmg"
    fi

    if [[ "$use_updater" -eq 1 ]]; then
      local archive="$out_dir/$stem.app.tar.gz"
      (cd "$app_dir" && tar -czf "$archive" "$PRODUCT_NAME.app")
      (
        TAURI_SIGNING_PRIVATE_KEY="$(secret_field "$UPDATER_SECRET" value)"
        TAURI_SIGNING_PRIVATE_KEY_PASSWORD="$(secret_field "$UPDATER_SECRET" password)"
        export TAURI_SIGNING_PRIVATE_KEY TAURI_SIGNING_PRIVATE_KEY_PASSWORD
        "$ROOT/node_modules/.bin/tauri" signer sign "$archive"
      )
      # shellcheck disable=SC2016 # JavaScript template literals.
      node -e '
        const fs = require("node:fs");
        const path = require("node:path");
        const [dist, version, arch, repo, archive] = process.argv.slice(1);
        const name = path.basename(archive);
        const platform = arch === "x64" ? "darwin-x86_64" : "darwin-aarch64";
        fs.writeFileSync(`${dist}/latest.json`, JSON.stringify({
          version,
          pub_date: new Date().toISOString(),
          platforms: {
            [platform]: {
              signature: fs.readFileSync(`${archive}.sig`, "utf8").trim(),
              url: `https://github.com/${repo}/releases/download/ko-v${version}/${name}`,
            },
          },
        }, null, 2) + "\n");
      ' "$out_dir" "$version" "$arch" "$REPO" "$archive"
    fi
  else
    codesign --force --deep --sign - --entitlements "$ROOT/src-tauri/entitlements.plist" "$app"
    codesign --verify --deep --strict "$app"
    create_dmg "$app" "$dmg"
  fi

  echo
  echo "Built $PRODUCT_NAME $version ($target, $( [[ "$use_rcodesign" -eq 1 ]] && echo "Developer ID" || echo "ad-hoc" )):"
  ls -1 "$out_dir"
}

cmd_test_build() {
  local version="${1:-}"
  if [[ -n "$version" ]]; then
    cmd_build "$version" --unsigned --test-out
  else
    cmd_build --unsigned --test-out
  fi
}

cmd_store() {
  local stage="$1" app
  shift
  app="$ROOT/target/$(target_triple)/release/bundle/macos/$PRODUCT_NAME.app"
  [[ -d "$app" ]] || die "build the signed and notarized app first"
  # Pin the access times exactly as the coordinator does so promotion recreates the tested bytes.
  find "$app" -exec touch -a -h -d '2037-01-01T00:00:00Z' '{}' +
  if [[ "$stage" == register ]]; then set -- --channel dev "$@"; fi
  app-release-publisher "$stage" "$app" --profile production --source-repo gujo-chat \
    --source-git-dir "$ROOT" "$@"
}

cmd_publish() {
  local version tag
  version="$(resolve_version "${1:-}")"
  tag="ko-v$version"
  [[ -d "$DIST" ]] || die "nothing to publish; run '$0 build' first"

  local assets=()
  shopt -s nullglob
  assets=("$DIST"/*.dmg "$DIST"/*.app.tar.gz "$DIST"/*.app.tar.gz.sig)
  shopt -u nullglob
  [[ "${#assets[@]}" -gt 0 ]] || die "no release artifacts found in $DIST"

  gh release create "$tag" -R "$REPO" --target korean \
    --title "GUJO Chat $version" \
    --notes "GUJO Chat is based on Buzz by Block, Inc. (Apache-2.0). It is not made, endorsed or supported by Block. Download the .dmg and drag GUJO Chat to Applications." \
    "${assets[@]}"

  if [[ -f "$DIST/latest.json" ]]; then
    gh release view "$LATEST_TAG" -R "$REPO" >/dev/null 2>&1 \
      || gh release create "$LATEST_TAG" -R "$REPO" --target korean --prerelease \
           --title "GUJO Chat update feed" --notes "Auto-update manifest for GUJO Chat."
    gh release upload "$LATEST_TAG" -R "$REPO" --clobber "$DIST/latest.json"
  fi

  echo "Published https://github.com/$REPO/releases/tag/$tag"
}

case "${1:-}" in
  setup) cmd_setup ;;
  build) shift; cmd_build "$@" ;;
  test-build) shift; cmd_test_build "$@" ;;
  register|promote) cmd_store "$@" ;;
  publish) shift; cmd_publish "$@" ;;
  *) echo "Usage: $0 setup | build [version] [--no-notarize] [--unsigned] | test-build [version] | register|promote <publisher options> | publish [version]" >&2; exit 2 ;;
esac
