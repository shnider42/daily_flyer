# Dayboard private account and shared workspace database

This directory contains the reviewed source for optional private account boards and shared workspaces. SQL cannot read browser storage; the client submits an initial private board only after explicit review and confirmation. A newly created shared workspace starts with one **General** area and no tasks or projects.

Release **1.7.0** adds one owner-only private board per verified account, separately enabled from shared teams, on `dedicated` or explicitly approved `shared-project` hosting. The December 11, 2026 choice is to reuse the existing **MayhemManaged** Supabase project on its Free plan, while retaining separate Dayboard data and workspace permissions. The source configuration stays disabled until target-specific hosted checks pass. All four migrations and the rollback-only 26-check SQL verification have completed on the approved backend. The user reported successful hosted account verification on December 12, completing the private-release prerequisites. Real-user migration/reopen remains post-activation acceptance; see [the rollout evidence](../TEAM_ROLLOUT.md#private-account-release-170--staging-evidence) and PR 43 for deployment status. Existing Auth hooks and settings remain unchanged.

A fresh Dayboard installation requires all **four** production migrations in filename order: team workspaces, pilot admission, imported-source compatibility, and private personal boards. The first two were originally generated with Supabase CLI `3.2.0`; the third adds schema-v3 source validation, and the fourth was generated with Supabase CLI `3.6.0` and adds the private-board contract. The tests load the complete migration set into an isolated PostgreSQL-compatible PGlite database. Inspect the actual target's migration history before applying missing files; do not replay installed migrations or create a second backend to avoid checking history. The admission migration starts with **zero approved organizers**.

## Access boundary

Every application RPC requires an Auth user with a confirmed email, a non-anonymous account, and no current ban or soft deletion. Authorization uses the database membership records and `auth.uid()`. User-editable profile metadata supplies a display name only. An account or role from MayhemManaged supplies no Dayboard membership or organizer approval. The separate Before User Created hook is callable only by the Auth service and is an admission mechanism for a dedicated project; do not register it globally on a shared project.

Only `public.dayboard_workspaces` is directly readable. Its SELECT policy restricts shared rows to verified current members and personal rows to their verified owner, including when an invalid extra membership exists. Clients have no direct INSERT, UPDATE, or DELETE privileges. The table carries workspace metadata and a revision counter for change notifications; it does not contain tasks, invitation tokens, or personal Today selections.

Task, project, area, membership, invitation, receipt, activity, and pin records live in `dayboard_private`. Keep this schema outside the Data API's exposed schema list. Row-level security is enabled, with no client table access grants. Public RPC wrappers use `SECURITY INVOKER`; narrowly granted private `SECURITY DEFINER` workers perform complete identity, membership, role, version, and value checks. All function search paths are fixed, and internal helpers are not callable by authenticated clients. No service-role or secret key belongs in the browser configuration.

Shared-workspace owners invite and remove members. Private boards reject invitations and extra memberships server-side, and their kind and owner cannot be changed. Every member may edit shared tasks, projects, and areas. Task assignment must refer to a member of the same workspace. Today selections belong to the signed-in person and are omitted from shared activity. Completing, archiving, putting aside, or removing a task clears its Today selections. Member removal clears that member's assignments and pins, increments affected task versions, and revokes new reads and writes. Previously downloaded information cannot be remotely erased from a person's device.

## Workspace admission and hosting modes

An organic visitor can use the personal browser board without an account. In both hosting modes, login alone does not create or upload a board. Any existing verified account may explicitly create its one owner-only private board. An approved organizer may separately create shared workspaces; invitees must explicitly accept the email-bound invitation before receiving membership. An invited member cannot create a shared workspace without organizer approval. Personal boards do not consume shared organizer quotas.

The private `organizer_approvals` registry records normalized email addresses, enabled status, an owned-workspace limit (default **3**, configurable from 1 to 100), and approval/update timestamps. It is empty after a fresh migration. The browser cannot read or change this registry. The create operation independently checks the verified account's current database email against enabled approval, locks that account while checking its quota, and locks the approval row against concurrent operator changes. Editing a JWT's claimed email or profile metadata cannot grant approval. A capability response is display guidance; creation always repeats the server checks.

### Shared-project account and activation boundary

`DAYBOARD_HOSTING_MODE=shared-project` uses the existing verified identities in the approved MayhemManaged backend. Dayboard's tables and RPCs remain separate, and each application retains its own membership and data authorization. The shared account, password/recovery and account closure affect both applications. Project capacity, service limits and availability are shared as well.

**Do not register `dayboard_private.before_user_created` as a global Auth hook on this project.** Installing the reviewed migration creates the private function and grants; it does not register the hook. Leave it unregistered on the shared backend so Dayboard's closed-admission rule does not block MayhemManaged registration. Preserve project-wide Auth providers, signup behavior, email confirmation, Site URL, existing redirects, recovery settings and hooks. A proposed change to those shared settings must be evaluated as a change to both applications.

Before activating this mode:

1. Confirm the exact user-approved project and inspect its tables, policies, functions, Auth configuration and migration history. Install only missing Dayboard migrations, in order, and keep `dayboard_private` outside exposed Data API schemas. Verify that existing application data and access settings remain intact.
2. Use existing verified identities. A MayhemManaged login, profile role or email address alone must not permit shared workspace creation, listing another person's private board, or reading/writing unauthorized content. Add organizer approval only for the specifically approved identity through the trusted operator connection.
3. Verify approved creation, current-member access, email-bound invitation review and explicit acceptance, denial before acceptance, member revocation and invitation expiry/revocation. A new Dayboard invitation does not create an Auth account; account creation and recovery remain in the existing account application.
4. Verify each selected sign-in method below and record its actual hosted result. Do not change project-wide Auth settings or register the Dayboard hook to make a local test pass.
5. Verify multiuser saves, reconnection, selected copying, backup/recovery and the shared-account privacy notice. For shared-team activation, record `DAYBOARD_SHARED_PROJECT_APPROVED=true` and `DAYBOARD_WORKSPACE_ACCESS_VERIFIED=true` only after these checks, alongside the selected authentication attestations. Private-only activation instead requires `DAYBOARD_PERSONAL_ACCESS_VERIFIED=true` after private ownership, migration and retry checks plus independent-client loading/update coverage; keep shared teams disabled. The user's hosting approval is already recorded; the access-verification flag still requires actual test evidence.

### Dedicated-project signup and activation boundary

The default `DAYBOARD_HOSTING_MODE=dedicated` uses a Dayboard-only Auth project. Hosted new-account admission is restricted to a specific enabled organizer approval or a currently pending invitation for that email. Admission itself does not join a board.

The Before User Created hook permits only an enabled approved email or a matching invitation whose `revoked_at` and `accepted_at` are null and whose expiration is in the future. It returns one generic rejection without workspace names or approval/invitation details. It is `SECURITY INVOKER`, with Auth-only execution and column-level SELECT grants for the admission fields. Auth cannot read token hashes or the operator inventory through those grants. No public application RPC accepts an email to look up approval.

**Applying SQL alone does not activate this signup restriction.** For a dedicated deployment:

1. Inspect migration history and apply any missing production migrations to the selected Dayboard-only project. Keep `dayboard_private` outside exposed schemas.
2. In Supabase **Authentication → Hooks**, register and enable the **Before User Created** Postgres hook `dayboard_private.before_user_created`, URI `pg-functions://postgres/dayboard_private/before_user_created`. The migration supplies the required schema usage, function execution, column SELECT and RLS permissions for `supabase_auth_admin`.
3. Keep anonymous sign-in disabled and email confirmation required. Verify the intended login method and exact callback where email links are enabled. The hook must be active before new email-account creation; disabling all signup would also prevent first-time invitees from creating their accounts.
4. Add only the explicitly approved organizer's email through a trusted operator connection. With authorized test identities, verify unrelated signup rejection, positive organizer/current-invitee admission, and expired/revoked invitation rejection. Confirm explicit acceptance, organizer quota enforcement and registry/inventory isolation.
5. Record those hosted results before setting `DAYBOARD_AUTH_ADMISSION_VERIFIED=true`. Finish the applicable sign-in, multiuser, recovery and privacy checks before enabling shared mode.

The provider references are [Before User Created hook](https://supabase.com/docs/guides/auth/auth-hooks/before-user-created-hook) and [Auth hook configuration and permissions](https://supabase.com/docs/guides/auth/auth-hooks). Local SQL tests do not establish hosted hook registration or mail delivery.

### Authentication modes and build attestations

`DAYBOARD_AUTH_MODE` accepts `email-link` (default), `password`, or `password-and-email-link`.

| Mode | Client behavior | Required login attestations |
| --- | --- | --- |
| `email-link` | Uses `signInWithOtp`; shared-project sets `shouldCreateUser:false`, dedicated mode retains `shouldCreateUser:true` behind the admission hook | `DAYBOARD_EMAIL_PROVIDER`, `DAYBOARD_SMTP_VERIFIED=true`, `DAYBOARD_AUTH_CALLBACK_VERIFIED=true` |
| `password` | Uses `signInWithPassword` for an existing verified account; no Dayboard registration or password-reset flow | `DAYBOARD_PASSWORD_AUTH_VERIFIED=true` |
| `password-and-email-link` | Both methods are available with the same hosting-specific account-creation boundary | All password and email attestations above |

Password input is passed directly to the provider without trimming and is not stored by Dayboard. A successful response must identify the same verified, non-anonymous user in a valid session; rejected SDK sessions are cleared locally. Normal session handling remains with the Auth SDK. Login does not create a workspace, accept an invitation or upload the personal board. See the provider's [password sign-in](https://supabase.com/docs/reference/javascript/auth-signinwithpassword) and [email-link/OTP sign-in](https://supabase.com/docs/reference/javascript/auth-signinwithotp) references.

The hosting attestations are separate: shared-project requires `DAYBOARD_SHARED_PROJECT_APPROVED=true`; dedicated requires `DAYBOARD_AUTH_ADMISSION_VERIFIED=true`. Private boards additionally require `DAYBOARD_PERSONAL_ENABLED=true` and `DAYBOARD_PERSONAL_ACCESS_VERIFIED=true`. Shared teams on a shared project additionally require `DAYBOARD_TEAMS_ENABLED=true` and `DAYBOARD_WORKSPACE_ACCESS_VERIFIED=true`. Keep `DAYBOARD_TEAMS_ENABLED=false` for the private-only release. These combine with the selected login attestations above. `DAYBOARD_ACCOUNT_APP_URL` is an optional shared-project HTTPS origin for the existing account site; credentials, path, query and fragment are rejected. Backend configuration uses the confirmed `DAYBOARD_SUPABASE_URL` HTTPS origin and its `DAYBOARD_SUPABASE_PUBLISHABLE_KEY`.

These are manual release attestations, not authorization controls or evidence by themselves. Set them only after recording the corresponding actual hosted checks. Password-only verification does not satisfy email delivery or callback gates; an email-only deployment must not offer password entry. The build rejects unknown hosting/auth modes. Keep `DAYBOARD_TEAMS_ENABLED` disabled until the selected deployment is verified, and never ship service-role, secret or SMTP credentials to the browser.

### Operator approval and suspension

Run approval changes only from a trusted operator connection or the project's SQL Editor. Replace the placeholder with the specific approved email; the placeholder itself fails validation. This is not a browser operation and does not send an invitation or email.

```sql
insert into dayboard_private.organizer_approvals(email,workspace_limit)
values (lower(btrim('<approved-email>')),3)
on conflict(email) do update
  set enabled=true,workspace_limit=excluded.workspace_limit,updated_at=now();

-- Stop further shared Dayboard workspace creation. On a dedicated project this
-- also stops approval-based new-account admission through the registered hook.
update dayboard_private.organizer_approvals
  set enabled=false,updated_at=now()
  where email=lower(btrim('<approved-email>'));
```

Disabling approval **does not suspend existing workspace access**, freeze a workspace, revoke existing invitations, or delete data. On a dedicated project, a matching current invitation remains an independent new-account admission route. On a shared project, existing account access remains governed by the account application; a Dayboard invitation still requires explicit acceptance for workspace access. Existing owner/member permissions remain as described above, including an owner's ability to invite members within the workspace limits. Lowering a quota below the current owned count stops new creation without deleting any boards. Retrying a previously successful create request returns its existing authorized workspace even after the quota falls or approval is disabled; it never creates another board.

Use the owner-controlled member-removal and invitation-revocation operations for Dayboard-only access removal. These operations do not remove the shared Auth identity or the person's MayhemManaged access. Owner removal, whole-workspace deletion and ownership transfer require a defined lifecycle operation; the current owner cannot simply be removed as a member.

An actual account suspension uses Supabase Auth's supported account controls. On a shared project, **a ban or account deletion affects the identity used by both Dayboard and MayhemManaged**, and password/recovery changes are shared too. Confirm that cross-application scope before an account-wide action; do not use it as a shortcut for Dayboard-only removal. Dayboard RPCs and metadata RLS check current database ban status, so a previously issued JWT does not preserve Dayboard access. A ban does not erase downloaded information, disable other members' accounts or revoke pending invitations. A workspace-wide freeze is not implemented.

## Operator hosting inventory

The private invoker view `dayboard_private.host_inventory` is for a trusted database operator only. There is no browser SELECT grant, public RPC, or Auth-service grant for it. It reports workspace identity/name, owner ID/email, membership count, pending and historical invitation counts, live task/project/Area counts, removed-record count, live and retained serialized model bytes, pin/receipt/activity row counts, and the latest activity timestamp. It returns no task titles, task/note bodies, invitation tokens, or token hashes.

```sql
select * from dayboard_private.host_inventory
order by last_activity_at desc,workspace_id;

-- Project-wide Auth counts cover every application on a shared backend.
-- Accounts with no Dayboard membership may be ordinary MayhemManaged users.
select
  (select count(*) from auth.users where deleted_at is null) as project_auth_account_count,
  (select count(*) from auth.users where deleted_at is null and email_confirmed_at is null)
    as project_unconfirmed_account_count,
  (select count(*) from auth.users u where u.deleted_at is null
    and not exists(select 1 from dayboard_private.members m where m.user_id=u.id))
    as project_accounts_without_dayboard_memberships,
  (select count(distinct user_id) from dayboard_private.members) as dayboard_member_account_count,
  (select count(*) from public.dayboard_workspaces) as workspace_count,
  (select count(*) from dayboard_private.invitations
    where revoked_at is null and accepted_at is null and expires_at>now())
    as pending_invitation_count;
```

`live_model_bytes` is the UTF-8 size of serialized live task/project/Area JSON. `retained_model_bytes` includes those same records plus removed-record tombstones. Neither is total physical database storage: indexes, row overhead, Auth, membership, pins, invitation history, receipts, activity, WAL, and provider backups have additional costs. Use the provider's database/disk metrics for total capacity and billing oversight; on a shared project those metrics and the project-wide Auth counts include both applications. Review distinct Dayboard-member counts and workspace counts separately. The view counts retained operational rows so their growth remains visible without loading task/note text. No automatic host dashboard or alerts are implied by this query.

## Private account board lifecycle

`kind` is `personal` or `shared`, with a unique personal owner index. `dayboard_personal_workspace()` reads the verified account's board or returns `null` without creating anything. `dayboard_create_personal_workspace(p_board,p_request_id)` locks the Auth account, validates a schema-2/3 board, and creates the board atomically only if none exists. It preserves IDs, task numbers, creation/update timestamps, Today pins, notes/checklists, source evidence, archive/completion state, project links and Areas. Invalid input leaves no partial workspace. Browser originals and migration backups are retained by the client.

If a private board already exists, a new create request returns it unchanged with `created:false`; an empty new browser cannot overwrite it. Exact retries return the original creation result with a matching `receipt.requestId` and `receipt.replayed:true`. Reusing a request ID with a different payload fails. The client checks receipt identity before treating an upload as confirmed and retains uncertain requests for the same signed-in account.

The private metadata table retains the initial schema and settings seed. Settings initialize per-account/workspace preferences on a new device; later display and review choices are browser-specific. Ordinary private edits use the existing record-version commit protocol. New imported private tasks retain validated creation/update history and unused task numbers; collisions allocate a new number. Private JSON import is Merge only in the client, preserving Today and stable IDs. Personal ownership is enforced by lookup, snapshot, locks, listing and metadata RLS; invitation and membership guards also apply to direct API attempts.

## RPC contract

| Function | Result and authorization |
| --- | --- |
| `dayboard_capabilities()` | Verified current user's shared-workspace `{mayCreateWorkspace,workspaceLimit,ownedWorkspaceCount}`. Missing/disabled approval yields limit 0; quota exhaustion also makes `mayCreateWorkspace` false. |
| `dayboard_workspaces()` | Authorized `{id,name,kind,ownerId,role,memberCount}` list; the client separates personal and shared destinations. |
| `dayboard_personal_workspace()` | Verified owner's private snapshot or `null`; read-only. |
| `dayboard_create_personal_workspace(p_board, p_request_id)` | Verified account's one private snapshot, top-level `created` boolean and `receipt:{requestId,replayed}`; an existing board is unchanged. |
| `dayboard_create_workspace(p_name, p_request_id)` | Approved organizer below their owned-workspace quota only; returns a new empty snapshot. The request UUID makes retries idempotent. |
| `dayboard_snapshot(p_workspace_id)` | Current member's authorized snapshot. |
| `dayboard_commit(p_workspace_id, p_request_id, p_changes)` | Atomic changes plus a snapshot and action receipt. |
| `dayboard_invite(p_workspace_id, p_email)` | Shared owner only; returns `{id,email,token,expiresAt}`. |
| `dayboard_invitations(p_workspace_id)` | Shared owner only; pending invitations without bearer tokens or hashes. |
| `dayboard_invitation_preview(p_token)` | Confirmed matching email only; returns `{workspaceName,email,expiresAt,alreadyJoined}` without joining or revealing board contents. |
| `dayboard_accept_invite(p_token)` | Confirmed matching email only; consumes the invitation and returns the joined workspace. |
| `dayboard_revoke_invite(p_workspace_id, p_invitation_id)` | Shared owner only; revokes an unused invitation. |
| `dayboard_remove_member(p_workspace_id, p_user_id)` | Shared owner only; removes a non-owner and returns the resulting snapshot. |

Snapshots identify `workspace.kind` and `workspace.ownerId`, and carry the model payload in `data`: schema **3** when any live task has a validated `source` field or a private board was initially created from schema 3; otherwise schema **2**. Tombstones alone do not upgrade an empty live board. The imported-source migration preserves bounded source fields, original scalar evidence and field fingerprints during explicit copying, saves and exports. It adds no external account connection or automatic upload. The server validates imported private task numbers and original timestamps, and governs subsequent updates, authorship and record versions. Times use UTC ISO strings with millisecond precision. Assignment and authorship appear separately in `assignees` and `audit`; they do not add unsupported fields to the personal task model.

The `versions` object contains maps for `tasks`, `projects`, `areas`, and the current person's `pins`, including tombstones. Snapshot tasks include only live records. A task's `today` field is projected from that person's private pin. `members` contains the workspace membership directory, and `activity` contains the latest 30 non-pin actions.

Each commit change has this shape:

```json
{
  "entity": "task",
  "id": "stable-record-id",
  "operation": "put",
  "expectedVersion": 3,
  "value": {"id": "stable-record-id", "...": "complete validated model payload"},
  "assigneeId": null
}
```

Use `task`, `project`, `area`, or `pin` as the entity and `put` or `delete` as the operation. `expectedVersion: 0` creates a record that has never existed. Restoring a tombstone requires its current version. A pin's value is `{ "pinned": true }` or `{ "pinned": false }`; deleting a pin also unpins. A batch may affect each entity/ID pair once. Create a task before its pin in the same batch. Dependent area/project/task changes are validated together before the transaction commits.

A successful commit returns a `receipt` with `requestId`, `replayed`, and the versions produced by that action. Retrying the exact request UUID and payload returns the **current** snapshot while preserving those original receipt versions. Reusing a request UUID for different work is rejected. Conditional Undo must use the receipt versions for the affected records; it must never replace a whole workspace snapshot. A newer edit to any affected record rejects the complete Undo atomically. Edits to unrelated records remain independent.

Permission failures use SQLSTATE `42501`, stale record versions use `40001`, and invalid command values use `22023`. Constraint failures also reject the complete transaction. No partial command batch is saved. Recurring completion and its new occurrence must be submitted in one batch with the original task's expected version.

## Invitations and notifications

Invitations are bound to the normalized email address and expire after seven days. Creating another pending invitation for the same email revokes the prior one. Only a SHA-256 token hash is stored; the random bearer token is returned once. Acceptance is idempotent for the same account while it remains a member. A removed member cannot reuse a consumed invitation to rejoin. Generating a link does not send email or contact another person.

When `supabase_realtime` exists, the migration publishes workspace metadata changes only. Clients refetch an authorized snapshot after notifications, reconnects, and periodic checks. Membership removal must be handled by clearing the selected shared view when the next authorized read fails; a connection alone is not proof of access. Polling remains necessary when a project has not enabled Realtime.

## Resource and retention bounds

The database accepts at most 10,000 live tasks, 1,000 live projects, 10 MiB of live model payload, and 12,000 changes / 12 MiB per transaction. A workspace may have up to 100 members and 100 pending invitations. An approved organizer may own up to their operator-set quota, **3 by default**. Other accounts may not create shared workspaces. Any eligible verified account may separately create one owner-only personal workspace, with no invitations or additional members. There is no fixed area-count limit within the payload bound. These are initial operational limits, not billing tiers or total-storage caps.

Record tombstones and request receipts are retained to protect retries and conditional Undo. Activity records currently remain in the database, although snapshots return only the latest 30. This initial implementation does not include automated workspace deletion, ownership transfer, or retention cleanup. Define and test those lifecycle operations before wider use; deleting database rows ad hoc would weaken retry and Undo guarantees. On a shared project, backup/restore and account deletion must account for MayhemManaged data and identities as well. A Dayboard JSON export preserves board content but not Auth identities, permissions, invitations, receipts or complete history. Restore into a separate recovery environment first rather than overwriting unrelated live application data.

## Local verification and activation gates

From `apps/dayboard`, run:

```sh
node --test tests/personal-database.test.mjs tests/personal-client.test.mjs tests/team-admission.test.mjs tests/team-database.test.mjs tests/shared.test.mjs tests/shared-source.test.mjs tests/shared-auth.test.mjs
```

The database admission tests create only synthetic `.invalid` identities in an isolated in-memory database; the client integration fixture uses reserved `example.test` identities. The SQL suites load all four production migrations and exercise permissions under `anon`, `authenticated`, and `supabase_auth_admin`. They cover the initially empty approval registry, denied unrelated signup, approved/invited signup, revoked/expired/consumed invitations, quotas, user-metadata and claimed-email forgery, approval disabling, operator inventory accuracy/isolation, verification, RLS isolation, owner controls, retry receipts, stale edits, private Today pins, conditional Undo, server task numbering, browser-compatible string/date/URL validation, cross-workspace references, atomic recurrence, and member removal. Source tests verify schema-v3 copying, save/reopen/export compatibility, source validation and unchanged personal bytes. Auth tests verify the selected login modes and use a separate SQL cohosting scenario to confirm that pre-existing application identities require Dayboard approval or invitation acceptance for shared workspaces while unrelated application records, policy and grants remain unchanged.

PGlite runs PostgreSQL semantics in one local engine; these tests do not validate Supabase's hosted Auth provider, hook registration, PostgREST transport, actual browser sessions, Realtime delivery or multi-connection lock scheduling. Before enabling team mode, verify those integrations on the selected project with authorized test identities and the applicable hosting boundary above. Exercise simultaneous creation at quota, competing edits, member removal while another session is open, retry/reconnect, selected schema-v3 copying and unchanged personal storage. Verify only the login methods being enabled; preserve the account application's configuration on a shared project. Inspect grants/RLS/publication and complete backup/recovery and privacy checks. Keep the feature disabled until the target-specific evidence is recorded.

## Migration history and safe application

| Version | Migration | Purpose |
| --- | --- | --- |
| `20261116232917` | `dayboard_team_workspaces` | Shared workspace records, membership, invitations, versioned saves and guarded RPCs |
| `20261116232927` | `dayboard_pilot_admission` | Organizer approval/quota, dedicated-project Auth-hook function and operator inventory |
| `20261211170000` | `dayboard_import_source` | Validated imported-source metadata and schema-2/schema-3 snapshot compatibility |
| `20261212144143` | `dayboard_private_personal_board` | One owner-only account board, atomic initial migration, private settings seed and retry-safe creation |

For a fresh Dayboard installation on the approved shared backend, apply all four files in order after checking for naming collisions and reviewing the existing application inventory. Creating the hook function does not register it, and **shared-project hosting leaves it unregistered**. On an existing Dayboard installation, inspect the hosted migration history and apply only missing reviewed migrations. Reconcile differing recorded versions with the exact installed SQL before proceeding; never replay table-creation migrations or treat local filenames as proof of hosted state.

### Historical dedicated-project alignment — November 16–17, 2026

The connector assigned hosted versions `20261116232917` and `20261116232927` on the original dedicated Dayboard development project. The CLI-created files were renamed to those exact returned versions after deployment, with SHA-256 checks confirming unchanged SQL bytes and ordering. The November 17 record also documented a registered admission hook and one negative Auth check on that dedicated project; see [the historical hosting checkpoint](../HOSTING.md#historical-dedicated-project-checkpoint--november-1617-2026).

That history does not establish that any migration has been applied to MayhemManaged, that the original project is currently healthy, or that the new shared-project Auth/access checks have passed. Record each new hosted application and verification against its actual project in [TEAM_ROLLOUT.md](../TEAM_ROLLOUT.md).
