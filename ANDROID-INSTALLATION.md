# DevChat for Android

## Signed Android 3.4.2 update

[Download DevChat 3.4.2 for Android (11.8 MB)](https://github.com/OliverChibala1/DevChat/releases/download/v3.4.2/DevChat-3.4.2.apk) from GitHub. The [Vercel download page](https://devchat-android.vercel.app/) shows its current version and a QR code.

Open **DevChat-3.4.2.apk** on Android 8 or newer. Use Install for a new device or Update for the earlier signed DevChat release. The package name is `zm.devchat.app` and the version code is 14. Updates must use the same signing certificate. Preserve the release key separately from the source and APK.

The SHA-256 digest for the published 3.4.2 APK is `74d3e2433bbca0e021c0bdf9e9b01251a641b681cefdb9679eabe7dec93436a6`.

If Vercel times out on your network, open the [alternate download page](https://devchat.oliverchibala.workers.dev/download). Check the version shown before downloading. The page also has an **Open web app** link. If the file transfer stops, choose **Slow connection? Use resumable download**. Keep the tab open so it can retain completed parts. Tap **Save verified APK** when the file is ready.

The production APK checks connectivity on launch. It tries the last working address first, starting with Vercel on a fresh install. If it switches addresses, sign in again with your existing email and password. Sessions, local drafts and device preferences stay separate by origin. The accounts and message history are shared across both addresses. Relaunch the app to check the connection again after changing networks.

The APK includes the chat interface and local Noto Color Emoji font. It connects to https://devchat-oliver.vercel.app/ for accounts, conversations, projects and file storage. An internet connection is required to sign in or exchange new messages. Profile → Notifications lets you enable the local queue, passphrase-protected history and periodic Android alerts. Android controls background scheduling, typically at least 15 minutes between checks. The app schedules checks across restarts. Background alerts show counts only. You can send a test notification from the same settings screen.

- Open **Discover** to paste a friend’s profile link or exact username, then tap **Message**. To share your own profile, use **Copy my profile link**.
- Open Profile → Invite friends for public web and Android links. Copy a link, share it on Android or display its QR code.
- Tap the smile button in a chat to search emoji. The included font and its license are under `android/app/src/main/assets`.
- Share text or a link from another Android app to DevChat. Choose a chat, review the draft and tap Send.
- Use the attachment menu to capture a photo or pick an existing file. The current server limit is 512 KiB. The app tries to resize large JPEG, PNG and WebP images before showing the preview.
- Use search inside a conversation to browse photos, files and voice notes. Tap a file to choose its destination through Android.
- Long-press text or code and choose Share via Android to open the system sharesheet.

## Build and verify

Use JDK 17, Gradle 8.9, Android SDK 35 and Node.js 24 or newer. Gradle runs `scripts/android-assets.mjs` to bundle only public client resources from the same modules as the web build. Changes to that interface require a new APK. Vercel API and data updates are shared immediately.

```sh
npm test
node scripts/test-android-shell.mjs
gradle -p android :app:assembleRelease -PdevchatUrl=https://devchat-oliver.vercel.app/
```

The Firefox shell test uses a simulated native message bridge and a disposable database. Test camera capture, notifications, file saving, sharesheet behavior and gesture navigation on a phone before broad distribution. The release build needs the existing key via the Gradle signing configuration or Android SDK apksigner. Compare the certificate digest with the previous APK before distributing.

## Separate download site

Only the public files staged by `node scripts/download-site.mjs --candidate` go to Vercel. Run this after saving the signed release at `android/app/build/DevChat-3.4.2.apk`. Keep the signed 3.1.0, 3.2.0, 3.3.0, 3.3.1, 3.4.0 and 3.4.1 APKs in that directory too so older download links continue to work. The script prints the isolated output directory and includes the SHA-256 download digest. Never deploy the project root, its parent, or the local database directory. The Vercel web app handles all account and messaging requests.


Before publishing a new download page, run `node scripts/test-download-site.mjs "$(node scripts/download-site.mjs --candidate)"` to test pausing, retrying and checking the file against its published digest in Firefox.

For the current local build, desktop localhost is the development computer. The phone's localhost is the phone itself. Do not replace the wrapper HTTPS restrictions with cleartext HTTP.

## PWA

Open [DevChat](https://devchat-oliver.vercel.app/) in Android Chrome, choose Install app or Add to Home screen, and launch it from the new icon. The installed web app uses the same DevChat accounts and messages as the site. Grant microphone access when recording a voice note or starting a call. No separate APK is required.

## WebView debug APK

Use JDK 17, Android SDK 35, build tools and Gradle compatible with Android Gradle Plugin 8.7.3. Set ANDROID_HOME and JAVA_HOME. From the repository root supply a trusted staging origin without a path, query or fragment.

```sh
gradle -p android :app:assembleDebug "-PdevchatUrl=https://YOUR-STAGING-HOST/"
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Alternatively use the manual Android APK workflow only after separately reviewing the repository and target URL. Rebuild with your staging URL before installing. Do not overwrite a signed release using a different signing key. Keep the existing release key and confirm versionCode is greater than your last distributed build.

Test Android 8+ and 13+ including Back gestures. The keyboard should dismiss first. Test nested dialogs, attachment pickers, voice permissions, rotation, leaving a recording unsent, playback on a second device, downloads, offline startup and intentional root exit. Browser Web Push does not imply native WebView push support. No physical device or emulator was used here.
