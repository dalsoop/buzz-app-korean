#!/usr/bin/env bash
# Generate every packaged icon from the approved app artwork, never upstream's.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
source_icon=ko/app-icon.png
[[ -f "$source_icon" ]] || { printf 'Missing approved %s\n' "$source_icon" >&2; exit 1; }
metadata="$(sips -g format -g pixelWidth -g pixelHeight "$source_icon")"
for property in 'format: png' 'pixelWidth: 1024' 'pixelHeight: 1024'; do
  grep -Fq "$property" <<<"$metadata" || { printf 'Expected a 1024px square PNG\n' >&2; exit 1; }
done
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
node_modules/.bin/tauri icon "$source_icon" --output "$stage"
for file in icon.icns icon.ico icon.png 32x32.png 128x128.png 128x128@2x.png; do
  cp "$stage/$file" "src-tauri/icons/$file"
done
cp "$stage/32x32.png" public/favicon.png
cp "$stage/128x128@2x.png" public/app-icon.png
sips -z 180 180 "$source_icon" --out public/apple-touch-icon.png >/dev/null
