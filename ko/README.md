# GUJO Chat for macOS

GUJO Chat is based on Buzz by Block, Inc. (Apache-2.0). It is not made, endorsed or supported by Block.

The included [icon masters and small exports](ICON-NOTICE) are GUJO artwork.
`ko/prepare-icon.sh` generates the macOS and web icons before the build.
The bundle ID is `net.ranode.gujo-chat`; the URL scheme is `gujo-chat://`.
No earlier app data or sign-in is imported. See the [account notes](../README.md).

See [changes and credits](../NOTICE-KOREAN). Release builds fail if signing or
notarization is unavailable. The production publisher profile notarizes and staples the signed app. The
GitHub DMG is separately notarized and stapled.
Only `--unsigned` or `--no-notarize` opt out, for local testing.

## Gujo Apps releases

Use the reviewed `main` of the GUJO Chat product repository, not the
upstream tracking branch. Keep `upstream` pointed at `block/buzz-app`.
Build from a clean checkout of the queued merge, recording the full source
commit and the explicit version. The store product number is the
`binding.product_id` in [gujo-product.json](../gujo-product.json).

1. Run `./ko/build-mac.sh build <version>` with Developer ID signing and
   notarization. For the store, leave the optional GitHub updater disabled.
   Configure `app-release-publisher` with the production profile first. The build
   stamps the product feed, public key and Git revision before signing.
   [Store release settings](store-release.json) and [Sparkle public key](sparkle.pub)
   are separate from the Tauri minisign key `ko/updater.pub`. The build leaves
   the stapled `.app` in Tauri's macOS bundle directory, not a store ZIP.
2. Run `./ko/build-mac.sh register --reason '<release reason>' --json` to
   register dev. The publisher verifies the `.app`, builds the only buyer ZIP
   and signs it for the feed. Test the registered dev release in a disposable
   Mac VM, then run `./ko/build-mac.sh promote --from-release <dev-id> --sha256
   <dev-sha256> --approval '<evidence>' --reason '<release reason>' --json`
   on the same bundle. Promotion re-archives and rejects a different digest.
   Test pinned stable before requesting publication approval. Only the separate
   GitHub `publish` command uses the DMG and optional Tauri updater artifacts.
3. At release, check the commit history, messages and trailers for public
   distribution. Publish only a commit that is on the product repository's
   `main` and whose `secret-detection` job passed there: no other secret scan
   runs before this push. Fast-forward only `korean` on `dalsoop/buzz-app-korean` to
   the exact released commit using the existing authorized GitHub account.
   Verify the remote SHA and link the licence and notices at that revision.
   If the histories diverge, stop and reconcile through review. Never force
   the branch, push the product to the public fork’s upstream-tracking `main`,
   or use the GitHub binary release command for a store build.

## Store pictures

`ko/store-assets/` holds the pictures of the product page, each under its name on
the store server (`/products/298/content-assets/media/<name>`). The page's icon is
`ko/app-icon.png`. Commit a new picture here under a new name before it is uploaded,
and remove the one it replaces.

## 빠른 빌드 (로컬 비서명 / ad-hoc)

```bash
./ko/build-mac.sh build 1.0.26 --unsigned
```

## Developer ID 서명·공증 빌드

Set the following environment variables to absolute file paths outside this
checkout. These are inputs for `sops`, `rcodesign` and `xcrun notarytool`;
never pass decrypted key material on the command line or commit it.

- `SOPS_AGE_KEY_FILE`: local age identity for the encrypted inputs.
- `BUZZ_KO_SIGNING_FILE`: SOPS file with `private_key_pem` and `certificate_pem`.
- `BUZZ_KO_NOTARY_FILE`: SOPS file with `p8`, `key_id` and `issuer_id`.
- `BUZZ_KO_UPDATER_FILE`: leave unset for Gujo Apps. A separate distribution
  may supply a SOPS file with `value`, `password` and `pubkey` for its updater.

Validate those inputs with `./ko/build-mac.sh setup` before building.

```bash
# 서명만 (공증 생략)
./ko/build-mac.sh build 1.0.26 --no-notarize

# 서명 + Apple 공증
./ko/build-mac.sh build 1.0.26
```

Write what is new for users in `ko/release-notes/<version>.ko.txt` and
`ko/release-notes/<version>.en.txt` first. The build puts both into the app, and the
store shows them.

The separate GitHub DMG goes to `ko/dist/`. There is no local store ZIP.
기기 목록이 필요하면 `ko/devices.example.json`을 `ko/devices.json`으로 복사해 사용하세요(`ko/devices.json`은 gitignore 대상).
