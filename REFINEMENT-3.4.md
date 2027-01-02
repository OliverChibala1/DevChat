# DevChat 3.4.0 release candidate

This branch is for local review. The existing [web app](https://devchat-oliver.vercel.app/), [Android downloads](https://devchat-android.vercel.app/) and [signed 3.3.1 release](https://github.com/OliverChibala1/DevChat/releases/tag/v3.3.1) remain the public versions until a separate release is approved. The safety checkpoint is `checkpoint/working-3.3.1` at `e0f300b`.

## What changed

- The landing page footer reads “© 2027 Oliver Chibala. All rights reserved.” About DevChat keeps the owner credit. The chat footer shows connectivity.
- [The SVG](brand/devchat.svg) drives the [mask preview](brand/launcher-preview.png), Android resource layers, themed and legacy launchers, notification silhouette, web icons and favicon. Run `node scripts/brand.mjs` with librsvg installed to regenerate. Launcher previews simulate masks. Verify the home screen, drawer, installer, splash screen and themed icon on a physical Android phone before publishing.
- Chats have scrollable filters, better previews and empty states. A profile can add a readable username without changing its database identity, existing links or email sign-in.
- Project creation starts with a name and description. Members are optional and advanced fields are collapsed. The actions stay outside the scrolling content. Only an owner can opt into a listing. Discover shows the project name, description, technologies, skills and owner, while files, repository, messages and membership stay private. Ownership transfer removes the listing.
- Updates have a compact composer, audience and expiration controls, editing by the author, replies, quick emoji replies and local bookmarks for recent visible updates. Visible feeds check for changes every minute or every three minutes with low-data mode. Inline code, fenced code, bold and GitHub repository URLs are rendered from text. Code is never executed.
- Profile separates notifications, offline mode, storage, appearance and developer preferences. Low-data mode reduces checks and photo size. Automatic photo loading can be switched off. Reconnection checks back off after failed chat refreshes. Existing queue, history vault, delivery receipts, Web Push, APK notification checks and manual retries remain in place.

## Costs and limits

The existing Vercel project uses Turso. No new accounts, paid features, database migrations or required environment changes were added. No Blob store was configured. [Turso's public Free plan](https://turso.tech/pricing) lists 5 GB, 500 million row reads, 10 million row writes and 3 GB of syncs per month for metered operations. These figures do not measure the project's remaining allowance. Check the actual Vercel and Turso usage dashboards before inviting more testers. [Vercel Function limits](https://vercel.com/docs/functions/limitations) include a 4.5 MB request limit on the current path. [Blob has separate allowances](https://vercel.com/docs/vercel-blob/usage-and-pricing). It has not been activated.

| Existing database storage | Default limit |
| --- | --- |
| Single stored attachment, including ZIP, video or voice | 512 KiB |
| Voice duration | Up to 4 minutes or the byte cap, whichever comes first |
| New media per account | 12 MiB |
| All media, including legacy items | 48 MiB or 2,000 objects |
| Usage warning | 85% |

These are application safeguards. Existing media counts globally. The account meter starts with the new owner-scoped object keys. Raw file sizes exclude encoding overhead. Larger JPEG, PNG and WebP sources up to 20 MiB can be resized before sending. Check the preview and resulting file size. Some encoders will stop recording early. The previous server advertises its previous 60-second limit.

The existing table caps each stored object at 524,288 bytes. Larger raw files, video transcoding, 15-minute recordings, direct object-store uploads and provider bandwidth alerts remain outside this release. The app never enables billing when full. Text can still be sent while database and platform quotas permit. Local usage is a browser estimate, encrypted history is measured separately and saved downloads are managed by the device. Private media is excluded from the service worker cache. There is no permanent private media cache to clear.

Optional server settings are `DEVCHAT_USER_MEDIA_BYTES`, `DEVCHAT_MEDIA_BYTES`, `DEVCHAT_MEDIA_OBJECTS`, `DEVCHAT_FILE_BYTES`, `DEVCHAT_VOICE_BYTES` and `DEVCHAT_VOICE_MS`. Keep the defaults for this installation. Existing secrets, signing keys and database bindings stay in place. Email and SMS delivery still depend on configured senders. Keep recovery codes private.

## Local verification

Run from the repository root with dependencies installed in the root and in `vercel-chat`. Firefox and the local Android SDK are needed for the browser and phone checks respectively.

```sh
npm test
npm run validate
web=$(node scripts/vercel-chat.mjs)
node scripts/test-vercel.mjs "$web"
node scripts/test-forward.mjs
node scripts/e2e.mjs
node scripts/test-android-shell.mjs
```

## Release and rollback

1. Wait for approval. Record the current production deployment IDs and check the latest database backup. Keep the production environment variables and existing domains. Skip the one-time migration script for this release.
2. Use the isolated web folder printed by `node scripts/vercel-chat.mjs` with the existing Vercel project `devchat-oliver`. Follow [the Vercel guide](VERCEL.md). Validate a preview against disposable data, then promote the approved build with production bindings. Check the app, the config endpoint, private chats, uploads and the older APK before distributing Android 3.4. Existing PWA users should reopen the app online. Launcher icon refresh timing depends on the device.
3. Build Android with the existing release key and URL. Keep application ID `zm.devchat.app`, version code 12 and version name 3.4.0. Verify the signature against 3.3.1. Install over 3.3.1 with **Update**. Avoid uninstalling or clearing device storage, which can discard local drafts and queues. Test recording, photo capture, file handling, offline recovery and notification taps on a phone.
4. Place the signed candidate and prior signed APKs in `android/app/build/`. Run `site=$(node scripts/download-site.mjs --candidate)` and `node scripts/test-download-site.mjs "$site"`. After approval publish only that directory to the existing `devchat-android` project. The default packaging command continues to select 3.3.1.
5. For a web rollback promote the previous Vercel deployments for both projects. Keep the current database and all new messages. If an Android update has already been installed, build the checkpoint code with the same signing key and a version code higher than 12. A direct downgrade can be refused by Android. Re-test uploads and the queue before distribution.
