# DevChat 2.1.0-rc.1

## Implemented and verified locally
All thirteen automated test groups passed, and the Worker artifact was validated. Tests use a local SQLite database, simulated storage and provider fixtures. These are not full browser, load or penetration tests.

- Developer profiles: persistent photo/name/about/role/skills, profile viewing and private email separation.
- Online indicators: authenticated session heartbeat, 75-second inactivity expiry, last seen, optional hidden presence, blocking privacy and multi-device sign-out.
- Appearance: light, dark and system theme selection, preference persistence, sign-in toggle, and dark styling across the app. Automated theme-controller checks passed; browser visual QA unavailable.
- Registration, login, independent credential recovery and private email visibility.
- Direct messages, code, personal notes, unread status, blocking, groups, media and private object authorization.
- Email verification and account-bound one-use password reset; password required to change verified email; old session and recovery invalidation.
- Web Push registration, endpoint validation, VAPID signatures, subscription/account separation and private-content-free notices.
- WebRTC call signaling, participant-only access, ICE exchange, incoming/answer/decline/end, blocking and duplicate/concurrent call handling.
- Report evidence scoping and authorized administrator actions, suspension, session revocation and reinstatement.
- Local vault cryptographic helper: passphrase-derived key, authenticated encryption, incorrect passphrase, tamper and account-binding rejection.
- Static client shell validation: syntax, direct DOM IDs, manifest and public-only service worker caching.

## Important limitations and launch gates

| Area | Status |
|---|---|
| Messaging | Text, code, notes, voice notes, photos, files and private groups implemented. Polling-based synchronization; group membership fixed at creation apart from leaving. No delete-for-everyone or group calls. |
| Offline | Device queue supports text/code. Opt-in vault stores up to 20 recent chats and 40 recent messages per chat opened while unlocked. Media is represented by a placeholder, not cached. No fully offline delivery or complete cross-device offline synchronization. Storage may be removed by the browser or sign-out. |
| Local data security | The vault uses AES-GCM and a PBKDF2-derived passphrase key; queued messages are encrypted locally with a browser-held key. These do not protect against compromised devices or scripts. Vault username metadata is stored locally. |
| E2EE | Not implemented. Server administrators may have data access. HTTPS protects transport; it is not end-to-end message encryption. A reviewed messaging protocol and device/key lifecycle design remain necessary. |
| Web Push | Configurable implementation and fixture tests. Actual notification arrival, browser/device support and external push service behavior require testing. Native Android notification delivery is not implemented. |
| Calling | Authenticated signaling implementation; actual WebRTC media, TURN connectivity, camera/microphone permissions and interoperability require real network/device tests. Foreground 1:1 calling only. |
| Email | Resend integration and fixture tests. Real sender verification, provider key and test delivery required. |
| Moderation | Owner-restricted review of user-submitted reports, evidence, suspension/reinstatement and audit trail. Full-scale abuse detection and appeals operations are not included. |
| Backup | D1 export helper and backup instructions; real D1/R2 backup and restore rehearsal pending. |
| Android | Source and build workflow prepared. No APK compiled or signed in this release. |
| Production | Not deployed to GitHub or Cloudflare. Real browser/mobile visual and accessibility QA, performance/load testing, security review, retention, privacy policy, and restore testing pending. No guarantee of zero bugs. |

The prior independent version is unchanged. Use a staging database/bucket and two test accounts before adopting this release.
