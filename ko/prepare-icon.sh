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
for file in icon.ico icon.png 128x128.png 128x128@2x.png; do
  cp "$stage/$file" "src-tauri/icons/$file"
done
# Keep the small-size drawing at 16 and 32 pixels, including 16pt Retina.
icons="$stage/App.iconset"
mkdir "$icons"
for size in 16 32 128 256 512; do
  for factor in 1 2; do
    px=$((size * factor))
    suffix=""
    if [[ "$factor" == 2 ]]; then suffix="@2x"; fi
    target="$icons/icon_${size}x${size}${suffix}.png"
    case "$px" in
      16|32) cp "ko/app-icon-$px.png" "$target" ;;
      1024) cp "$source_icon" "$target" ;;
      *) sips -z "$px" "$px" "$source_icon" --out "$target" >/dev/null ;;
    esac
  done
done
iconutil -c icns "$icons" -o src-tauri/icons/icon.icns
cp ko/app-icon-32.png src-tauri/icons/32x32.png
cp ko/app-icon-32.png public/favicon.png
cp "$stage/128x128@2x.png" public/app-icon.png
sips -z 180 180 "$source_icon" --out public/apple-touch-icon.png >/dev/null
