# GUJO Chat for macOS

GUJO Chat is based on Buzz by Block, Inc. (Apache-2.0). It is not made, endorsed or supported by Block.

The included [icon masters and small exports](ICON-NOTICE) are GUJO artwork.
`ko/prepare-icon.sh` generates the macOS and web icons before the build.
The bundle ID is `net.ranode.gujo-chat`; the URL scheme is `gujo-chat://`.
No earlier app data or sign-in is imported. See the [account notes](../README.md).

See [changes and credits](../NOTICE-KOREAN).

## A trial on this Mac

```bash
ko/build-mac.sh test-build     # this checkout, signed ad hoc; prints the path of the app
```

## Gujo Apps releases

Use the reviewed `main` of the GUJO Chat product repository, not the upstream tracking branch. Keep `upstream` pointed at
`block/buzz-app`. The store product number is the `binding.product_id` in [gujo-product.json](../gujo-product.json).

1. In the change that goes to `main`: raise `version` in `src-tauri/tauri.conf.json`, and write what is new for the people
   who use the app in `ko/release-notes/<version>.ko.txt` and `ko/release-notes/<version>.en.txt`, plain text. The store and
   its app show each reader the text in their language. The build stops without them.
2. On the release host, with an empty folder that has 25 GB free:

   ```bash
   ko/build-mac.sh release <commit of main> <folder>
   ```

   It builds from a clean clone, stamps product, feed, public key and commit, signs, notarizes, pushes the tag
   `<version>-gujo.<N>` and hands the ZIP to the release pipeline. The pipeline checks all of it again, registers the ZIP
   for our own Macs (dev) and installs and starts it in a disposable Mac: a normal window must come within 20 seconds, and no
   macOS permission window. The head of [the script](build-mac.sh) names its parts, also a signed build that is registered
   nowhere.
3. Our own Macs take the dev release when the person quits the app. Try it there.
4. `build-pipeline release promote 298 <dev release id>` sends the same bytes on to buyers. The pipeline tests them again as a
   buyer gets them and asks for the release approval. The id stands in `build-pipeline release status`.
5. When the release is approved, publish its source. Check the commit history, messages and trailers for public
   distribution. Publish only a commit that is on the product repository's `main` and whose `secret-detection` job passed
   there: no other secret scan runs before this push. Fast-forward only `korean` on `dalsoop/buzz-app-korean` to the exact
   released commit using the existing authorized GitHub account, and verify the remote SHA. If the histories diverge, stop and
   reconcile through review. Never force the branch or push the product to the public fork's upstream-tracking `main`.
6. After that push, let the licence links of the store page name the released commit. Read the page first and keep that copy,
   compare it again right before writing, because the write replaces the whole page, and read it back.

### What the pipeline does not do

| By hand | When |
| --- | --- |
| The unit suite (`pnpm vitest run`). The product repository's own CI runs only the secret scan. | Before the change of step 1 is merged. |
| The update from the version before, and back, with saved data, in a disposable Mac. The pipeline installs only on a Mac without the app. | When a version changes what the app saves ([Beta → Stable](../AGENTS.md#product-rules)). |
| A copy of the app's data on our own Macs: `GUJO Chat` and `net.ranode.gujo-chat` in `~/Library/Application Support`, `~/Library/WebKit/net.ranode.gujo-chat`, `~/.gujo-chat` and `~/Library/Preferences/net.ranode.gujo-chat.plist`. It holds conversations and keys. | Before step 2, in the same case. |
| The question whether the chat server needs a change first. There is no fixed order between server and app. | Before step 2. |
| Taking a version back. `app-release-publisher recall` does it for a dev release and one that waits for approval; an approved one is recalled by an operator in the store. | When a release is faulty. |

The Android app has its own repository and its own steps.

## Store pictures

`ko/store-assets/` holds the pictures of the product page, each under its name on
the store server (`/products/298/content-assets/media/<name>`). The page's icon is
`ko/app-icon.png`. Commit a new picture here under a new name before it is uploaded,
and remove the one it replaces.
