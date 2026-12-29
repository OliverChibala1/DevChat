# Deploy DevChat on your own Cloudflare account

Start with a staging deployment and two test accounts. DevChat's source lives on GitHub; Cloudflare Workers runs the API, D1 stores accounts and messages, and a private R2 bucket stores media. GitHub Pages alone does not run the API. You control the account, domain and data. Provider pricing/quotas may change; check the dashboard before enabling billing.

## 1. Create the database and storage
From the extracted project directory in VS Code Terminal, with Node.js 24 and npm:

```bash
npm test
npx --yes wrangler@4 login
npx --yes wrangler@4 d1 create devchat
npx --yes wrangler@4 r2 bucket create devchat-media
```

**Upgrading from a previous independent release?** Keep your existing database UUID, bucket and runtime secrets. Back up D1 and R2 before applying the new additive migration. Do not recreate the database.

Replace only `REPLACE_WITH_YOUR_D1_DATABASE_ID` in `wrangler.toml` with the new database UUID. Keep `DEVCHAT_SITES_AUTH = "false"`. The database UUID is configuration, not a secret. Keep the R2 bucket private; no public R2 URL is needed.

```bash
npx --yes wrangler@4 d1 migrations apply devchat --remote
npx --yes wrangler@4 deploy
```
The first deployment may not permit registration until the account pepper is set.

## 2. Secure account setup
Generate a unique high-entropy persistent pepper in your password manager (at least 32 random characters), save a secure backup, then enter the value in Wrangler's hidden prompt:

```bash
npx --yes wrangler@4 secret put DEVCHAT_AUTH_PEPPER
```

Do this once. Changing it arbitrarily invalidates existing password verifiers. Do not print or commit it, and never share it with users. Cloudflare dashboard's encrypted Worker secret settings can also be used.

Open the HTTPS Worker URL Wrangler prints and create your own DevChat account. Save your separate recovery code. Check that a second account cannot access your private data.

## 3. Configure email verification and recovery
Create your own Resend account, verify a sending domain and create a sending-only API key. The code uses Resend's transactional email API. Real delivery must be verified; local tests used a mock mailbox.

```bash
npx --yes wrangler@4 secret put RESEND_API_KEY
npx --yes wrangler@4 secret put DEVCHAT_EMAIL_FROM
```

Enter your verified sender e.g. `DevChat <no-reply@your-domain.example>` (replace the example). After configuration, sign in and use Profile > Account security > Verify. Test a password reset from the sign-in screen and ensure old sessions are invalid. Without email setup, account recovery uses the saved recovery code. Changing a verified email requires the current password.

## 4. Configure browser push
Generate the VAPID key pair once, locally:
```bash
node scripts/generate-vapid.mjs
npx --yes wrangler@4 secret put DEVCHAT_VAPID_PRIVATE_JWK < .devchat-secrets/vapid-private.jwk
npx --yes wrangler@4 secret put DEVCHAT_VAPID_PUBLIC_KEY < .devchat-secrets/vapid-public.txt
npx --yes wrangler@4 secret put DEVCHAT_PUSH_SUBJECT
```

Enter a contact URI you control, such as `mailto:admin@your-domain.example`. Protect the private JWK. The script refuses to overwrite existing key files. Keep the same keys for continued delivery. Profile > Device preferences > Notifications allows users to opt in. It depends on browser support, OS settings and permission. Test delivery when an installed PWA is backgrounded; the Android WebView wrapper does not promise native push support.

## 5. Configure voice/video connectivity
Calls use peer-to-peer WebRTC and DevChat's authenticated signaling API. STUN alone is not reliable across all routers and mobile networks. For relaying, create a Cloudflare Realtime TURN key in your Cloudflare account and configure its key ID and token:
```bash
npx --yes wrangler@4 secret put DEVCHAT_TURN_KEY_ID
npx --yes wrangler@4 secret put DEVCHAT_TURN_TOKEN
```

Confirm two-device microphone/camera permission, audio/video, mute, camera enable/disable, reject, hang-up and delivery on both Wi-Fi and mobile data. Test TURN across restrictive networks. Calling is currently one-to-one, foreground-oriented; this is not a native background telephone service.

## 6. Administrator
In your own DevChat account, Profile > Account security shows your immutable Account ID. Copy it. Then:
```bash
npx --yes wrangler@4 secret put DEVCHAT_ADMIN_PROFILE_ID
```
Paste that ID (not your email or password). After reload, only that account receives the moderation dashboard. Protect it and use a strong unique password. Test reporting from another account, suspension, restore and audit persistence. Reports intentionally share only the selected evidence or user report, not full conversations.

## 7. Test your deployment and install
```bash
npm run smoke -- https://YOUR-WORKER-ADDRESS/
```
Replace the URL. This checks public assets and unauthenticated API denial, and reports whether optional service configuration is present; it does not prove that external services work.

On Android Chrome, open your HTTPS URL and choose Install app / Add to Home screen. On iPhone use Safari > Share > Add to Home Screen. Supported browsers can open the app from its DevChat icon. In Profile, enable the offline queue and optionally create an offline history vault with a separate 12–128 character passphrase. Open the desired conversations while connected. Test airplane mode, restart and unlock history, queue a test message, then reconnect and verify exactly one message is delivered. Explicit sign-out clears device-local queued data and vault. A dropped/expired session still requires online login.

### Profile and appearance checks
- In Profile settings, add a photo, an About description, developer role and skills. Save. From a second account, open a chat and tap the name to view the profile. Private email must not appear.
- With both accounts connected and the app visible, confirm Online in the chat header and a green online dot in the chat list. The server expires presence after 75 seconds without a heartbeat. A signed-out session becomes inactive immediately; another active signed-in device can keep the account online. Hide online and last seen in Profile settings and confirm neither value is exposed to the other user.
- Switch Appearance between Light mode, Dark mode and Follow device. Reload the app and confirm the choice persists. Check text, dialogs, code snippets, recordings, offline history and call screens on your devices.

## 8. Your own domain and automated deployments
In Cloudflare Worker settings attach a custom domain that you own and keep renewed. Start with the Worker URL if you have not purchased a domain yet. The installation address should be stable; installing from a different origin creates different device-local data.

For updates, commit and push your changes in VS Code. The included Test DevChat GitHub workflow validates every push and pull request. To use the manual Deploy DevChat workflow, add a least-privilege Cloudflare deployment token and account ID in GitHub repository Settings > Secrets and variables > Actions as `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Configure the token for the appropriate account and Worker/D1/R2 deployment access. The configured database UUID can be committed; runtime secrets stay in Cloudflare. Never put secrets in GitHub source. Run the deploy workflow manually only after testing the change. Back up before migrations.

## 9. Optional Android APK
The `android/` project wraps your deployed HTTPS site and limits WebView navigation and permissions to your own origin. Source now includes microphone/camera permission and file chooser handling. It has not been compiled or tested here.

In GitHub Actions choose **Build DevChat Android APK**, Run workflow, and enter the root HTTPS deployment URL. Download the `DevChat-test-APK` artifact if the workflow succeeds. Use debug builds only for your own device testing. For a release build supply these Actions secrets from your own Android release signing key:
- DEVCHAT_KEYSTORE_B64
- DEVCHAT_KEYSTORE_PASSWORD
- DEVCHAT_KEY_ALIAS
- DEVCHAT_KEY_PASSWORD

Keep the same key for updates, with a secure offline backup. Download the resulting signed release artifact. If testing succeeds, consider a proper Play Store release workflow. The APK is not in this ZIP; installation through the PWA link is an alternative.

## 10. Backups and operational readiness
Before public launch, keep encrypted backups of both D1 and R2, away from GitHub. A helper exports D1:
```bash
bash scripts/backup-db.sh
```
This exports only the database; it does not copy media. Export the R2 objects with your own authorized S3-compatible backup tool, including the object's original key and metadata. Coordinate DB/media copies during a maintenance window, if possible, to avoid inconsistent backups. Restrict access, document retention and run a test restore in isolated staging. See Cloudflare D1 Time Travel for point-in-time recovery options; it is not a replacement for independent backups. Monitor Cloudflare request errors, database limits, media volume and billing. Put abuse response, privacy policy, retention and support procedures in place prior to public use.

## Documentation
- https://developers.cloudflare.com/workers/
- https://developers.cloudflare.com/d1/
- https://developers.cloudflare.com/d1/reference/time-travel/
- https://developers.cloudflare.com/r2/
- https://developers.cloudflare.com/realtime/turn/
- https://resend.com/docs/
