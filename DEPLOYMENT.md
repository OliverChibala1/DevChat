# Deploying DevChat

## Production

[DevChat on Vercel](https://devchat-oliver.vercel.app/) serves the client and API. A separate [Android project](https://devchat-android.vercel.app/) hosts the signed APK and installation page. The alternate address forwards requests to the two Vercel projects. All clients share the same live Turso database.

Use the [Vercel guide](VERCEL.md) for production builds and rollback, the [Android guide](ANDROID-INSTALLATION.md) for release signing and the [release checklist](PRODUCTION-CHECKLIST.md) for verification. Pushing to GitHub runs tests. The release process uses the isolated output of each packaging script. Avoid deploying the repository root.

| Build | Command | Deployment target |
| --- | --- | --- |
| Web app and API | `node scripts/vercel-chat.mjs` | `devchat-oliver` |
| Android downloads | `node scripts/download-site.mjs` | `devchat-android` |
| Compatibility service | `node scripts/test-forward.mjs` tests the forwarding code | `legacy-address/wrangler.toml` |

The standalone Worker below is for separate installations. Deploying it to the compatibility address could split user accounts and message histories.

## Optional standalone installation

To self-host a separate copy with a Cloudflare Worker and D1, use a unique Worker name, your own database and independent secrets.

1. Install Node.js 24 or later. Run `npm ci`, `npm test` and `npm run validate`.
2. Copy `wrangler.example.toml` to `wrangler.toml` if you have no local configuration. Git ignores the local file.
3. In the intended Cloudflare account, create a D1 database with `npx wrangler@4 d1 create devchat`. Set its name and identifier under `[[d1_databases]]` and keep the binding `DB`. Use the database name you chose in subsequent commands. For an existing deployment, follow the [D1 upgrade guide](DATABASE-UPGRADE.md).
4. Apply the migrations with `npx wrangler@4 d1 migrations apply devchat --remote`.
5. Configure a strong, unique password pepper with `npx wrangler@4 secret put DEVCHAT_AUTH_PEPPER`. Store a private backup of the value. Existing installations must retain their original pepper.
6. Run `npx wrangler@4 deploy`. Use `npm run smoke -- https://YOUR-HOST/` with your own deployment URL. Test registration, logout, sign-in and private messaging with test accounts.

### Optional services

- **Media** uses private database storage by default. This mode limits a file to 512 KiB and a voice note to 60 seconds. A separate deployment can configure the optional `VOICE` bucket for R2 storage. Back up media separately when using R2.
- **Notifications** use `DEVCHAT_VAPID_PRIVATE_JWK`, `DEVCHAT_VAPID_PUBLIC_KEY` and `DEVCHAT_PUSH_SUBJECT`. Generate keys for a new installation with `node scripts/generate-vapid.mjs`. Keep the generated files private.
- **Calls** use WebRTC. Configure `DEVCHAT_CALLS` for the deployment. A TURN relay can improve connectivity on restrictive networks. The optional Cloudflare TURN integration uses `DEVCHAT_TURN_KEY_ID` and `DEVCHAT_TURN_TOKEN`.
- **Account recovery and phone verification** use the provider settings in [Vercel operations](VERCEL.md#account-recovery-and-notifications). For a standalone Worker, set credentials with Wrangler secrets.
- **Moderation** uses `DEVCHAT_ADMIN_PROFILE_ID`. Assign the immutable profile ID of the authorized administrator privately in the deployment settings.
