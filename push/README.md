# Meet Me device notifications

The browser client and media-worker.js are on Cloudflare Pages. Closed-app delivery needs two server components in the same Meet Me Supabase project. Use the project administrator account. No keys need to be pasted into GitHub or the site.

## One-time setup

1. Copy [setup.sql](./setup.sql) into the [Supabase SQL editor](https://supabase.com/dashboard/project/tehllubrubzoaopxavfm/sql/new) and run it once. This adds a private file bucket, three restricted tables, pg_net and triggers on new activity. It leaves existing posts and messages in place.
2. Open [Edge Functions](https://supabase.com/dashboard/project/tehllubrubzoaopxavfm/functions). Create a function via the editor named **meet-push**. Replace its index.ts with [index.ts](./index.ts), then deploy. For this function only, turn off gateway JWT verification so the database webhook can reach it. The code checks the webhook secret for database calls and verifies the signed-in user with Supabase Auth for device requests. Keep these checks in place. The project URL and service role key come from the function runtime. The function generates VAPID keys on first use. For a second web address set the function secret MEET_WEB_ORIGINS to the exact HTTPS origin, without a path or trailing slash. Add the new URL to Supabase Auth redirect URLs for password recovery.
3. Open [Meet Me](https://meetme-community.pages.dev/) in a browser, sign in and select **Notifications → Enable notifications** or **Retry push**. Each friend needs to allow notifications on their own device. On iPhone or iPad, add the website to the Home Screen from Safari and open that installed web app. On Android use Chrome or the installed web app. The 1.4 Android release candidate adds optional native FCM push (see below); old APKs still need Chrome or the installed web app.

## Verify delivery

The status should say notifications are on even when closed. Test alert checks the local display only. Close the web app without signing out, then send a message from a second account. Tap the notification to open Notifications. Try disabling alerts and repeat to check that delivery stops. If an alert fails, check the meet-push logs and pg_net response status. Never share device endpoints, private keys or webhook headers.

For new subscriptions the server sends an encrypted notification category for messages, attachments, calls, follows, likes, comments and blocks. Older subscriptions receive generic alerts. Turn notifications off and enable again to upgrade existing devices. Seen receipts never generate a push. The worker uses the category to open Messages or Notifications. Chat text and file names are omitted. This includes call invitations sent as messages but does not provide a native ringing screen. The blocked account receives a generic notification. The in-app notice does not identify the blocker. Subsequent interactions with blocked contacts are excluded by the database trigger. If only block notifications are needed, run block-notices.sql by itself. Signing out unsubscribes this browser. Browser and OS settings can limit delivery. Check project usage and limits as the audience grows.

## Chat files

For file storage alone run [files.sql](./files.sql) in the same project. The full setup.sql already includes it. The browser encrypts attachments before upload with a random per-file key. The key is in the message row, accessible to participants and privileged database administrators. The dedicated meet-files bucket restricts reads to the uploader and authorized conversation members. When that bucket does not exist, the client tries the existing moments bucket with encrypted binary data only. If that bucket disallows binary uploads, run files.sql. Do not make meet-files public.

Verify on two accounts with a test photo, song and document. Confirm that a third account cannot read the private objects and that unsending deletes the parts. Downloads are assembled in memory and large files may exceed mobile device memory.


## Native Android 1.4 notification delivery (release candidate)

The Firebase Cloud Messaging HTTP v1 sender uses the existing restricted device table and webhook. No new public database grants are needed. Register the Android application ID `io.github.yogeshdev02.meetme` in Firebase, configure the Android build with the matching `app/google-services.json`, enable FCM HTTP v1, and set `MEET_FCM_SERVICE_ACCOUNT` as an Edge Function secret containing the service account JSON. Do not store the service account private key in the web client, GitHub or Android package. Redeploy `meet-push` after reviewing this change. Existing Web Push subscriptions remain supported.

The app registers the FCM installation token using the signed-in Supabase session. Native delivery uses only recipient ID and a generic activity category. It does not disclose names/message text on the lock screen. Android users must enable notifications in the app and grant system permission. Send a test notification to check actual device delivery, then try a message, like, follow and call from a second account when the app is closed. Normal closed-app delivery requires Google Play services; force stop, system battery restrictions, revoked notification permission and network outages may prevent alerts. Opening the app after a token refresh re-registers it. Tap notifications to open Messages or Notifications, not answer a live call automatically.

A server-accepted test does not prove the device displayed it. Do not claim production notifications until testing the configured, signed build on physical hardware.
