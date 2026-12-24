# Herewith

A DailyFlyer proof of concept for family check-ins, requests and reminders. Built for sample activity. No emergency dispatch, automatic calls, mail, SMS or closed-app push.

## Use

The public demo runs in the visitor’s browser. Switch between **My day** and **Caregiver** to practice. Acknowledging a request does not clear it. The person asking must confirm contact or cancel. Settings can reset the practice history. The browser's local storage is shared with other tabs and people using the same browser profile.

For two separate devices choose **Pair accounts** and sign in on each using two distinct, verified DFE accounts. Create a short-lived single-use code as Anna, then enter it as Rose on the other device. Share the code only with your intended test partner. A new pair starts empty, with fictional names and no imported sample activity. Either participant can end pairing, deleting the shared record. Signing out of Herewith ends this app session, preserving the pairing.

The shared clock is Eastern time. Alerts require a running tab. Optional browser alerts require permission and use generic wording. Background suspension can delay them. Use this for testing only.

## Build and test

With Node 24 in apps/herewith, run npm ci, npm test, then npm run build. Render publishes only dist on its static CDN. The GitHub branch is feat/herewith. The browser uses a publishable Supabase key. Do not bundle service keys, passwords or test state.

The herewith-pair Supabase Edge Function uses the existing DFE identity service. Upload backend/index.ts, backend/connection.ts and src/family.ts as index.ts, connection.ts and family.ts in the function root, keeping JWT verification on. No separate auth settings are required. backend/schema.sql is the initial isolated schema already applied to the shared project. Never replay it on a working instance. No browser role has direct table access. The function checks the signed-in user, derives the role from the membership row and executes bounded actions in a transaction. A pair stores up to 100 activity events plus current working state. Do not put medical notes or private contact details in this demo.
