# GUJO Chat for macOS

GUJO Chat is based on Buzz by Block, Inc. (Apache-2.0). It is not made, endorsed or supported by Block.

The included [icon masters and small exports](ICON-NOTICE) are GUJO artwork.
`ko/prepare-icon.sh` generates the macOS and web icons before the build.
The bundle ID is `net.ranode.gujo-chat`; the URL scheme is `gujo-chat://`.
No earlier app data or sign-in is imported. See the [account notes](../README.md).

See [changes and credits](../NOTICE-KOREAN). Release builds fail if signing or
notarization is unavailable. The app is notarized and stapled before creating
both archives; the signed DMG is then separately notarized and stapled.
Only `--unsigned` or `--no-notarize` opt out, for local testing.

## Gujo Apps releases

Use the reviewed `main` of the GUJO Chat product repository, not the
upstream tracking branch. Keep `upstream` pointed at `block/buzz-app`.
Build from a clean checkout of the queued merge, recording the full source
commit and the explicit version. The store product number is the
`binding.product_id` in [gujo-product.json](../gujo-product.json).

1. Run `./ko/build-mac.sh build <version>` with Developer ID signing and
   notarization. For the store, leave the optional GitHub updater disabled.
   Check the extracted ZIP contains one `GUJO Chat.app` with the expected
   bundle ID, version, copyright notices and signature. Verify the stapled
   ticket and Gatekeeper assessment on that copy, not just the build tree.
2. Distribute the ZIP through Gujo Apps. Use `app-release-publisher publish-file`
   with the product number, version, build, source commit and source checkout.
   The publisher checks the remote `main` and signs the archive for the feed;
   it does not check Apple signing for a file. Test the registered dev release
   in a disposable Mac VM. Reuse the tested bytes for stable, compare SHA-256,
   test the pinned stable release again, then request publication approval.
   Updates are delivered by Gujo Cloud Apps, not the Tauri in-app updater.
3. At release, check the commit history, messages and trailers for public
   distribution. Fast-forward only `korean` on `dalsoop/buzz-app-korean` to
   the exact released commit using the existing authorized GitHub account.
   Verify the remote SHA and link the licence and notices at that revision.
   If the histories diverge, stop and reconcile through review. Never force
   the branch, push the product to the public fork’s upstream-tracking `main`,
   or use the GitHub binary release command for a store build.

## 빠른 빌드 (로컬 비서명 / ad-hoc)

```bash
./ko/build-mac.sh build 1.0.14 --unsigned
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
./ko/build-mac.sh build 1.0.14 --no-notarize

# 서명 + Apple 공증
./ko/build-mac.sh build 1.0.14
```

산출물은 `ko/dist/`에 생성됩니다 (`GUJO_Chat_<version>_aarch64.dmg`, `.zip`).
기기 목록이 필요하면 `ko/devices.example.json`을 `ko/devices.json`으로 복사해 사용하세요(`ko/devices.json`은 gitignore 대상).
