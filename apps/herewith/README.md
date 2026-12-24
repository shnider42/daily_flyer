# Herewith

A DailyFlyer proof of concept for family check-ins, requests and reminders. Built for sample activity. No emergency dispatch, automatic calls or SMS.

## Use

The public demo runs in the visitor’s browser. Switch between **My day** and **Caregiver** to practice. Acknowledging a request does not clear it. The person asking must confirm contact or cancel. Settings can reset the practice history. The browser's local storage is shared with other tabs and people using the same browser profile.

For two separate devices choose **Pair accounts** and sign in on each using two distinct, verified DFE accounts. Create a short-lived single-use code as Anna, then enter it as Rose on the other device. Share the code only with your intended test partner. A new pair starts empty, with fictional names and no imported sample activity. Either participant can end pairing, deleting the shared record. Signing out of Herewith ends this app session, preserving the pairing.

## Alerts

The clock uses Eastern time. In the public demo, only in-app alerts are available. For paired accounts, open [Push & email](https://dfe-herewith.onrender.com/#notifications) under Settings or the bell. Each person opts in independently. On iPhone or iPad, use Safari to add Herewith to the Home Screen first. Launch that icon, sign in, and select **Turn on push**. Test on each device. **Keep me signed in** is optional and stores a DFE session locally, so reserve it for a personal device.

- A new request starts a 15-minute reply window. A promised time replaces that deadline. If a request goes unanswered, Herewith reminds the caregiver again. Marking a message as read leaves a request open.
- Daily check-ins and individual tasks prompt the client when due. The caregiver gets a reminder after 30 minutes if the item is still outstanding.
- Push covers current activity and reminders. Email covers missed deadlines when both are on. Email also handles routine updates when the person has no push devices enrolled.
- Only generic text leaves the app. A notification opens Herewith for the details. No activity is marked complete by delivery, a test or a tap. Delivery can fail or be delayed. For urgent help call directly.
- Signing out clears push for this browser. Email is tied to the account's verified address and continues until disabled, the address changes or pairing ends. Unpairing removes both members' routes. Notifications already handed to a provider may still arrive.

## Email sender setup

Use **one** free transactional provider and a dedicated sender. In [Supabase Edge Function Secrets](https://supabase.com/dashboard/project/yogviezrkcpkdibcrarg/functions/secrets), set `HEREWITH_EMAIL_FROM` to a verified bare email address. Add one provider credential there.

| Provider | Credential | Setup |
|---|---|---|
| Brevo | `HEREWITH_BREVO_API_KEY` | [Verify the sender by email](https://help.brevo.com/hc/en-us/articles/208836149) and [create an API key](https://app.brevo.com/settings/keys/api). |
| Resend | `HEREWITH_RESEND_API_KEY` | [Verify a domain](https://resend.com/domains) and [create a sending-only key](https://resend.com/api-keys) for that domain. |

Use these dedicated project secrets only. Never enter the key in the browser app, static site settings, GitHub or chat. Resend takes precedence if both are set. Open Push & email again after updating secrets. Enable email, then choose **Send me a test email**. Check provider acceptance and actual inbox delivery. Each person can opt in only at their own verified DFE address. Herewith sends the address and generic message to the configured provider when delivering email.

Herewith caps global email attempts at 90 per UTC day, including retries and tests, and 20 per account per UTC day. Use a free provider plan without overages and account for any other use of the same provider. At the cap, attempts pause. Old alerts expire after two hours. The app keeps the underlying requests visible. This is a family pilot, with no delivery guarantee.

## Build and test

With Node 24 in apps/herewith, run npm ci, npm test, then npm run build. Render publishes only dist on its static CDN. The GitHub branch is feat/herewith. The browser uses a publishable Supabase key. Do not bundle service keys, passwords or test state.

The herewith-pair Supabase Edge Function uses the existing DFE identity service. Upload backend/index.ts, backend/connection.ts and src/family.ts as index.ts, connection.ts and family.ts in the function root, keeping JWT verification on. No separate auth settings are required. backend/schema.sql is the initial isolated schema already applied to the shared project. Never replay it on a working instance. No browser role has direct table access. The function checks the signed-in user, derives the role from the membership row and executes bounded actions in a transaction. A pair stores up to 100 activity events plus current working state. Do not put medical notes or private contact details in this demo.

## Background delivery

The private database migrations in backend/alerts.sql and backend/schedule.sql are already applied. Cron checks every minute and skips requests when there are no routes. State changes also wake the dispatcher. A short, single-use ticket authorizes an internal job. Never put a reusable credential, private message, email address or account identity in the pg_net queue. Older versions grant database roles access to it. The signing key is generated inside the server and stored in Supabase Vault.

Deploy backend/preferences.ts as index.ts for herewith-alerts with gateway JWT verification on. Deploy backend/dispatch.ts as index.ts for herewith-dispatch with gateway JWT verification off, since the worker validates a fresh one-use database ticket. Include delivery.ts, notifications.ts, rules.ts and src/family.ts in each function root and change the import in rules.ts to ./family.ts in the uploaded bundle. Worker responses are empty. Only counters and readiness flags go to the private job status table. Durable per-route event records prevent duplicate claims. Temporary failures receive up to three attempts with fresh eligibility checks.

Run `deno test --node-modules-dir=auto tests/delivery_test.ts` for the offline provider and Web Push checks. A database administrator can run `select herewith.kick_alerts(true)` and inspect the corresponding result in herewith.alert_ticks. This signs a synthetic push locally inside the function and checks sender configuration. It sends no email or push message.

