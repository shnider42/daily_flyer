# Dayboard account and team rollout

## Current boundary

Release **1.7.0**, prepared on `feat/dayboard-personal-sync`, adds private cross-browser **My Dayboard** independently of shared teams. Private release prerequisites are complete, including the user's December 12 report of a successful hosted account check. Deployment evidence is recorded in [PR 43](https://github.com/shnider42/daily_flyer/pull/43). Real-user migration and browser save/reopen remain post-activation acceptance checks. **Shared teams remain disabled.** The public service retains its existing origin and browser storage key. **This browser** remains available without an account; signing in never uploads its content.

The dedicated Dayboard Supabase project is paused. Its restore attempt was refused because the account's two active Free-project slots are already occupied by MayhemManaged and SuggestionBox. The user explicitly approved using **MayhemManaged's existing backend for Dayboard, with separate boards and permissions, while staying on the Free plan**. Dayboard must not register its project-wide Before User Created hook on that shared project or change MayhemManaged's global Auth behavior. Existing verified accounts authenticate first. Dayboard permits one explicitly created private board for its owner and separately enforces organizer approval and membership for shared workspaces.

The integrated **1.7.0 build passes 199 tests with zero failures or skips**, including private migration, owner isolation, receipt validation, import preservation, conflict recovery, preference failures and UI/configuration boundaries. Its new migration is `supabase/migrations/20261212144143_dayboard_private_personal_board.sql`. Local tests do not establish successful hosted login or multiple browser sessions. The November evidence below describes the separate dedicated project.

The public [privacy policy](public/privacy.html), served at [privacy.html](https://dfe-dayboard.onrender.com/privacy.html), is included in personal release **1.2.1**, branch commit `ab9c64d`. Its Render deployment was verified live. The [hosting runbook](HOSTING.md) records the actual infrastructure, operator inventory, storage oversight, privacy contact, and activation duties.

This document separates implemented protections from deployment evidence still required. Passing an in-memory PostgreSQL test is not evidence that hosted sign-in, email delivery, transport, or multiple database sessions work correctly.

## Private account release 1.7.0 — staging evidence

| Check | Observed result and limit |
| --- | --- |
| Database installation | All four reviewed Dayboard migrations applied to the approved MayhemManaged backend. Existing Auth hooks and settings were left unchanged. |
| Hosted private authorization and preservation | [Rollback-only SQL](qa/verify-hosted-personal.sql) returned `ok:true`, **26 checks passed**, and no failures. It used two temporary synthetic Auth rows, actual `SET LOCAL ROLE authenticated`, verified claims and the production RPCs. No DDL, password credentials, `auth.identities` rows or sessions were created. |
| Checks exercised | Read-only lookup; creation without organizer approval; original task/project/Area/settings/Today preservation; second empty-browser creation leaves saved content unchanged; exact-request receipts; independent edits; stale-record rejection; lost-response recovery; private invitation denial; owner and outsider direct-table denial; outsider snapshot/list/commit denial. |
| Cleanup | A separate post-rollback query found **0 fixture users**, **0 Dayboard workspaces** and **0 organizer approvals**. Existing counts remained **1 Auth account**, **1 MayhemManaged workspace** and **0 Moneyboard budgets**. No current user's board was migrated. |
| Anonymous public API | Private lookup through the public SDK returned HTTP **401**, SQLSTATE **42501**, and `data:null`. No private board was disclosed. |
| Hosted password rejection | The production `TeamService` rejected invalid credentials with `invalid_credentials` and `signedIn:false`. No email or signup request was made. |
| Successful existing-account check | On December 12 the user replied **“verified”** after being asked to report the checker's **Account connection verified** result. That success appears only after password sign-in, two independent private-board reads and sign-out. This is user-reported manual evidence, not an agent-observed login. |
| Hosted advisers | No Dayboard warning or critical finding. Existing warnings were disabled leaked-password protection and the `mm_workspaces` RLS initplan finding. Private-table RLS-without-policy and unused-index/FK informational entries are expected for this design; no broad client policies were added. |
| Private-only activation | Sign-in prerequisite completed. Record the production deployment and live configuration/UI checks in PR 43; do not enable shared teams. The read-only checker did not create an empty actual-user board. |
| Post-activation acceptance | Explicitly migrate the real board from its original browser or backup, then reopen and save from the second browser. This has not been performed. SQL role tests and independent-client tests do not establish real-user browser synchronization or Realtime. |

Initial account creation is explicit and preserves the original browser record plus `dfe.dayboard.v1.before-account-v1.<account-id>`. The account has one owner-only board; invitations and extra members are rejected server-side. An already saved board always wins over a second browser's creation attempt. Private backup imports merge, and display/review preferences remain device-specific. The local original and the account board become independent copies; later edits on **This browser** do not automatically join account edits.

For release, set only the private-account flags based on the recorded evidence. Keep shared teams disabled. Shared organizer/invitation pilot gates below are separate and have not been declared complete by this private-board verification.

## Historical shared-project checkpoint — December 11, 2026, 19:18 UTC

The selected MayhemManaged project is `yogviezrkcpkdibcrarg`. Read-only inspection confirmed it is healthy and currently contains the existing `mm_workspaces` and `mb_budgets` application tables, both with RLS enabled. Its migration history contains `private_workspaces` and `moneyboard_private_budgets`; it contains no Dayboard migrations, tables, or private schema. No Dayboard DDL was still running at the last check. Preserve both existing applications when installing Dayboard.

The migration connector request remained pending and ended with `aborted by user`, without a success result. A subsequent inventory confirmed that it had not created Dayboard objects. No organizer approval, test account, verification function, or release attestation was installed. The connection reports database-write permission; the cause of the stalled action remains unresolved. Do not treat the prepared migration files or the successful local build as a hosted deployment.

The 1.6.1 production build passed **157 tests with zero failures**, with shared mode disabled. Render's service had no Dayboard activation variables set at this checkpoint. The existing verified organizer identity has a password credential, which confirms account compatibility only; no real password login or hosted workspace-access test has yet been completed for this target.

For persistent projects, this release provides shared project records and tasks inside a workspace once the backend is activated. A richer project lifecycle with project-level owners, human/agent contributor roles, review or approval stages, and autonomous agent execution remains future work. Workspace owner/member roles and task assignments do not implement that broader model.

## Future shared-team pilot scope

Use the explicitly approved shared MayhemManaged project and two authorized, verified identities after the password-auth and workspace-isolation gates pass. Start with synthetic tasks only. Approve one organizer explicitly; that person creates a workspace and invites the other. Both can edit shared work and assign tasks. Each person keeps a private Today shortlist and personal display preferences. Invitation links are generated for manual delivery; the app sends no invitations automatically.

Inspect the current approval registry on the selected project before rollout; its state is not inherited from the November dedicated-project inventory. The published business/privacy contact address is not automatically an approved application identity. Only explicitly approved organizers can create shared workspaces, with a default quota of **three owned shared workspaces**; private account boards do not count toward it. Membership requires explicit invitation acceptance. Invited members cannot create additional shared workspaces without separate approval. Their single private account board is separate. Existing MayhemManaged accounts and user-editable profile metadata provide no shared-workspace authority by themselves.

The initial shared-project UI offers **email and password** for an existing verified account. Dayboard does not create accounts or provide password resets. The UI and privacy policy explain that account identity, password changes, account removal, service limits, and availability apply to both applications while their content and permissions remain separate. Password inputs are cleared before submission; credentials are passed directly to Supabase Auth and are not copied into Dayboard persistence. Email links can be added only after their separate delivery/callback gates pass; shared-project requests cannot create new users.

Do not introduce comments, chat, public links, external integrations or organization-wide roles in this shared pilot. The explicit private-board migration in 1.7.0 is a separate owner-only flow. Those features are not needed to validate a shared board and would enlarge the data and permission model.

## Shared-team activation gates

| Gate | Required evidence | Current state |
| --- | --- | --- |
| Existing personal use | The same personal record survives opening the candidate; existing tasks, Areas, preferences, imports, and recurrence still work. Disabling both private and shared mode starts no Auth/backend client. | Local personal regression suite passes. Verify the actual candidate at the existing origin. |
| Explicit sharing | A new team is empty. Personal copying starts with no selection and discloses destination and counts. Unselected content and personal Today/settings are absent; source data remains unchanged. | Implemented and covered by selected-copy tests. |
| Account and board admission | Shared project: an existing verified account can sign in but gains no shared-board access without explicit approval/membership. Unrelated, revoked, and expired invitation paths fail. Dedicated project: retain the registered signup-hook tests as an additional gate. | Local shared-project SQL fixtures pass with unrelated application records and existing identities unchanged. Record actual shared-project Auth and RPC evidence before activation. |
| Organizer authority | Only explicitly approved organizers create shared boards; the default quota of three is enforced under simultaneous requests. Profile metadata and claimed email cannot grant approval. | Local authorization/quota tests pass. Hosted actual-account and multi-connection checks remain. |
| Authorized access | Anonymous and unrelated users cannot list/read/write a workspace, invoke owner actions, inspect invitations, or read another member's pins. Revoked members lose subsequent access. MayhemManaged data remains independently protected. | Local role and shared-project isolation tests pass. Inspect the selected project's grants/RLS/schema exposure and verify membership through hosted PostgREST. |
| Password sign-in | An existing verified account signs in from Dayboard, opens only authorized boards, and signs out locally. Incorrect credentials, unconfirmed identities, and account changes fail safely without uploading personal work. | Implemented with the supported Supabase password method; local client/UI tests pass. Hosted invalid credentials were rejected; successful password authentication must be recorded separately. |
| Email-link sign-in, if offered | The named provider delivers to an invited address outside the infrastructure organization; the exact Dayboard redirect and invitation return work. Shared-project email requests cannot create users. | Password-only release omits this flow. No SMTP or callback success is inferred from password-auth tests. |
| Concurrent work | Independent edits both survive. The second stale save to the same record is rejected with its draft intact. A slow refresh cannot replace a later save. Undo preserves unrelated edits and refuses affected newer changes. | Client and SQL tests pass. Repeat with two real browser sessions and separate hosted database connections. |
| Uncertain outcomes | Lose the reply after a successful write, retry the exact operation, and verify one task/one successor. Later draft text survives. Session change cannot replay a request as another account. | Idempotent client/SQL protocol tests and focused browser scenarios; live reconnect/auth-expiry checks remain. |
| Host oversight | The operator knows hosted account/workspace totals, retained data growth, and membership/invitation counts without routine task/note review. Public privacy information describes shared accounts and infrastructure. | Private inventory and privacy disclosures are implemented. Recheck selected-project counts/grants and total provider capacity; Auth totals include MayhemManaged identities. |
| Operations and recovery | Confirm Free-plan capacity, grants/RLS, database backup and restore, and scoped deletion/retention handling. Dayboard-only removal must not delete a shared account needed by MayhemManaged. | Shared-project use is user-approved. Record actual provisioning/recovery evidence; no completed hosted recovery is claimed by local tests. |
| Controlled adoption | Both pilot users can identify the current workspace, distinguish personal Today from shared status, and recover from conflict/reconnect without help. | Pilot not started. |

## Shared-project release configuration

Use `DAYBOARD_HOSTING_MODE=shared-project` and `DAYBOARD_AUTH_MODE=password` with the approved project's HTTPS origin and publishable key. After the remaining private-board checks pass, the private-only release uses:

```text
DAYBOARD_PERSONAL_ENABLED=true
DAYBOARD_TEAMS_ENABLED=false
DAYBOARD_SHARED_PROJECT_APPROVED=true
DAYBOARD_PERSONAL_ACCESS_VERIFIED=true
DAYBOARD_PASSWORD_AUTH_VERIFIED=true
```

A later shared-team release additionally requires `DAYBOARD_TEAMS_ENABLED=true` and `DAYBOARD_WORKSPACE_ACCESS_VERIFIED=true` after its separate hosted approval, membership, invitation and collaboration checks. The workspace-access attestation is not required for a private-only deployment. Set each flag only after its evidence is recorded; these manual attestations do not enforce server authorization. See PR 43 for the production activation result.

The dedicated defaults remain `hostingMode=dedicated` and `authMode=email-link`. Dedicated hosting still requires `DAYBOARD_AUTH_ADMISSION_VERIFIED=true`. Any email-link mode additionally requires a real `DAYBOARD_EMAIL_PROVIDER`, `DAYBOARD_SMTP_VERIFIED=true`, and `DAYBOARD_AUTH_CALLBACK_VERIFIED=true`. Password-only mode does not require SMTP and must not advertise sign-in emails, account registration, or password resets. An optional verified `DAYBOARD_ACCOUNT_APP_URL` provides an HTTPS link to the account application.

Apply the four Dayboard migrations to a fresh shared database only after checking for name collisions and existing migration history. Existing Dayboard installations must receive only missing migrations. Keep `dayboard_private` outside exposed schemas and never register its signup hook on MayhemManaged's project. Password sign-in does not require changing the existing Auth Site URL or adding an untested email redirect. Global Auth, existing application data/policies, and Free-plan settings remain under their existing control.

The current candidate has owner/member authorization but no ownership transfer or workspace deletion workflow. Define who is responsible for the workspace and how its content will be exported, retained, and removed before expanding beyond the pilot. Do not promise a recovery window until a backup method and restore procedure have been tested on the chosen service plan.

Disabling organizer approval stops new shared workspace creation; it does not revoke existing memberships or outstanding invitations. Use the documented Dayboard membership/invitation operations for application-scoped removal. A global Auth ban or deletion affects the shared identity in both applications and must not substitute for Dayboard-only removal. A workspace-wide freeze, automatic purge, and complete account/workspace deletion workflow are not implemented. See [operator approval and suspension](supabase/README.md#operator-approval-and-suspension).

## Historical dedicated infrastructure — November 2026

The user approved **HoltsniderTech** as the owning organization. The dedicated Supabase project **Dayboard** (`llkfchgbvnejrsqgvxgc`) was created in **US East (`us-east-1`)** using the actual **$0 / Free provisioning quote** and was healthy at provisioning. Both migrations were applied. This approval and project are separate from SuggestionBox; do not apply Dayboard changes to the SuggestionBox database. A $0 creation quote does not establish that email delivery, other infrastructure, or future resource changes will be free. See [HOSTING.md](HOSTING.md) for the project/dashboard inventory and cost monitoring.

**The Before User Created hook is registered and enabled** at `pg-functions://postgres/dayboard_private/before_user_created`. Dashboard authentication, hook registration, exact callback settings and exposed-schema inspection were completed on November 17. One actual hosted OTP request verified the negative admission path; the evidence and its limits are recorded below.

These historical settings belong to the paused dedicated project. They are not shared-project release attestations and must not be copied to MayhemManaged's global Auth configuration.

## Hosted Auth configuration and negative admission — November 17, 2026

Dashboard sign-in succeeded for **Dayboard / HoltsniderTech**. The Before User Created Postgres hook `dayboard_private.before_user_created` was created, displayed as **ENABLED**, and confirmed by a success notification. Read-only SQL inspection confirmed its `event jsonb → jsonb` signature, `SECURITY INVOKER`, empty search path and required Auth-only grants/RLS policies.

Verified settings:

- Allow new users: **ON**, with the hook restricting admission; anonymous sign-in and manual linking: **OFF**; Confirm email: **ON**; only the Email provider: **ON**.
- Site URL changed from the localhost default to **`https://dfe-dayboard.onrender.com/`**. The same exact URL is the sole allowed redirect; no wildcards. Both saves were confirmed.
- Exposed Data API schemas: **`public` and `graphql_public`**. **`dayboard_private` is unchecked**. Exposure defaults were inspected, not changed.
- Custom SMTP: **OFF**; no custom provider configured.

Exactly **one** real OTP POST used a unique `@example.invalid` address, `create_user: true`, PKCE `s256`, and the published root redirect. It returned **HTTP 403**, code `unknown`, with the exact message: **“Shared Dayboard access requires a current invitation or host approval.”** No user or session was created. Post-request counts at **2026-11-17 20:46:06 UTC** were **0 Auth accounts, 0 organizer approvals, 0 workspaces and 0 invitations**.

This verifies only rejection of an unrelated new identity. Approved-organizer/current-invitee signup, invitation expiry/revocation, email delivery, hosted two-user/concurrency behavior, recovery and deletion operations remain gates. No release attestations were set and team mode remains disabled. Dashboard evidence: [enabled hook](qa/dayboard-admission-enabled.jpg), [callback settings](qa/dayboard-auth-redirect.jpg), [exposed schemas](qa/dayboard-api-schemas.jpg).

## Hosted read-only verification — November 16, 2026

The dedicated project was healthy, both migrations were present, and the initial hosted counts were **0 Auth users, 0 organizer approvals, 0 workspaces, 0 task records, and 0 invitations**. No user was enrolled, invited, or approved during provisioning.

All **10 application tables** have RLS enabled. Inspected grants deny browser roles access to the private operator inventory, organizer-approval mutations, and Auth-hook execution. The security adviser returned **0 warnings, 0 errors, and 7 informational “RLS enabled, no policy” findings** for private tables intentionally accessed through guarded functions. Broad client policies should not be added to silence those entries.

The installed operator inventory reports metadata and aggregate live/retained counts, including removed-record payloads and operational-row growth, without task/note bodies or invitation credentials. Live/retained model-byte totals are not total database storage; monitor provider database/disk metrics and Auth accounts, including accounts without memberships, as described in [HOSTING.md](HOSTING.md).

At this November 16 inspection, the connector could not assume the managed Auth role and no actual Auth endpoint had been exercised. Hook registration, Dashboard inspection and the first negative Auth check were completed on November 17 as recorded above; the other activation gates remain open.

## Candidate verification record — November 16, 2026

The production build completed with team mode disabled and **90 passing tests**: 35 personal model/Area tests, 20 shared-client tests, 14 database tests, 7 admission tests, 11 UI-boundary tests, and 3 build-configuration tests. The client suite includes a two-user workflow against both production SQL migrations in isolated PGlite. The admission suite covers the empty registry, unrelated signup rejection, invitation lifecycle, organizer quotas, approval disabling, forged metadata/claimed email, and private inventory isolation. Build tests enforce the required provider declaration and manual attestations. This is local integration evidence, not proof of hosted sign-in, delivery, or multi-connection lock scheduling.

Browser checks used the production client source with a visibly labelled synthetic transport. The fixture's Content Security Policy blocked backend connections. These outcomes were observed through the rendered interface:

- The existing synthetic personal board opened with its tasks and custom Areas. Team mode was unavailable in the production-disabled build; ordinary capture still saved.
- A personal Inbox draft survived an unrelated pin/save action.
- A simulated remote edit made an already-open task editor reject its stale save while keeping the draft text visible.
- The synthetic server committed a new task once and deliberately lost both initial replies. The UI showed an unconfirmed save. Retrying confirmed the original receipt, with one committed action and one added task.
- Text entered after that failed reply remained in the editor after Retry. The UI explicitly distinguished the confirmed original save from the later unsaved draft.
- Expiring the synthetic sign-in returned to Personal and closed the shared view. Restoring the same synthetic account and using Restore draft reopened the correct workspace with the draft intact.
- A two-second delayed quick-capture reply preserved the next thought typed while saving. Submitting that thought created a separate task.
- Returning from the shared workspace left the same 15-task, 6-Area synthetic personal board visible.

The reusable fixture is in `qa/`; it is excluded from production assets. The oversized desktop iframe preview had an interaction issue with the new chooser; the direct production and synthetic pages both opened it successfully. No claim is made here about full mobile QA, real email delivery, hosted Realtime, or concurrent PostgreSQL lock scheduling. Those remain pilot gates.

## Connection and collaboration follow-up — November 17, 2026

The candidate now distinguishes confirmed shared saves from the freshness of the displayed board. A compact disclosure below the workspace header is available on desktop and mobile layouts. It identifies live updates, periodic checks, offline state, slow requests, delayed updates, and saves whose reply has not been confirmed. The details show the last authorized confirmation and the measured duration of the last successful request, including transport and server processing. A connected subscription never proves board freshness or that every teammate has received a change. Routine quick polling does not repeatedly announce a changing status to screen readers.

The store now ignores an obsolete refresh failure after a newer save, coalesces update notifications received during an active read into a follow-up read, refreshes on reconnect, and restores its live-transport label when a surviving subscription receives an update. Reconnect never automatically replays an uncertain write. Timers and browser listeners are removed when the workspace closes. These follow the existing DFE patterns of explicit acknowledgements, request identity, generation checks, and connection feedback while retaining Dayboard's record-level conflict and membership protections.

Task details use the existing authorized authorship metadata to identify the creator and last editor. The sign-in message explains the same-browser invitation-tab return; no authentication method, SMTP settings, admission policy, or hosted data changed.

Verification: the production build passed its existing gate with **100 tests**. New focused coverage checks the failed-read race, invalidation during an active refresh, monotonic timing and slow operations, offline/reconnect/disposal, no automatic pending-write replay, and the distinction between save confirmation and update freshness. The visibly synthetic QA fixture now includes offline and polling-only toggles and a three-second delayed save. Browser verification of these new visual states remains uncompleted: local Chromium could not start under the runtime restrictions, and the cloud browser could not access the local preview. This does not replace the hosted two-user and delivery checks above. Team mode remains disabled.

## Shared-team release sequence

1. Keep source team mode disabled while preparing the candidate. Verify the current personal board and privacy page at the existing public origin; retain the browser storage key and data.
2. Inspect and apply missing isolated Dayboard migrations on the user-approved shared project. Preserve MayhemManaged tables, policies, global Auth settings, and Free-plan configuration. Do not register Dayboard's dedicated signup hook there.
3. Use explicitly approved existing verified accounts. Complete hosted password sign-in, membership, invitation acceptance/expiry/revocation, and concurrency scenarios with synthetic content. Prove that another existing MayhemManaged identity cannot create or read shared Dayboard work without its own approval or membership. Verify email delivery/callbacks only if enabling email-link authentication.
4. Establish and test recovery, define pilot access/deletion/retention handling, and confirm the public privacy policy matches deployed providers. Set the manual release attestations only after the corresponding evidence is recorded.
5. Enable the small opt-in pilot only after all gates pass. Let the approved organizer create an empty workspace and explicitly choose whether to copy any real work.
6. Review confusing interactions and recovery behavior with the pilot users. Complete lifecycle and operational work before wider use.

## Rollback and recovery

The local browser app remains available when both hosted features are disabled. Private account and shared team flags can be disabled independently; disabling either client feature leaves its hosted records intact. Existing local originals and downloaded JSON backups remain available. The private account board is not an offline replica of the local browser board.

The private account app can remain available while shared mode is disabled. If a shared regression is found, stop new shared writes and redeploy with team mode disabled or restore the last personal-only release. Leave the team database intact while investigating. Disabling the client is not deletion or restoration of shared data, and it is not a substitute for server-side access controls.

Never restore an older full workspace snapshot over newer team edits as an Undo mechanism. The application uses conditional action-level Undo. For database recovery, restore into a separate recovery environment first, verify membership and content, and plan reconciliation before replacing live data.

A JSON team export can recover content as new records, but it does not preserve authorization, invitation state, server receipts, or audit history. Keep that distinction explicit in pilot instructions.

## December 12 hosted browser checkpoint

The corrected private QA fixture at `https://dfe-dayboard-account-check.onrender.com/ui/` passed browser checks on commit `b04138f802af5a047560139276000370a2b180d8`: existing account-board opening, confirmed task creation and Today pins, explicit first-upload review, and preservation of the separate local original. The initial browser check found a native timer receiver error; safe timer adapters and two strict regressions fixed it, and the full build now passes 199 tests. These are visibly synthetic UI results, separate from the 26 hosted database checks.

The read-only account connection checker at `https://dfe-dayboard-account-check.onrender.com/` uses the production password client and private lookup RPC, then signs out. It cannot create or edit a board and does not persist its session. A successful existing-account login through that page remains the final activation check. No production release attestation has been set.

## December 12 manual sign-in acceptance and release preflight

After the account-help correction was deployed as `f4a8163ef72d84ed46bb509ba925912819f3e6a4`, the user reported **“verified”** in response to the instruction to report **Account connection verified**. The checker's success path requires successful existing-account password authentication, two private-board lookups and sign-out; it never creates, uploads or edits a board. This records the user's manual test report, without collecting credentials or claiming that the agent independently observed the signed-in session.

The subsequent read-only preflight found the production branch still at `f0bc4290ad2f84b938e659ace117b0d43c46fe4f`, with the candidate four commits ahead and none behind. All 44 hosted Dayboard function signatures, security-definer flags and body hashes matched the previously verified baseline; the migration history was unchanged. Counts remained 1 Auth account, 1 MayhemManaged workspace, 0 Moneyboard budgets, 0 Dayboard boards and 0 organizer approvals. No user board has been migrated.

These results clear private-only activation using the configured password mode and approved shared project. They do not declare shared-team, real-user migration, cross-browser save/reopen, Realtime or recovery acceptance complete. Deployment commit, status and live public UI checks are retained in PR 43.
