#!/usr/bin/env bash
# Build and release the "GUJO Chat" macOS app (Apple silicon). One command releases:
#
#   ko/build-mac.sh release <commit> <folder>    <commit> is on main; <folder> is new or empty, with 25 GB free
#
# It builds the commit, signs and notarizes the app, pushes the tag <version>-gujo.<N> and hands the ZIP to the release
# pipeline, which registers it for our own Macs (channel dev) and tries the install in a disposable Mac. N is the next free
# number and becomes CFBundleVersion; the version stands in src-tauri/tauri.conf.json. A run that broke off is started again
# with the same commit and a new folder. Buyers get the very same bytes later; README.md, "Gujo Apps releases", has the steps.
#
# Its parts, alone:
#
#   ko/build-mac.sh build <commit> <folder>                    the unsigned app, from a clean clone; any pushed commit
#   ko/build-mac.sh sign <App.app> <commit> <N> <folder>       stamps, signs, notarizes, ZIP and .sha256
#   ko/build-mac.sh hand-over <ZIP> <commit> <SHA-256>         tag and pipeline, for a ZIP of `sign` that was tried first;
#                                                              the SHA-256 is that of the file somebody tried
#   ko/build-mac.sh test-build                                 this checkout, signed ad hoc, for a trial on this Mac
#
# The keys stay in the profile of the release publisher; nothing here reads or prints one.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
APP_NAME="GUJO Chat.app"
BUNDLE_ID=net.ranode.gujo-chat
EXECUTABLE="GUJO Chat"
PROFILE=production
PNPM="pnpm@12.29.0"
TARGET=aarch64-apple-darwin
TURN=() # a release build waits for its turn: one heavy build at a time on the release host
export PATH="$HOME/.cargo/bin:$HOME/.local/bin:$PATH"

die() { echo "build-mac: $*" >&2; exit 1; }
full_sha() { [[ $1 =~ ^[0-9a-f]{40}$ ]] || die "give the full 40-character commit, not '$1'"; }
plist() { /usr/libexec/PlistBuddy -c "Print :$2" "$1/Contents/Info.plist"; }
origin() { git -C "$ROOT" remote get-url origin; }
product() { node -p 'require(process.argv[1]).binding.product_id' "$ROOT/gujo-product.json"; }
# The physical path: signing through a symbolic link can miss programs inside the app.
empty_folder() { mkdir -p "$1"; [[ -z "$(ls -A "$1")" ]] || die "$1 is not empty"; (cd "$1" && pwd -P); }

# The names of this Mac's folders are not for the people who get the app. Prints what stands for each folder, a
# "folder=name" in each line, also for the folder behind a link: Cargo and rustc write either.
folder_names() { # folder_names <src>
  local src=$1 sysroot cargo rust
  sysroot="$(rustc --print sysroot)"
  cargo="${CARGO_HOME:-$HOME/.cargo}"
  mkdir -p "$cargo"
  rust="/rustc/$(rustc -vV | sed -n 's/^commit-hash: //p')"
  printf '%s\n' "$src=/gujo-chat" "$(cd "$src" && pwd -P)=/gujo-chat" \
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

# Builds the app of checkout $1 and puts the legal notices and the release notes of its version into it.
compile() {
  local src=$1 app="$1/target/$TARGET/release/bundle/macos/$APP_NAME" shim="$1/target/release-tools" version language
  local names name rust_flags="" c_flags=""
  version="$(node -p 'require(process.argv[1]).version' "$src/src-tauri/tauri.conf.json")"
  [[ -s "$src/ko/release-notes/$version.ko.txt" && -s "$src/ko/release-notes/$version.en.txt" ]] \
    || die "ko/release-notes/$version.ko.txt and .en.txt say what is new; write both first"
  (
    cd "$src"
    # No setting of the caller's shell gets into the app.
    unset "${!BUZZ_@}" "${!VITE_@}" "${!TAURI_@}"
    # In a linked worktree the buzz program would come from the main checkout, built without these names.
    export CARGO_TARGET_DIR="$src/target"
    export VITE_BUZZ_DEFAULT_LANGUAGE=ko MACOSX_DEPLOYMENT_TARGET=12.0 CMAKE_OSX_DEPLOYMENT_TARGET=12.0
    names="$(folder_names "$src")"
    while IFS= read -r name; do
      rust_flags+=" --remap-path-prefix=$name"
      c_flags+=" -ffile-prefix-map=$name"
    done <<<"$names"
    export RUSTFLAGS="${rust_flags# }" CFLAGS="${c_flags# }" CXXFLAGS="${c_flags# }"
    # Tauri's own build command calls `pnpm` too; an older one on this Mac must not answer.
    mkdir -p "$shim"
    printf '#!/bin/bash\nexec npx --yes %s "$@"\n' "$PNPM" >"$shim/pnpm"
    chmod +x "$shim/pnpm"
    export PATH="$shim:$PATH"
    pnpm install --frozen-lockfile
    ko/prepare-icon.sh
    ${TURN[@]+"${TURN[@]}"} pnpm tauri build --target "$TARGET" --bundles app --no-sign
  ) >&2
  mkdir -p "$app/Contents/Resources/Notices" "$app/Contents/Resources/ReleaseNotes"
  (
    cd "$src"
    export PATH="$shim:$PATH"
    cp LICENSE NOTICE.md NOTICE-KOREAN ko/ICON-NOTICE ko/LICENSE-goose "$app/Contents/Resources/Notices/"
    cp public/recipient-removal/LICENSE.txt "$app/Contents/Resources/Notices/LICENSE-recipient-removal"
    node ko/third-party-notices.mjs "$app/Contents/Resources/Notices/THIRD-PARTY-NOTICES.txt" "$TARGET"
  ) >&2
  for language in ko en; do
    cp "$src/ko/release-notes/$version.$language.txt" "$app/Contents/Resources/ReleaseNotes/$language.txt"
  done
  refuse_folder_names "$app"
  echo "$app"
}

build() {
  local commit=$1 src app
  full_sha "$commit"
  src="$(empty_folder "$2")/src"
  git clone --quiet --no-checkout "$(origin)" "$src"
  git -C "$src" checkout --quiet --detach "$commit"
  TURN=(/usr/bin/lockf -k /usr/local/ci-runner/heavy.lock)
  app="$(set -e; compile "$src")"
  [[ -z "$(git -C "$src" status --porcelain)" ]] || die "the build changed tracked files"
  echo "$app"
}

test_build() {
  local app
  app="$(set -e; compile "$ROOT")"
  codesign --force --deep --sign - --entitlements "$ROOT/src-tauri/entitlements.plist" "$app"
  codesign --verify --deep --strict "$app"
  echo "$app"
}

# The store finds the update by these stamps, and the pipeline refuses a ZIP in which one is missing or differs.
stamp() {
  local info="$1/Contents/Info.plist" commit=$2 number=$3 registry
  registry="$(node -p 'require(process.argv[1]).registry_base_url' "$ROOT/ko/store-release.json")"
  plutil -replace CFBundleVersion -string "$number" "$info"
  plutil -replace GujoProductID -integer "$(product)" "$info"
  plutil -replace SUPublicEDKey -string "$(tr -d '\n' <"$ROOT/ko/sparkle.pub")" "$info"
  plutil -replace SUFeedURL -string "$registry/distribution/v1/products/$(product)/appcast.xml" "$info"
  plutil -replace SASourceCommit -string "$commit" "$info"
  plutil -replace SASourceDirty -bool false "$info"
}

sign() {
  local built=$1 commit=$2 number=$3 out app name language
  full_sha "$commit"
  [[ $number =~ ^[1-9][0-9]{0,8}$ ]] || die "the number must be a positive integer, not '$number'"
  [[ "$(plist "$built" CFBundleIdentifier) $(plist "$built" CFBundleExecutable)" == "$BUNDLE_ID $EXECUTABLE" ]] \
    || die "$built is another app"
  # The publisher sends these two texts to the store. It says nothing when one is missing, and the store shows no news.
  for language in ko en; do
    grep -q '[^[:space:]]' "$built/Contents/Resources/ReleaseNotes/$language.txt" 2>/dev/null \
      || die "$built has no text in Contents/Resources/ReleaseNotes/$language.txt"
  done
  out="$(empty_folder "$4")"
  app="$out/stage/$APP_NAME"
  mkdir "$out/stage"
  ditto "$built" "$app"
  stamp "$app" "$commit" "$number"
  # The rights of the commit that is signed, not of the checkout that runs this script.
  git -C "$ROOT" show "$commit:src-tauri/entitlements.plist" >"$out/entitlements.plist"
  app-release-publisher sign "$app" --profile "$PROFILE" --entitlements "$out/entitlements.plist" --json >"$out/sign.json" \
    || die "signing failed: $out/sign.json"
  app-release-publisher notarize "$app" --profile "$PROFILE" --json >"$out/notarize.json" || die "notarization failed: $out/notarize.json"
  # A shell that keeps new files to one person must not give buyers an app that only one account can open.
  chmod -R u+rwX,go+rX "$app"
  name="gujo-chat-$(plist "$app" CFBundleShortVersionString)-gujo.$number-macos-aarch64.zip"
  # Without these flags the ZIP carries "._" files, and Finder unpacks them into the app, which breaks its seal.
  ditto -c -k --norsrc --noextattr --noacl --keepParent "$app" "$out/$name"
  (cd "$out" && shasum -a 256 "$name" >"$name.sha256")
  # The check of the notarization made this copy known to macOS, which would open it for gujo-chat:// links.
  /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -u "$app"
  echo "$out/$name"
}

on_main() {
  full_sha "$1"
  git -C "$ROOT" fetch --quiet origin main
  git -C "$ROOT" merge-base --is-ancestor "$1" FETCH_HEAD || die "$1 is not on main"
}

hand_over() {
  local zip=$1 commit=$2 tag
  on_main "$commit"
  tag="$(basename "$zip" -macos-aarch64.zip)"
  git -C "$ROOT" push --quiet origin "$commit:refs/tags/${tag#gujo-chat-}"
  build-pipeline release start-signed-zip "$(product)" "$zip" --json
}

# The number of a commit that has a tag already, else the next one. 1 is not used: the releases before this way have the
# version as their build number ("1.0.24"), and a Mac takes only a higher one.
number_for() {
  git ls-remote --tags "$(origin)" 'refs/tags/*-gujo.*' \
    | sed -nE 's|^([0-9a-f]{40}).*-gujo\.([1-9][0-9]*)$|\1 \2|p' \
    | awk -v c="$1" 'BEGIN { last = 1 } $1 == c { mine = $2 } $2 > last { last = $2 } END { print mine ? mine : last + 1 }'
}

release() {
  local commit=$1 folder number app zip
  on_main "$commit"
  folder="$(empty_folder "$2")"
  number="$(number_for "$commit")"
  # bash turns -e off inside $( ).
  app="$(set -e; build "$commit" "$folder/build")"
  zip="$(set -e; sign "$app" "$commit" "$number" "$folder/signed")"
  hand_over "$zip" "$commit"
}

case "${1:-} $#" in
  "release 3") release "$2" "$3" ;;
  "build 3") build "$2" "$3" ;;
  "sign 5") sign "$2" "$3" "$4" "$5" ;;
  "hand-over 4")
    [[ "$(shasum -a 256 "$2" | cut -d ' ' -f 1)" == "$4" ]] || die "$2 is not the file that was tried"
    hand_over "$2" "$3"
    ;;
  "test-build 1") test_build ;;
  *) sed -n '2,/^set /{/^set /d;s/^# \{0,1\}//;p;}' "$0" >&2; exit 64 ;;
esac
