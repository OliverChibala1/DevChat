# DevChat on Vercel

The production web app and API run in [devchat-oliver](https://devchat-oliver.vercel.app/). The [Android downloads](https://devchat-android.vercel.app/) are a separate static project. Both use the same production chat service. New APKs should use the web app address as their HTTPS origin.

The Vercel Marketplace integration connects the production API to Turso. The [alternate web address](https://devchat.oliverchibala.workers.dev/) forwards chat and API requests to the Vercel app. Its [download page](https://devchat.oliverchibala.workers.dev/download) streams the signed APK from the Vercel Android project. Both use `legacy-address/forward.mjs`. The old database is a backup. Redeploying the full application to that address would create separate message histories.

## Build and test

From the source root, use Node 24 or later.

```sh
npm ci
npm ci --prefix vercel-chat
npm test
npm run validate
node scripts/test-vercel.mjs
node scripts/test-forward.mjs
node scripts/e2e.mjs
node scripts/test-android-shell.mjs
node scripts/vercel-chat.mjs
```

The last command prints a new isolated directory. Only deploy that directory to the existing `devchat-oliver` project. It includes the Vercel Function, shared API code and public assets. Never upload the repository root, credentials, user data or backups. After deploying, run `npm run smoke -- https://devchat-oliver.vercel.app/`. See [Android installation](ANDROID-INSTALLATION.md) for APK signing and download-site packaging.

Vercel runs the API using the original account and chat handlers through the libSQL adapter in `vercel-chat/database.mjs`. The production project has `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `DEVCHAT_AUTH_PEPPER`, VAPID web push values and `DEVCHAT_MIGRATION_READY=yes`. Keep the existing pepper and Android signing key. Changing either can break existing users' access or updates.

## Testing the alternate route

Use a network without host overrides when checking public reachability. Test the web app and Android downloads on both addresses. A successful test using a manually chosen IP only confirms that route. Keep the forwarding deployment isolated under `legacy-address/wrangler.toml`. Compare both downloaded files with the signed APK and verify that the **Open web app** link and QR code on the alternate download page use the alternate address.

To exercise Android route selection with a JDK, run the following from the project root.

```sh
classes=$(mktemp -d)
javac -d "$classes" android/app/src/main/java/zm/devchat/app/DevChatRoute.java android/tests/DevChatRouteTest.java
java -ea -cp "$classes" zm.devchat.app.DevChatRouteTest
```

## Account recovery and notifications

Keep your account recovery code in a safe place. Email and SMS delivery are disabled until the corresponding sender services are verified. The optional [Resend](https://vercel.com/marketplace/resend) integration needs a verified sending domain, `RESEND_API_KEY` and `DEVCHAT_EMAIL_FROM`. Optional phone verification needs a [Twilio Verify service](https://www.twilio.com/docs/verify/api/verification), `TWILIO_VERIFY_SERVICE_SID`, `TWILIO_API_KEY_SID` and `TWILIO_API_KEY_SECRET`. Review charges before connecting providers. Use Vercel's production secret settings and redeploy after changes. No phone number is required for sign-in.

For notifications, open **Profile → Notifications** on the device. Browser push depends on permission. Android's periodic checks can be delayed. The browser option in the APK opens the trusted web app where a separate browser sign-in and permission are required. WebRTC calls can still fail on networks requiring a relay.

## Database migration and rollback

The one-off import in `vercel-chat/migrate.mjs` refuses to write to a populated destination. It accepts only trusted owner-created database exports and defaults to an offline rehearsal. Compare trusted source snapshots using `node scripts/check-cutover.mjs BEFORE.sql AFTER.sql`. Resolve any changes before switching services. Do not reimport a pre-cutover backup into a live database.

For a code rollback, promote a previously working release of the same Vercel project with the current Turso database. Use the Turso dashboard for current database backups. Original Cloudflare exports only cover activity before the move.


## Private chat attachments in 3.4.1

Production uses the private devchat-media Vercel Blob store through the server-only BLOB_READ_WRITE_TOKEN binding. The app accepts 5 MiB files, photos and voice notes, with a 12-minute voice limit. Large attachments use one or two private parts of up to 3 MiB each. The API verifies conversation membership before serving the bytes. Keep this binding active for older messages.

The first large upload or storage check adds the chat_blob_usage metadata table if needed. Large-file reservations are capped at 80 MiB per account, 768 MiB shared and 1,200 parts. Interrupted transfers count toward usage until cleaned up on subsequent uploads. Existing small attachments and their quotas stay in Turso. Reverting to 3.4.0 would make new large attachments unavailable until a Blob-aware build returns.

Run `node vercel-chat/test-private.mjs` after the normal build. It uses in-memory storage by default. Package the 3.4.2 installer with `node scripts/download-site.mjs --candidate` and check the signed APK against the installation guide before publishing. Monitor [Vercel Hobby Blob allowances](https://vercel.com/docs/vercel-blob/usage-and-pricing) for monthly delivery and operation limits.
