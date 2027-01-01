# DevChat changelog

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
