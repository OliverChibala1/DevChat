# DevChat
**Version 2.1.0 — release candidate 1**

An independently hosted, installable conversation and collaboration platform for developers. Own your account, application domain, code, database and media storage.

## Application
- An independent DevChat username/password account, profile photo, editable about/role/skills, private email, email verification and password recovery (when email is configured), and recovery codes.
- Live online/last-seen indicators with an account privacy toggle; presence expires after 75 seconds without a foreground heartbeat.
- Light, dark and device theme modes saved locally, available on the sign-in screen and in profile settings.
- Direct text messages, personal notes, private project groups, copyable code snippets, voice notes, photos and file attachments.
- One-to-one voice and video calling with WebRTC signaling; microphone/camera controls and incoming call handling. Requires both users online with DevChat open. TURN is strongly recommended.
- Opt-in browser push notifications (generic activity notifications; no private message text in push requests).
- Optional persistent local message queue and passphrase-locked recent text/code history for offline use. Reconnect and sign in to deliver queued text/code; media requires connectivity.
- User blocking, message/user reporting, and a restricted administrator dashboard supporting report resolution, suspension, reinstatement and audit records.
- Installable progressive web app (PWA), with separate Android wrapper source and a GitHub build workflow.

DevChat has its own visual identity; the independent deployment uses no other login service. Emails appear only to the account owner in the app. Users' display names and photos are visible to registered users.

## Run locally
Install Node.js 24 and npm. No npm dependencies are required by the Worker source.
```bash
npm test
npm run validate
npm run dev
```
The local preview uses an **in-memory test database and mock storage**, not your production database. Do not expose it publicly. The release tests use fixtures and simulated provider responses.

## Your GitHub repository
Extract the ZIP and open its folder in VS Code. Open Terminal in that folder. If the repository is already empty, copy its HTTPS URL from GitHub:
```bash
git init
git add .
git commit -m "DevChat 2.1 release candidate"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/DevChat.git
git push -u origin main
```
If the folder is already a Git repository, check `git status` and `git remote -v` first; do not replace an existing remote or force-push. The public repository should contain the source, not the app's real user data, credentials, recovery codes, private keys, database exports or release keystore. The included .gitignore excludes common secret and build paths. Review staged files before committing.

## Hosting and installation
Read **DEPLOYMENT.md** for Cloudflare Worker + D1 + R2 setup, optional services, administration, custom domain, phone installation, GitHub Actions and backup instructions. Deployment creates a **new** independent database; existing hosted accounts, media and conversations do not automatically transfer.

## Project structure
- `worker/page.html`, `worker/style.css`, `worker/app.js`, `worker/enhancements.js`: user interface.
- `worker/auth.js`, `worker/release.js`, `worker/index.js`: API and authorization.
- `worker/vault-crypto.js`: encrypted local offline history helper, not a chat encryption protocol.
- `drizzle/`: ordered database migrations. Do not edit migrations already applied to your database.
- `scripts/`: build, tests, smoke-check, push key creation and database export.
- `android/`: Android WebView wrapper, requires compilation and device testing.
- `.github/workflows/`: test, manual Cloudflare deployment and APK builds.

## Release status
Read **RELEASE-NOTES.md** before inviting the public. This is a tested source release candidate, not a claim of complete production readiness. **DevChat messages are not end-to-end encrypted.** The server stores message data for delivery; the local vault protects only the device-local cache. Online media and accounts depend on the host. A security review, real device/hosting tests, and additional functionality are required for a broadly accessible messaging service.
