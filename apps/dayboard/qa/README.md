# Synthetic browser QA for Dayboard

This manual QA fixture bundles the current production app, shared store, model, and team UI with an in-memory synthetic SDK transport. The generated page visibly identifies itself as **synthetic client/UI QA** and uses `connect-src 'none'`. No backend requests or emails are made.

The fixture is separate from the production build. Only `qa/dist/` receives an enabled synthetic configuration; production source and deployment configuration are not changed. Generated output is ignored by Git.

This does **not** verify backend authorization, row-level security, actual two-browser concurrency, email delivery, or hosted service behavior. Those require the real database tests and a separate staging check. The fake transport deliberately implements only the client flows described below.

## Build and serve locally

Use Node 22 or newer. From the repository root, install the app's dependencies if needed, then build and serve the fixture:

```sh
cd apps/dayboard
npm ci --include=dev --ignore-scripts
node qa/build.mjs
python3 -m http.server 4174 --bind 127.0.0.1 --directory qa/dist
```

Open `http://127.0.0.1:4174/` in a direct browser tab. Use a dedicated local port/origin, separate from any real Dayboard data. After a production fix, rerun `node qa/build.mjs` and reload the QA page. The generated `qa-build-info.json` records the production source hashes that were bundled.

The app starts on Personal as usual. Open **Workspaces → Test team** to enter the synthetic shared board. The account is the synthetic verified owner `owner@example.test`, with one synthetic member. The board starts with two tasks and one General Area.

The synthetic team server and sign-in live only in memory and reset on page reload. Personal work uses the production app's ordinary browser storage on the local QA origin. The fixture itself never reads, resets, or seeds the personal-board storage key. When multiple preview paths share one origin, they also share that origin's personal browser storage.

## Private-board UI fixture

Build the private mode explicitly; omitting the flag preserves the shared-team fixture above:

```sh
DAYBOARD_QA_PERSONAL=true node qa/build.mjs
```

The flag is compiled into the synthetic transport. Its generated configuration enables private boards, disables shared workspaces, and uses the shared-project/password sign-in layout. It starts signed in as a synthetic owner with two private tasks, including one Today pin. The product should open **My Dayboard** automatically; **Account & boards** should also offer **This browser**, without member or assignment controls. These are proposed visual checks, not evidence that the hosted product has passed them.

Use `/?empty=1` (or `/ui/?empty=1` when embedded below) to start without an account board. Add a synthetic task to **This browser**, then open **Account & boards → Save this board to my account** and inspect the explicit review. Creating the board uses the fixture's in-memory receipt handling. Reloading resets the synthetic account board; the independent browser copy remains on that QA origin. Do not import real work into this fixture.

After **Expire test sign-in**, the product's sign-in form accepts only `owner@example.test` with password `synthetic-ui-only`. The visible QA strip repeats these credentials and the no-real-account warning. **Restore test sign-in** is also available. No authentication, backend, or email request leaves this synthetic page; it is not a test of account security or real cross-browser synchronization.

## Read-only hosted account check

`qa/build-hosted-auth.mjs` creates a separate `qa/auth-dist/` page using an approved backend URL and public publishable key. It does not require or change any production enablement flags:

```sh
DAYBOARD_SUPABASE_URL=https://your-approved-project.supabase.co \
DAYBOARD_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_public_key \
node qa/build-hosted-auth.mjs
```

This checker uses a real existing-account password sign-in, reads the account's private-board status twice, and signs out. Its session stays in memory. It does not create a board, upload local work, or enable the production application. A successful check confirms only those limited sign-in/read/sign-out operations.

To include the already-built synthetic UI at `/ui/`, set `DAYBOARD_QA_INCLUDE_UI=true` when running that builder. Build the desired synthetic mode first; the hosted checker builder copies `qa/dist/` without rebuilding it. `/ui/` retains its synthetic warning, fake account, and `connect-src 'none'` policy. The real-account checker and synthetic UI are separate checks. The historical observations below retain their original scope and do not establish a result for either new flow.

## Visible QA controls

The labelled strip also appears inside open dialogs, allowing checks while an editor is open. Its controls remain operable during deliberately stalled saves.

- **Lose next save replies:** Arms the next commit. The synthetic server commits it once, then loses both replies for that request ID, including the client's automatic retry. The strip reports committed-save and lost-reply counts.
- **Remote edit first task:** Changes the first task's title and notes and advances its record version. It publishes a synthetic update notification only when the fixture is online with live notifications enabled. Polling can retrieve the edit independently.
- **Expire test sign-in:** Emits a sign-out event for the synthetic account.
- **Restore test sign-in:** Restores the same synthetic owner. This sends no email.
- **Delay next save 3s:** Commits the next save, then delays its response by three seconds, long enough to exercise the app's two-second slow-request indicator. It can be combined with expiry or lost replies.
- **Simulate offline:** Toggle button. When pressed, synthetic RPC requests fail and live notifications stop. Restoring it emits an online event and restores the selected live/polling mode. This changes only the fixture, not the browser's actual network connection or `navigator.onLine`. A connection lost during a delayed save leaves the commit intact and loses its reply.
- **Polling only:** Toggle button. When pressed, live notifications stop and the channel reports a connection error, but HTTP-style snapshots and saves remain available while online. Restoring it reconnects the synthetic channel. It does not fabricate a network latency value.

Both connection toggles expose their current state through `aria-pressed`; the strip announces the synthetic connection and notification modes. Request timings shown by the production connection UI measure the fixture's local execution and deliberate delay, not hosted network performance.

## Focused browser checks

| Check | Steps | Expected result |
| --- | --- | --- |
| Stale editor | Open the first shared task, type a draft, use **Remote edit first task**, then save. | The draft remains visible; the app detects that the record changed instead of overwriting the remote edit. |
| Uncertain save | Arm **Lose next save replies**, create a task, and save. | One server transaction and one new task are recorded; the app reports an unconfirmed save and keeps the draft. |
| Original-save recovery | After the uncertain-save error, type an additional edit, then use **Retry original save**. | The original receipt is recovered without another transaction or duplicate task. The additional typing remains available to save separately. |
| Sign-in expiry | Type an unsaved shared draft, use **Expire test sign-in**, then **Restore test sign-in** and the app's **Restore draft** action. | The app first returns to Personal. The draft is restored only for its original identity and workspace. |
| Slow save | Arm **Delay next save 3s**, then save a shared edit. Inspect the shared connection label and details. | After two seconds, the UI explains that confirmation is still pending. It shows a saved result only after the delayed reply completes. |
| Polling fallback | Press **Polling only**, use **Remote edit first task**, and wait for the next visible-tab poll. | Connection details identify periodic checks instead of live updates. The snapshot retrieves the remote edit; successful shared saves remain available. |
| Offline freshness | Press **Simulate offline** while a shared board is open. Inspect the connection label and details; then restore the connection. | The UI identifies the offline/stale state without marking existing confirmed edits unsaved. Reconnecting permits a fresh snapshot. |
| Lost connection after commit | Arm **Delay next save 3s**, save a shared edit, then press **Simulate offline** before the reply arrives. Restore the connection and use **Retry original save**. | The existing commit is recovered through its original receipt, without another transaction or duplicate task. Freshness recovery does not silently discard the pending operation. |
| Quick-capture overlap | Arm **Delay next save 3s**, submit an Inbox quick capture, and type the next thought while the reply is delayed. | Confirmation of the first save retains the next thought. Submitting that thought creates a separate task. |
| Personal isolation | Create synthetic personal tasks and Areas, switch to Test team and make changes, then return to Personal. | The same personal tasks and Areas remain, without team records being merged into them. |

Supported transport operations are workspace list/snapshot/commit, receipt replay, minimal update subscriptions, and an empty pending-invitation list. Workspace creation and invitation mutations return an explicit QA-unsupported error.

These are expected results for focused manual checks, not a record that the new connection scenarios have been executed. The production connection elements are `#shared-connection` and `#connection-label`; the QA build records the source hash of `connection-status.mjs` along with the app, shared store, and team UI.

## Connection follow-up verification

The production build gate passed with 100 tests after the connection follow-up. The new browser scenarios above have not been verified visually: the current execution environment prevented local Chromium from starting, and its cloud browser could not reach the local fixture. The earlier observed results below are retained with their original date; they are not evidence for the new status display.

## Observed browser result

The following image shows the synthetic candidate after the conflict, lost-response, same-account restoration, and delayed capture checks on November 16, 2026. The bottom strip identifies the test transport and reports its committed-save counts; this is not a live hosted team.

![Synthetic shared-workspace browser result](browser-result.jpg)

## Privacy release verification

`privacy-live.jpg` records the public privacy notice after the 1.2.1 release. The notice was inspected at desktop and 390px widths in the managed browser preview. The synthetic team fixture also verified that a full organizer allowance hides creation controls and that the signed-out panel explains invitation-only admission and links to the privacy notice before email entry. No hosted sign-in email or invitation was sent.

## Private account hosted SQL verification (1.7.0)

[`verify-hosted-personal.sql`](verify-hosted-personal.sql) runs all 26 assertions in one `BEGIN` / `ROLLBACK` transaction. It creates two synthetic `@example.invalid` Auth rows without password credentials, identities or sessions, assumes the actual `authenticated` role with transaction-local claims, and calls the production RPCs. It uses no DDL. The single JSON result reports aggregate pass/failure status without real account identifiers or content.

Coverage includes read-only lookup, one private board without organizer approval, migration history/Today preservation, unchanged existing remote content on second-browser creation, request replay, independent edits, stale versions, lost replies, private invitation denial and owner/outsider table/RPC isolation. The revised script passed **26/26 locally and on the approved hosted backend**. A separate hosted post-rollback count confirmed **zero fixture users and zero Dayboard workspaces**; existing application counts remained unchanged.

Run the complete script as one operator SQL request, retain its result, and independently verify fixture cleanup afterward. This proves the tested SQL authorization and transaction behavior. It does not establish successful password authentication, actual signed-in browsers, PostgREST transport, Realtime delivery or multi-connection lock scheduling. Successful hosted password login remains a release check; real-user cross-browser migration/reopen is post-activation acceptance in [the rollout record](../TEAM_ROLLOUT.md#private-account-release-170--staging-evidence).

## December 12 browser integration follow-up

The first hosted private fixture exposed a browser-only `Illegal invocation`: native timers had been stored and invoked with the board store as their receiver. The client now uses receiver-safe timer adapters, with two strict timer/clock regressions. The integrated build passes 199 tests. The corrected hosted fixture passed its visual recheck on commit `b04138f802af5a047560139276000370a2b180d8`: an existing private board opened automatically, a new task and Today pin were confirmed, a one-task local board was explicitly reviewed and uploaded, and switching back retained its original local task, notes, and Today pin. The account chooser clearly separated My Dayboard and This browser and kept shared projects disabled. These were synthetic transport/UI checks; successful real account login and production activation remain separate.

The user subsequently reported **“verified”** after being instructed to report the read-only checker's **Account connection verified** result on December 12. The manual acceptance and unchanged backend preflight are recorded in [the rollout record](../TEAM_ROLLOUT.md#december-12-manual-sign-in-acceptance-and-release-preflight). This satisfies the existing-account sign-in prerequisite without creating a board; actual migration and reopening the real board in another browser remain post-activation acceptance.
