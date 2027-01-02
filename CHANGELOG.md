# DevChat changelog

## 3.4.2

[Open DevChat](https://devchat-oliver.vercel.app/) · [Download the signed 3.4.2 APK](https://github.com/OliverChibala1/DevChat/releases/download/v3.4.2/DevChat-3.4.2.apk) · [Android download page](https://devchat-android.vercel.app/) · [GitHub release](https://github.com/OliverChibala1/DevChat/releases/tag/v3.4.2)

- Paste a friend’s DevChat profile link into Discover or use their exact username. Copy your own link or username there, too.
- Separate personal chat links from general app invitations. After the first message, both people can continue in Chats.
- Start the session and settings checks together, reuse loaded settings and stop waiting indefinitely on a stalled connection.
- Initialize Android WebView while checking the network. Give the preferred address time to respond before switching a signed-in session.
- Test a complete exchange between two unlisted accounts in separate browser sessions.

## 3.4.1

- Send photos and files up to 5 MiB in direct and group chats. Large files use private storage with access checks and quotas.
- Record voice notes up to 12 minutes or 5 MiB, whichever comes first. Earlier messages and attachments remain available.
- Keep interrupted voice recordings for retry. Low-data mode can compress photos before sending.

## 3.4.0

- Refreshed the Android launcher, web icons, chat lists and landing page credit.
- Added editable usernames, optional project listings, a simpler project form and controls for update audiences, replies and reactions.
- Improved mobile navigation, reconnection and storage usage information.

## 3.3.1

- Added Android connection fallback between the primary app and a forwarding address. Both routes reach the same account and message database.
- Added pause, resume and integrity checks to the Android download page. Existing direct APK links remain available.
- Updated invitations and QR codes to work through the alternate address.

[Open DevChat](https://devchat-oliver.vercel.app/) · [Download 3.3.1](https://devchat-android.vercel.app/DevChat-3.3.1.apk) · [Android installation](ANDROID-INSTALLATION.md)

## 3.3.0

- Moved the web client and API to Vercel with Turso storage. Added import checks for data, relationships and SQLite sequence counters.
- Connected the Android release to the same service and retained compatibility for older installations.

## Earlier 3.x changes

- Redesigned sign-in and registration around email, password and a single name. Added generated handles, a recovery code, throttling and optional phone verification.
- Added direct and group collaboration, line-specific code reviews, revisions, tasks, developer discovery, profiles and updates.
- Introduced the Android interface, media sharing, emoji picker and optional inbox notifications.
- Added an independent local SQLite preview, disposable browser tests and an offline queue.

## 2.x

- Established the web app, direct and group conversations, presence controls, voice notes, file sharing, calling, and the original standalone deployment.
