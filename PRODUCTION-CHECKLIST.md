# Release checklist

## Before publishing

- [ ] Run the [build and API tests](README.md#verify-the-build) from a clean checkout. Use a disposable database for registration, login, recovery and message tests.
- [ ] Review changed SQL and storage limits. For a database change, verify a current backup and rehearse restoration in a separate environment.
- [ ] Record the current Vercel deployments and confirm the target projects. Keep the database connection, password pepper and signing keys private.
- [ ] Check sign-in, two-account isolation, blocking, project membership, media permissions and session revocation. Test recovery using a test account.
- [ ] Test camera capture, audio playback, notifications, Android navigation and install or update on physical devices. Check calls with users on different networks.
- [ ] Verify the APK version, signing certificate, hash, download size and QR links. Preserve previous published downloads.

## After publishing

- [ ] Visit the primary and alternate addresses from an independent network. Check the web app, APK download, resume and share links.
- [ ] Run the public smoke checks in [Vercel operations](VERCEL.md). Confirm that existing chats are visible and new messages arrive.
- [ ] Check service errors, request latency, database capacity and notification delivery. Keep a working rollback deployment available.
