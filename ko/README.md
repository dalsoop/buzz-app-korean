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

## 빠른 빌드 (로컬 비서명 / ad-hoc)

```bash
./ko/build-mac.sh build 1.0.14 --unsigned
```

## Developer ID 서명·공증 빌드

`rcodesign` + `sops` + `xcrun notarytool`을 사용해 로그인 키체인 없이 무인 서명/공증을 지원합니다.
`BUZZ_KO_SECRETS_REPO`(기본 `~/.environment-secret-broker/principal-secrets-mono`)에 다음 암호화 파일이 있으면 자동으로 사용합니다:

- `secrets/macbook-tools/developer-id-application.enc.yaml` (코드 서명 PEM 키/인증서)
- `secrets/macbook-tools/app-store-connect-api-key.enc.yaml` (공증용 App Store Connect API 키)
- `secrets/macbook-tools/buzz-ko-tauri-updater-key.enc.yaml` (선택: Tauri 업데이터 서명 키)

```bash
# 서명만 (공증 생략)
./ko/build-mac.sh build 1.0.14 --no-notarize

# 서명 + Apple 공증
./ko/build-mac.sh build 1.0.14
```

산출물은 `ko/dist/`에 생성됩니다 (`GUJO_Chat_<version>_aarch64.dmg`, `.zip`).
기기 목록이 필요하면 `ko/devices.example.json`을 `ko/devices.json`으로 복사해 사용하세요(`ko/devices.json`은 gitignore 대상).
