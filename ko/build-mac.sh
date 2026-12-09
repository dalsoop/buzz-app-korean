#!/usr/bin/env bash
# Build, sign, notarize, and publish the Korean "Buzz KO" macOS app (buzz-app-korean).
#
# Fork-only (dalsoop/buzz-app-korean, branch `korean`). Uses an isolated bundle
# identity (`xyz.block.buzz.desktop.ko`, deep-link `buzz-ko://`) so Buzz KO
# installs beside the official Buzz without sharing its bundle ID, keychain
# entries, deep-link scheme, or app data directory.
#
# Signing follows the unattended Mac release setup (no keychain, so it works
# over SSH and from timers): every key comes from principal-secrets-mono via
# sops, is written only to a 0600 file in a 0700 temp dir for the one command
# that needs it, and is removed when the build ends.
#   - code signing: rcodesign with developer-id-application (PEM key + cert)
#   - notarization: notarytool --key with app-store-connect-api-key
#   - updater:      buzz-ko-tauri-updater-key (optional; public half is ko/updater.pub)
#
# Usage:
#   ko/build-mac.sh setup
#   ko/build-mac.sh build [version] [--no-notarize] [--unsigned]
#   ko/build-mac.sh test-build [version]
#   ko/build-mac.sh publish [version]
#
# `version` defaults to the latest semver git tag (e.g. v1.0.14 -> 1.0.14),
# falling back to src-tauri/tauri.conf.json.

set -euo pipefail

REPO="dalsoop/buzz-app-korean"
PRODUCT_NAME="Buzz KO"
BUNDLE_IDENTIFIER="xyz.block.buzz.desktop.ko"
DEEP_LINK_SCHEME="buzz-ko"
LATEST_TAG="buzz-ko-latest"
UPDATER_ENDPOINT="https://github.com/$REPO/releases/download/$LATEST_TAG/latest.json"
SECRETS_REPO="${BUZZ_KO_SECRETS_REPO:-$HOME/.environment-secret-broker/principal-secrets-mono}"
UPDATER_SECRET="secrets/macbook-tools/buzz-ko-tauri-updater-key.enc.yaml"
SIGNING_SECRET="secrets/macbook-tools/developer-id-application.enc.yaml"
NOTARY_SECRET="secrets/macbook-tools/app-store-connect-api-key.enc.yaml"
SOPS_IDENTITY="${SOPS_AGE_KEY_FILE:-$HOME/.config/sops/age/$(hostname -s)-se.txt}"
PNPM_VERSION="11.28.8"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST="$ROOT/ko/dist"
DIST_TEST="$ROOT/ko/dist-test"
UPDATER_PUB="$ROOT/ko/updater.pub"
cd "$ROOT"

export PATH="$HOME/.cargo/bin:$HOME/.local/bin:$PATH"

KEY_DIR=""
SHIM_DIR=""
CONFIG_FILE=""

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
    local tag
    tag="$(git describe --tags --abbrev=0 2>/dev/null || true)"
    tag="${tag#v}"
    if [[ "$tag" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
      version="$tag"
    else
      version="$(node -p "require('./src-tauri/tauri.conf.json').version")"
    fi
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

# Decrypt one field of a principal-secrets-mono value file to stdout. Callers
# capture it or redirect it into a private temp file; it never reaches argv,
# logs, or the terminal.
secret_field() { # secret_field <value-file> <field>
  SOPS_AGE_KEY_FILE="$SOPS_IDENTITY" \
    sops decrypt --extract "[\"$2\"]" "$SECRETS_REPO/$1"
}

has_signing_secrets() {
  [[ -f "$SOPS_IDENTITY" ]] \
    && [[ -f "$SECRETS_REPO/$SIGNING_SECRET" ]] \
    && command -v sops >/dev/null 2>&1 \
    && command -v rcodesign >/dev/null 2>&1
}

has_notary_secrets() {
  [[ -f "$SOPS_IDENTITY" ]] \
    && [[ -f "$SECRETS_REPO/$NOTARY_SECRET" ]] \
    && command -v sops >/dev/null 2>&1 \
    && xcrun notarytool --version >/dev/null 2>&1
}

has_updater_secrets() {
  [[ -f "$SOPS_IDENTITY" ]] \
    && [[ -f "$SECRETS_REPO/$UPDATER_SECRET" ]] \
    && [[ -f "$UPDATER_PUB" ]] \
    && command -v sops >/dev/null 2>&1
}

# A 0700 directory holding this build's key files; removed on exit.
private_dir() {
  [[ -n "$KEY_DIR" ]] || { KEY_DIR="$(mktemp -d)"; chmod 700 "$KEY_DIR"; }
  echo "$KEY_DIR"
}

cleanup() {
  [[ -z "$KEY_DIR" ]] || rm -rf "$KEY_DIR"
  [[ -z "$SHIM_DIR" ]] || rm -rf "$SHIM_DIR"
  [[ -z "$CONFIG_FILE" ]] || rm -f "$CONFIG_FILE"
}
trap cleanup EXIT

cmd_setup() {
  require_macos
  command -v node >/dev/null 2>&1 || die "node not on PATH"
  command -v npx >/dev/null 2>&1 || die "npx not on PATH"
  command -v cargo >/dev/null 2>&1 || die "cargo not on PATH"
  command -v rcodesign >/dev/null 2>&1 || die "rcodesign not on PATH"
  command -v sops >/dev/null 2>&1 || die "sops not on PATH"
  xcrun notarytool --version >/dev/null 2>&1 || die "notarytool missing"

  local f field
  for f in \
    "$SIGNING_SECRET:private_key_pem" \
    "$SIGNING_SECRET:certificate_pem" \
    "$NOTARY_SECRET:p8" \
    "$NOTARY_SECRET:key_id" \
    "$NOTARY_SECRET:issuer_id"; do
    field="${f##*:}"; f="${f%:*}"
    secret_field "$f" "$field" >/dev/null || die "cannot decrypt $f#$field (identity $SOPS_IDENTITY)"
    echo "ok  $f#$field"
  done

  if has_updater_secrets; then
    secret_field "$UPDATER_SECRET" value >/dev/null || die "cannot decrypt $UPDATER_SECRET#value"
    [[ "$(secret_field "$UPDATER_SECRET" pubkey)" == "$(tr -d '\n' < "$UPDATER_PUB")" ]] \
      || die "ko/updater.pub does not match $UPDATER_SECRET#pubkey"
    echo "ok  $UPDATER_SECRET (updater enabled)"
  else
    echo "warn $UPDATER_SECRET not present — builds will succeed without auto-updater artifacts"
  fi
  echo "Setup complete."
}

create_dmg() {
  local app="$1" dmg="$2"
  local stage
  stage="$(mktemp -d)"
  ditto "$app" "$stage/$PRODUCT_NAME.app"
  ln -s /Applications "$stage/Applications"
  hdiutil create -quiet -volname "$PRODUCT_NAME" -srcfolder "$stage" -format UDZO -ov "$dmg"
  rm -rf "$stage"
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
  local target arch
  target="$(target_triple)"
  arch="${target%%-*}"
  [[ "$arch" == "x86_64" ]] && arch="x64"

  local use_rcodesign=0 use_notary=0 use_updater=0
  if [[ "$unsigned" -eq 0 ]]; then
    if has_signing_secrets; then
      use_rcodesign=1
    else
      echo "warn: rcodesign signing credentials unavailable; falling back to ad-hoc signing (--unsigned)" >&2
      unsigned=1
      no_notarize=1
    fi
  fi

  if [[ "$use_rcodesign" -eq 1 && "$no_notarize" -eq 0 ]]; then
    if has_notary_secrets; then
      use_notary=1
    else
      echo "warn: notarytool credentials unavailable; skipping notarization" >&2
    fi
  fi

  if [[ "$use_rcodesign" -eq 1 ]] && has_updater_secrets; then
    use_updater=1
    TAURI_SIGNING_PRIVATE_KEY="$(secret_field "$UPDATER_SECRET" value)" \
      || die "cannot decrypt $UPDATER_SECRET#value"
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD="$(secret_field "$UPDATER_SECRET" password)" \
      || die "cannot decrypt $UPDATER_SECRET#password"
    export TAURI_SIGNING_PRIVATE_KEY TAURI_SIGNING_PRIVATE_KEY_PASSWORD
  fi

  ensure_pnpm_shim
  run_pnpm install --frozen-lockfile

  CONFIG_FILE="$(mktemp "${TMPDIR:-/tmp}/buzz-ko-config.XXXXXX.json")"
  node -e '
    const fs = require("node:fs");
    const [out, productName, version, identifier, scheme, useUpdater, pubkey, endpoint] = process.argv.slice(1);
    const config = {
      productName,
      version,
      identifier,
      app: {
        windows: [{ title: productName }],
      },
      bundle: {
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
      config.bundle.createUpdaterArtifacts = true;
      config.plugins.updater = { pubkey, endpoints: [endpoint] };
    }
    fs.writeFileSync(out, JSON.stringify(config, null, 2) + "\n");
  ' "$CONFIG_FILE" "$PRODUCT_NAME" "$version" "$BUNDLE_IDENTIFIER" "$DEEP_LINK_SCHEME" \
    "$use_updater" "$( [[ "$use_updater" -eq 1 ]] && tr -d '\n' < "$UPDATER_PUB" || true )" "$UPDATER_ENDPOINT"

  local build_env=(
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
      --config "$CONFIG_FILE"

  rm -f "$CONFIG_FILE"
  CONFIG_FILE=""

  local app_dir app
  app_dir="$ROOT/target/$target/release/bundle/macos"
  app="$app_dir/$PRODUCT_NAME.app"
  [[ -d "$app" ]] || die "app bundle not found: $app"

  /usr/libexec/PlistBuddy -c "Set :CFBundleDisplayName $PRODUCT_NAME" "$app/Contents/Info.plist" 2>/dev/null \
    || /usr/libexec/PlistBuddy -c "Add :CFBundleDisplayName string $PRODUCT_NAME" "$app/Contents/Info.plist"
  /usr/libexec/PlistBuddy -c "Set :CFBundleName $PRODUCT_NAME" "$app/Contents/Info.plist"

  rm -rf "$out_dir" && mkdir -p "$out_dir"
  local dmg="$out_dir/Buzz_KO_${version}_${arch}.dmg"
  local zip="$out_dir/Buzz_KO_${version}_${arch}.zip"

  if [[ "$use_rcodesign" -eq 1 ]]; then
    local keys
    keys="$(private_dir)"
    (
      umask 077
      secret_field "$SIGNING_SECRET" private_key_pem >"$keys/signing-key.pem"
      secret_field "$SIGNING_SECRET" certificate_pem >"$keys/signing-cert.pem"
      if [[ "$use_notary" -eq 1 ]]; then
        secret_field "$NOTARY_SECRET" p8 >"$keys/notary.p8"
      fi
    )

    # rcodesign signs nested Mach-O code inside-out, with hardened runtime and a
    # secure timestamp; entitlements go on the main executable.
    rcodesign sign --for-notarization --code-signature-flags runtime \
      --pem-file "$keys/signing-key.pem" --pem-file "$keys/signing-cert.pem" \
      --entitlements-xml-file "$ROOT/src-tauri/entitlements.plist" "$app"
    codesign --verify --deep --strict --verbose=2 "$app"

    create_dmg "$app" "$dmg"
    rcodesign sign --pem-file "$keys/signing-key.pem" --pem-file "$keys/signing-cert.pem" "$dmg"

    if [[ "$use_notary" -eq 1 ]]; then
      echo "Notarizing (this can take several minutes)…"
      xcrun notarytool submit "$dmg" --wait \
        --key "$keys/notary.p8" \
        --key-id "$(secret_field "$NOTARY_SECRET" key_id)" \
        --issuer "$(secret_field "$NOTARY_SECRET" issuer_id)"
      rm -rf "$KEY_DIR"
      KEY_DIR=""
      xcrun stapler staple "$dmg"
      xcrun stapler staple "$app"
      spctl --assess --type execute --verbose=4 "$app"
    else
      rm -rf "$KEY_DIR"
      KEY_DIR=""
    fi

    ditto -c -k --keepParent "$app" "$zip"

    if [[ "$use_updater" -eq 1 ]]; then
      local archive="$out_dir/Buzz_KO_${version}_${arch}.app.tar.gz"
      (cd "$app_dir" && tar -czf "$archive" "$PRODUCT_NAME.app")
      run_pnpm tauri signer sign "$archive"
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
    ditto -c -k --keepParent "$app" "$zip"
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
    --title "Buzz KO $version" \
    --notes "Korean build of Buzz $version. Download the .dmg and drag Buzz KO to Applications." \
    "${assets[@]}"

  if [[ -f "$DIST/latest.json" ]]; then
    gh release view "$LATEST_TAG" -R "$REPO" >/dev/null 2>&1 \
      || gh release create "$LATEST_TAG" -R "$REPO" --target korean --prerelease \
           --title "Buzz KO update feed" --notes "Auto-update manifest for Buzz KO."
    gh release upload "$LATEST_TAG" -R "$REPO" --clobber "$DIST/latest.json"
  fi

  echo "Published https://github.com/$REPO/releases/tag/$tag"
}

case "${1:-}" in
  setup) cmd_setup ;;
  build) shift; cmd_build "$@" ;;
  test-build) shift; cmd_test_build "$@" ;;
  publish) shift; cmd_publish "$@" ;;
  *) echo "Usage: $0 setup | build [version] [--no-notarize] [--unsigned] | test-build [version] | publish [version]" >&2; exit 2 ;;
esac
