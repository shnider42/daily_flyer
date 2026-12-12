# Dayboard hosting runbook

Dayboard is operated by **Holtsnider Tech**. Release **1.7.0** adds private account boards independently of shared teams, using the supported dedicated or explicitly approved shared-project backend. On December 11, 2026, the user chose to reuse the existing **MayhemManaged** Supabase backend on its Free plan, with separate Dayboard data and workspace permissions. The four Dayboard migrations have been applied to that approved backend. On December 12, the user reported successful completion of the read-only account check, clearing the final password-authentication prerequisite for private-only activation. Shared teams remain disabled. Deployment evidence is recorded in [PR 43](https://github.com/shnider42/daily_flyer/pull/43).

The committed source configuration remains disabled. Enable a deployment only after recording its actual target and the checks for the selected hosting and authentication modes in [TEAM_ROLLOUT.md](TEAM_ROLLOUT.md). Keep the public application origin and personal-browser storage key unchanged.

## Release 1.7.0 hosting choice

| Setting | Selected design and operational boundary |
| --- | --- |
| Public application | [dfe-dayboard.onrender.com](https://dfe-dayboard.onrender.com/); existing personal boards stay on this origin |
| Hosting mode | `shared-project`, reusing the approved MayhemManaged Supabase project; verify the project's exact reference and migration history before applying SQL |
| Account identity | Existing verified MayhemManaged accounts; Dayboard does not register accounts or reset passwords in this mode |
| Application data | Dayboard's `public.dayboard_workspaces`, `public.dayboard_*` RPCs and `dayboard_private` records; existing MayhemManaged records remain separate |
| Application authority | One owner-only private board per verified account, created explicitly; shared workspaces still require organizer approval or accepted membership. A MayhemManaged role grants no access to another person's board |
| Account administration | The shared identity, password/recovery and account closure affect both applications; Dayboard-only removal must use Dayboard membership and invitation controls |
| Capacity and availability | Both applications share the project's limits, resources and availability. Reusing the Free plan is the approved choice, not a separate capacity allocation or a guarantee about later plan changes |
| Hosted evidence | Migrations applied; 26 hosted SQL checks passed and fixtures rolled back; invalid password login rejected without a session. User reported the read-only check's successful sign-in, private lookup and sign-out result on December 12. Real-user migration/reopen remains post-activation acceptance |

**Do not register Dayboard's global Before User Created hook on the shared MayhemManaged project.** The hook is a dedicated-project admission mechanism and would also gate the other application's new accounts. Do not replace project-wide signup, provider, Site URL, redirect, email or recovery settings as part of Dayboard setup. Inspect the existing configuration and verify the selected login method without changing the other application's account flow. A future change to shared Auth configuration is a change to both applications.

The default `dedicated` mode remains available for a Dayboard-only project. It requires its own tested Before User Created hook and admission flow; the shared-project exception must not be used to skip admission checks on a dedicated deployment.

## Historical dedicated-project checkpoint — November 16–17, 2026

The following is the recorded November 16–17, 2026 dedicated-project checkpoint. It is historical evidence, not a statement about the current shared-project deployment:

| Component | Recorded target / state at that checkpoint |
| --- | --- |
| Public application | [dfe-dayboard.onrender.com](https://dfe-dayboard.onrender.com/) |
| Render service | Static site `srv-dbocr5dg1s2s73er5e50`, branch `feat/dayboard-personal` |
| Build / published directory | `node apps/dayboard/build.mjs` / `apps/dayboard/dist` |
| Team candidate | `feat/dayboard-teams`; shared mode remains disabled |
| Dedicated Supabase project | **Dayboard**, `llkfchgbvnejrsqgvxgc`, healthy at provisioning; [project dashboard](https://supabase.com/dashboard/project/llkfchgbvnejrsqgvxgc) |
| Approved Supabase organization | **HoltsniderTech**, `esqhvarpcthnjgueshqg` |
| Database region | US East, `us-east-1` |
| Provisioning quote | **$0 / Free** for this project creation; not a promise that all hosting, email delivery or future usage will be free |
| Database SQL | Both migrations installed; all 10 application tables have RLS enabled; browser roles cannot read inventory, change approvals or invoke the Auth hook |
| Auth admission | Before User Created Postgres hook registered and enabled; one unrelated real OTP request rejected with its HTTP 403 message |
| Callback configuration | Site URL and sole allowed redirect: `https://dfe-dayboard.onrender.com/`; no wildcards |
| Data API exposure | `public` and `graphql_public` checked; `dayboard_private` excluded; defaults were not changed |
| Email delivery | Custom SMTP OFF; no custom provider configured |
| Remaining activation | Positive/invited Auth paths, invitation expiry/revocation, SMTP delivery, hosted multiuser/concurrency checks, recovery and deletion/retention operations |

The November 16 initial inventory contained **0 Auth accounts, 0 organizer approvals, 0 workspaces, 0 task records and 0 invitations**, with about 11.5 MiB of database/provider overhead. Security advisers returned no warning/error findings and seven informational “RLS enabled, no policy” entries for private tables intentionally accessed only through guarded functions. Do not add broad policies to silence those entries; see the [adviser explanation](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy).

Dashboard sign-in succeeded on November 17. The hook was saved as **ENABLED**; Auth allows new users through that hook, requires email confirmation, and has anonymous sign-in and manual linking OFF. Only the Email provider is enabled. Exact Site URL/redirect saves and exposed-schema inspection were confirmed in the Dashboard.

One real OTP POST with a unique `@example.invalid` address, `create_user: true`, PKCE `s256` and the published root redirect returned **HTTP 403** (`code: unknown`): **“Shared Dayboard access requires a current invitation or host approval.”** No user or session was created. At **2026-11-17 20:46:06 UTC**, post-request counts remained **0 Auth accounts, 0 organizer approvals, 0 workspaces and 0 invitations**. This verifies only the negative admission path. The [rollout evidence](TEAM_ROLLOUT.md#hosted-auth-configuration-and-negative-admission--november-17-2026) records the remaining checks; no release attestations were set and team mode remains disabled.

That project was dedicated to Dayboard. These observations do not establish its current health, account counts, delivery settings, or readiness, and they do not verify the MayhemManaged project. The separate SuggestionBox project is not a Dayboard deployment target. Record new target-specific observations in the rollout record rather than carrying these historical results forward.

## What an organic visitor creates

An ordinary visitor downloads the public application from Render. **This browser** retains the local board, which the operator cannot inspect, restore or erase through the hosting dashboard. Signing in only looks for an existing private board. Creating **My Dayboard** requires explicit review and upload; the local original and an exact migration backup remain. Subsequent account-board edits save to Supabase, and signing into the same account in another browser opens that saved board. Display and review preferences remain device-specific.

Private mode stores the owner's submitted board and operational records, prohibits invitation and membership additions, and requires no organizer approval. Private boards are excluded from shared organizer quotas. When enabled separately, shared mode stores account/session information and the team's submitted tasks, notes, checklists, links, imported source evidence, projects, Areas, assignments, membership and operational records in Supabase. The database independently enforces verified identity, organizer approval, creation quotas and workspace access. A successful login does not create a workspace, join a board, or upload personal content.

In `shared-project` mode, people sign in with an existing verified account from the account application. Password sign-in calls the provider's existing-account method; Dayboard does not create accounts or offer a separate registration/password-reset flow. Optional email-link sign-in sends `shouldCreateUser: false`. An optional account-application link can direct people to the existing account site. In `dedicated` mode, the email-link flow retains `shouldCreateUser: true`, with new-account admission independently restricted by the registered Dayboard hook. See the provider references for [password sign-in](https://supabase.com/docs/reference/javascript/auth-signinwithpassword) and [email-link/OTP sign-in](https://supabase.com/docs/reference/javascript/auth-signinwithotp).

The shared-project privacy notice must explain that the account and password are shared with MayhemManaged, while each application's data and access permissions remain separate. Password recovery, account closure, project limits and availability can affect both applications.

Dayboard adds no visitor analytics. Review the deployed providers' actual logging and retention behavior when updating the privacy notice: [Render logging](https://render.com/docs/logging), [Render's DPA](https://render.com/dpa), and [Supabase Auth audit logs](https://supabase.com/docs/guides/auth/audit-logs). The absence of an application analytics feature does not imply zero infrastructure processing. Shared-project Auth logs and account counts cover both applications; do not label them as Dayboard-only activity.

## Routine operator review

Use a trusted Supabase SQL Editor/operator connection for the private inventory:

```sql
select * from dayboard_private.host_inventory
order by last_activity_at desc, workspace_id;
```

It reports workspace identity/name, owner email, member and invitation counts, live and removed record counts, live/retained model bytes, pins, receipts, activity counts and last activity. It excludes task/note bodies and invitation credentials. The [database runbook](supabase/README.md#operator-hosting-inventory) also supplies project-wide Auth counts and distinct Dayboard membership counts. On a shared project, an account without a Dayboard membership may be an ordinary MayhemManaged account. No public dashboard or automatic alerts are provided.

Before admitting another organizer, and regularly during the pilot:

- Review approved organizers, their quotas, workspaces, membership/invitation counts and unexpected growth. A fresh Dayboard migration starts with an empty approval registry; inspect the actual target before adding approvals. The default approved-organizer quota is three workspaces.
- Compare `live_model_bytes` with `retained_model_bytes`. Removed-record payloads still count toward retained storage. Neither value is total PostgreSQL disk usage: indexes, Auth data, receipts, activity, other rows and provider storage add overhead.
- Check the project's database/disk metrics and the [organization Usage page](https://supabase.com/dashboard/org/esqhvarpcthnjgueshqg/usage); inspect Auth errors and any enabled email delivery failures. Shared-project metrics include MayhemManaged and Dayboard usage. Account for the email provider separately.
- Record operational findings and any approval/quota changes without copying task content or credentials into notes or logs.

Routine administration uses metadata and aggregate counts. Privileged operators can technically access hosted content; this is not end-to-end encryption. Open content only for a specific support request or documented security/operational investigation, limit the scope, and record the reason. Knowing the service's users, workspaces and resource consumption does not require routinely reading their task bodies.

Keep the selected deployment on the approved Free plan. Recheck the actual project plan, limits and any quote before changing resources, and record the impact on both applications. Do not treat a usage limit or spend cap as a universal budget or a recovery guarantee. See [Supabase cost control](https://supabase.com/docs/guides/platform/cost-control).

## Access and deletion requests

Use **[chris@holtsnidertech.com](mailto:chris@holtsnidertech.com)**, the contact published on the [Holtsnider Tech website](https://www.holtsnidertech.com/), for privacy, support, access or deletion requests. Verify the requester and affected account/workspace before acting. Personal-browser data must be handled on that person's device; the operator has no hosted copy unless the person explicitly saved it to an account or shared workspace.

There is currently **no automated account/workspace deletion or retention purge**. Removed tasks retain payloads for Undo; receipts, activity and invitation history remain stored. Do not promise that removing a card or member erases all hosted records, or claim a fixed deletion deadline that has not been implemented. Agree on the request's scope, check shared ownership and dependent records, and document the outcome and any retained copies. Do not delete rows ad hoc: that can break retry/Undo guarantees or other members' work.

Disabling organizer approval stops new shared workspace creation, not private-board creation, existing membership or invitations. For Dayboard-only removal, use the documented member/invitation controls; owner removal and whole-workspace deletion require a defined lifecycle operation. On the shared project, an Auth ban, password/recovery change or Auth-account deletion affects the same identity used by MayhemManaged. Do not use a project-wide account action as a substitute for Dayboard-only access removal. A ban does not erase downloads or freeze an entire workspace. See [operator approval and suspension](supabase/README.md#operator-approval-and-suspension).

## Gates before private account mode is enabled

Use the approved backend without registering Dayboard's signup hook or changing existing Auth settings. Verify owner-only read/write and invitation denial, explicit migration preservation, unchanged existing account boards on second-browser setup, receipt retries, stale-write rejection, and independent edits. The 199-test integrated suite, rollback-only [26-check hosted database verification](qa/verify-hosted-personal.sql), and anonymous public-API denial are recorded in the rollout. Complete successful existing-account password login before private-only activation. A SQL fixture or rejected login does not establish a working signed-in browser session. Real-user migration and save/reopen across browsers are post-activation acceptance checks; do not create an empty actual-user board solely to run them.

Private mode requires `DAYBOARD_PERSONAL_ENABLED=true` and `DAYBOARD_PERSONAL_ACCESS_VERIFIED=true`, plus the selected hosting and authentication attestations below. Keep `DAYBOARD_TEAMS_ENABLED=false`. Initial migration retains the browser original and backup; JSON imports to a saved private board are Merge only. Account content is owner-only within the application, with the same privileged-operator and retention boundaries as other hosted content.

## Gates before shared mode is enabled

1. **Verify the target and SQL history.** Confirm the selected hosting mode and exact project. Inspect migration history and install only missing migrations in order; a fresh Dayboard installation needs all four production migrations. Inspect grants, RLS, advisers and publication. Keep `dayboard_private` outside exposed schemas and browser roles away from the approval registry, inventory and internal helpers. Verify existing application tables, policies, functions and Auth settings remain intact on a shared project.
2. **Verify the hosting-specific access boundary.** For `shared-project`, retain existing Auth behavior and do not register the Dayboard signup hook. Confirm that an existing verified account without Dayboard approval/membership cannot create or read a shared Dayboard board, that explicit organizer approval permits creation, and that invitation acceptance grants only the intended workspace. For `dedicated`, register and test the Before User Created hook, approved/invited admission and expired/revoked invitation rejection before enabling account creation. The historical hook result above applies only to its recorded project and date.
3. **Verify each enabled login method.** Password mode requires a real successful login for an existing verified account and rejection of an invalid login; confirm that no account, workspace or personal-data upload is created by login. If email links are enabled, identify the actual sender, test delivery to an invited address outside the infrastructure organization, verify the exact Dayboard callback and invitation return, and preserve the account application's existing callbacks and settings. Do not set email attestations from a password-only test. Current provider references: [password](https://supabase.com/docs/reference/javascript/auth-signinwithpassword), [email links/OTP](https://supabase.com/docs/reference/javascript/auth-signinwithotp), [SMTP](https://supabase.com/docs/guides/auth/auth-smtp) and [rate limits](https://supabase.com/docs/guides/auth/rate-limits).
4. **Complete hosted multiuser QA.** Verify two real sessions, simultaneous creation at quota, competing edits, removal while another session is open, reconnect/retry and continued personal-board isolation. Include selected copying of imported schema-v3 data and a saved project reopened from another session. Local tests do not establish hosted Auth/PostgREST/Realtime or multi-connection behavior.
5. **Establish recovery and retention operations.** Test the chosen backup/restore procedure and define how pilot deletion requests are fulfilled. A board JSON export does not restore identities, authorization, receipts or history. On a shared backend, recovery and account deletion must account for both applications; do not restore the whole project over newer MayhemManaged work. Ensure the privacy notice matches the selected account model and deployed providers.

## Build configuration and recorded attestations

| Variable | Meaning and when it is required |
| --- | --- |
| `DAYBOARD_PERSONAL_ENABLED` | `true` enables private account boards after their gates pass; independent of shared teams |
| `DAYBOARD_PERSONAL_ACCESS_VERIFIED` | `true` required whenever private account boards are enabled, after hosted owner isolation, preservation and retry checks plus independent-client loading/update coverage |
| `DAYBOARD_TEAMS_ENABLED` | `true` enables shared teams after their separate gates pass; remains false for the private release |
| `DAYBOARD_SUPABASE_URL` | Confirmed backend HTTPS origin, with no path, credentials, query or fragment |
| `DAYBOARD_SUPABASE_PUBLISHABLE_KEY` | Browser publishable key for that project; never a service-role, secret or SMTP key |
| `DAYBOARD_HOSTING_MODE` | `dedicated` (default) or `shared-project` |
| `DAYBOARD_AUTH_MODE` | `email-link` (default), `password`, or `password-and-email-link` |
| `DAYBOARD_SHARED_PROJECT_APPROVED` | `true` required for `shared-project`; records authorization to share the account system, capacity and availability |
| `DAYBOARD_WORKSPACE_ACCESS_VERIFIED` | `true` required when shared teams are enabled on `shared-project`, after hosted approval/membership/invitation isolation checks; not required for private-only mode |
| `DAYBOARD_AUTH_ADMISSION_VERIFIED` | `true` required for `dedicated`, only after the registered hook and its hosted admission behavior are verified |
| `DAYBOARD_PASSWORD_AUTH_VERIFIED` | `true` required for either auth mode that includes password sign-in, after actual existing-account login is verified |
| `DAYBOARD_EMAIL_PROVIDER` | Actual configured sender name, required for either auth mode that includes email links |
| `DAYBOARD_SMTP_VERIFIED` | `true` required when email links are enabled, after actual delivery verification |
| `DAYBOARD_AUTH_CALLBACK_VERIFIED` | `true` required when email links are enabled, after exact callback and invitation-return verification |
| `DAYBOARD_ACCOUNT_APP_URL` | Optional shared-project account-application HTTPS origin; no path, credentials, query or fragment |

`password-and-email-link` requires both the password and email evidence. A password-only deployment does not require email-provider, SMTP or email-callback attestations; it must not present email links as available. An email-only deployment does not accept a password. Unsupported mode names fail configuration before the SDK initializes.

**These values are manual release attestations, not server security controls.** They do not apply migrations, register a hook, configure a provider, change the account application's settings or prove a test occurred. Record the evidence before setting them. Verified identity and Dayboard database authorization enforce access independently of the client flags.

Keep `DAYBOARD_TEAMS_ENABLED` disabled until the selected deployment's gates pass. Follow [TEAM_ROLLOUT.md](TEAM_ROLLOUT.md) for acceptance evidence and the [database runbook](supabase/README.md) for migration and operator commands.
