# Test DevChat locally

On Linux with a systemd user session, run `bash scripts/open-local.sh` to start a loopback service and open [localhost:3000](http://localhost:3000/). Stop it with `systemctl --user stop devchat-local-preview` before running a separate local server.

For conversations across devices use [hosted DevChat](https://devchat-oliver.vercel.app/). The local database stays on this computer. Accounts, passwords, and messages are separate from the hosted service.

Use Node 24 or newer with node:sqlite, npm and Firefox. In the project root run

```sh
npm ci
npm test
npm run validate
npm run test:e2e
npm run dev:local
```

Open http://localhost:3000/ in a browser. The dev, dev:local and preview scripts build and start the same loopback-only server. Stop it with Ctrl+C and restart after code changes. If already running, use that tab directly. Do not mix localhost and 127.0.0.1 across tabs. A browser that rejects secure localhost cookies cannot use the HTTP preview. Use current Firefox. The server does not read production credentials, call Cloudflare or enable legacy preview identity. No local mail, push provider, TURN or R2 is required.

Use one ordinary window and one private window or separate browser profiles. Two ordinary tabs usually share the same session. Register two **test** accounts with distinct test email addresses, names and test passwords. Keep the recovery codes private. Local accounts remain across restarts. The SQLite database, local migration ledger and preview-only pepper live together under the ignored .devchat-local directory. Stop the server and copy the entire directory to private storage before moving it. Do not substitute a live D1 export or production secrets.

## Reproduce the review flow

1. In the second account, choose Profile → Edit profile, add Python to Skills, turn on List me in Discover and save. Private profile mode disables directory listing.
2. In the first account, open Discover, search for Python and choose Message. An exact username can also start a conversation with an unlisted account.
3. Use the code icon, choose Python and paste a program with 27 or more lines. Share it. Choose Review and tap line 27. Tap another line to extend the range. Choose Voice note, allow microphone access, record and stop. Preview the recording and send it.
4. Open Review again, select the same line and choose Assign task. Select the other account as assignee. In that account, open the chat, play and seek the voice note, open the line reference and choose Revise. Send the corrected code.
5. From the original account, choose Compare on the revision and Accept solution. Check that both versions remain available. Reopen from the original. Use Discuss to see linked replies.
6. Create a project from Projects, choose the other developer and send a task from the attachment sheet. In Workspace → Tasks move it to Completed. Check Overview and verify progress. Remove the second user and verify new requests for project history and files are denied.
7. Test Back through sheets, profiles, projects and chats. To test offline sending, enable the queue under Profile → Notifications & storage. Configure the separate passphrase vault before testing a cold start. Load the app online once, open the desired chats, then disconnect. Verify the queued item is delivered once after reconnection. Sign-out removes the account's local outbox, keys and vault.
8. For install testing use a secure browser that offers PWA installation, reopen from the installed icon and repeat the offline test. Check your own microphone, speaker, Bluetooth, phone keyboard and camera separately.

## Automation

npm test uses local fixtures, mock providers and real SQLite. npm run test:e2e uses Puppeteer Core and an installed Firefox binary at /usr/bin/firefox. Set FIREFOX_BIN to override. It creates two isolated browser contexts and a temporary SQLite server at localhost:3107 (override E2E_PORT). It never writes into your persistent preview. The microphone and network interruptions are simulated. Playback is verified via decoded audio and an advancing playback clock. The browser test checks the composer at 320, 360, 390, 412, 768 and 1280 CSS pixels, plus selected flows at phone and desktop sizes.

Browser tests do not prove physical speaker output, mobile OS installation, Android lifecycle behavior, real push delivery, production storage quotas or WebRTC connectivity.
