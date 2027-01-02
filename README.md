# DevChat

**Where Developers Connect, Collaborate & Create.**

Connect with fellow developers, exchange ideas, share code, solve problems and build incredible projects together.

[**Open DevChat**](https://devchat-oliver.vercel.app/) · [**Download Android APK**](https://github.com/OliverChibala1/DevChat/releases/download/v3.4.2/DevChat-3.4.2.apk) · [**Android download page and QR code**](https://devchat-android.vercel.app/) · [**Release notes**](https://github.com/OliverChibala1/DevChat/releases/tag/v3.4.2)

## Get started

| Platform | How to join |
| --- | --- |
| Web | Open [devchat-oliver.vercel.app](https://devchat-oliver.vercel.app/) in a browser. Choose **Create Account** or sign in with your email and password. |
| Android 8+ | Install the [signed DevChat 3.4.2 APK](https://github.com/OliverChibala1/DevChat/releases/download/v3.4.2/DevChat-3.4.2.apk) (11.8 MB). The [resumable download page](https://devchat-android.vercel.app/) shows the version currently on Vercel. |
| Other phones and tablets | Open the web app and choose **Add to Home Screen** or **Install app** if your browser offers it. |

The web app and APK share accounts and messages. If the Vercel links time out, try the [alternate web and Android page](https://devchat.oliverchibala.workers.dev/download). To invite someone, share the web link or open **Profile → Invite friends**.

Register with a name, email address and password. DevChat generates your unique handle. **Keep your recovery code somewhere private.** The hosted app currently uses saved codes for password recovery. Email delivery and SMS verification require additional provider setup.

## Start a chat with a friend

1. Open **Profile → Copy link**. Send that link to your friend. **Invite friends** also has general links for installing the app.
2. Your friend opens the profile link in a browser, signs in to their own account and taps **Message**.
3. After they send the first message, open **Chats** to reply. Neither person has to join the public directory.

To stay in the APK, open **Discover → Find developers** and enter the exact username shown under your friend’s name in **Profile**. Version 3.4.2 also accepts a profile link in this field. Choose **Message** on their profile. You can choose a shorter username under **Profile → Choose username** at any time.

## Collaborate in a chat

- **Review code together.** Share a snippet, select a line range, attach a voice note or task, then compare a revision with the original and accept a solution.
- **Organize projects.** Create a private group, invite teammates, assign roles and track work on the project board.
- **Stay in touch.** Send photos and files up to 5 MiB in direct and group chats. Voice notes stop at 12 minutes or 5 MiB. Turn off low-data mode to preserve the original quality of photos up to 5 MiB. Use one-to-one audio and video calls when both people are online. Some networks require a WebRTC relay.
- **Manage your availability.** Choose a theme, control presence and directory visibility, and configure notifications under **Profile → Notifications**.

Messages are stored on the server and do not have end-to-end encryption. The optional passphrase-protected history vault protects a local copy on your device. Read the [security notes](SECURITY.md) before sharing sensitive information.

## Run locally

Use Node.js 24 or newer and npm. Run the following from the repository root.

```sh
npm ci
npm run dev:local
```

Visit [localhost:3000](http://localhost:3000/). Local accounts and conversations stay in `.devchat-local/` on this computer. Use test accounts here. See [Local testing](LOCAL-TESTING.md) for a two-person code review walkthrough.

### Verify the build

```sh
npm ci --prefix vercel-chat
npm test
npm run validate
node scripts/test-vercel.mjs
node scripts/test-forward.mjs
node vercel-chat/test-private.mjs
```

The browser suites also require Firefox. Set `FIREFOX_BIN` if Firefox is installed outside `/usr/bin/firefox`.

```sh
npm run test:e2e
node scripts/test-android-shell.mjs
```

## Project guide

| Location | Purpose |
| --- | --- |
| [worker](worker/) | Web client, shared API, authentication, collaboration and media |
| [vercel-chat](vercel-chat/) | Vercel Function and libSQL adapter for Turso |
| [android](android/) | Android client, signed app assets and network fallback |
| [download-site](download-site/) | Android download page, QR codes and file verification |
| [legacy-address](legacy-address/) | Alternate address that forwards to the same Vercel service |
| [drizzle](drizzle/) | Ordered SQL migrations |
| [scripts](scripts/) | Builds, local preview, test suites and release packaging |

Read [deployment](DEPLOYMENT.md), [Android installation](ANDROID-INSTALLATION.md), the [release checklist](PRODUCTION-CHECKLIST.md) and the [changelog](CHANGELOG.md).

DevChat includes [qrcode-generator](worker/vendor/LICENSE-qrcode.txt) and [Noto Color Emoji](android/app/src/main/assets/NotoColorEmoji-LICENSE.txt) under their respective licenses.

**Owner · DevOliver@2026**
