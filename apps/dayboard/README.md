# Dayboard

A small Kanban workspace with customizable areas for work, life, and other projects. Built in the Daily Flyer repository as a static application. Release **1.7.0** adds a private account board for cross-browser use, separately enabled from shared projects. Private release prerequisites are complete, including the user's December 12 report of a successful hosted account check; deployment evidence is recorded in [PR 43](https://github.com/shnider42/daily_flyer/pull/43). Shared teams remain disabled. Existing display controls and schema-v3 imports remain available.

The public address and personal storage key stay the same. Read the public [privacy policy](public/privacy.html), served at [privacy.html](https://dfe-dayboard.onrender.com/privacy.html), and the operator [hosting runbook](HOSTING.md) for the data and hosting boundaries. Historical hosted evidence below is dated and must be rechecked before activation.

## Private account board (1.7.0)

When private account mode is enabled, **This browser** remains the independent local board and **My Dayboard** is the account's private hosted board. Sign in with an existing verified MayhemManaged account. Dayboard checks for an existing account board before offering creation, and opens an existing board unchanged. Signing in never uploads the local board. A new empty browser cannot replace an existing account board.

To bring an existing board across, open the browser containing it, choose **Save this board to my account**, and review the content before confirming. Alternatively, import its JSON backup into **This browser** first. The initial save preserves task IDs and numbers, creation/update dates, Today pins, notes, checklists, source details, completed and archived work, projects, and Areas. The original local record remains available, with an exact migration backup retained under `dfe.dayboard.v1.before-account-v1.<account-id>` before upload.

Each verified account can have one private board without organizer approval. Other accounts cannot read it, join it, or receive invitations to it. This does not enable shared projects. Later edits use record versions and retry receipts; conflicting edits preserve the draft, and an uncertain save must be confirmed by retrying its original request. Private JSON imports merge into the account board; whole-board replacement is unavailable there. Export includes Today and original task history. Display and review preferences stay specific to the browser; the initial settings seed supplies defaults on a new device.

The integrated build passes **199 tests**. Local tests cover preservation, account isolation, explicit migration, retries and conflicts. The hosted rollback-only SQL verification passed **26/26 checks**, with fixture cleanup confirmed separately. Hosted invalid credentials were rejected through the production client without creating a session. The user separately reported successful existing-account sign-in, private lookup and sign-out through the read-only checker. Real-user migration and save/reopen across browsers remain post-activation acceptance. See [the current rollout record](TEAM_ROLLOUT.md#private-account-release-170--staging-evidence).

## Historical shared-account checkpoint — December 11, 2026

The personal and team branches were reconciled and released as **1.6.0** with **144 passing local tests**. The **1.6.1** production build passes **157 tests**, adding coverage for existing-account password authentication, configuration gates, independent application permissions, and sign-in UI behavior. These checks use local browser-model and PGlite integration fixtures; they do not establish hosted sign-in, email delivery, Realtime, or multi-session browser behavior.

The dedicated Dayboard Supabase project is paused, and restoring it was refused because the account's two active Free-project slots are occupied by MayhemManaged and SuggestionBox. The user approved **sharing MayhemManaged's existing backend while staying on the Free plan**, with separate Dayboard boards and permissions. This release supports that choice explicitly: Dayboard can sign in existing verified accounts while its own organizer approval, membership, and invitation checks govern board access. Dayboard's dedicated signup hook must **not** be registered on this shared project. No global Auth setting or MayhemManaged application table is changed by this application build.

The selected initial authentication path is **email and password for an existing verified account**. Dayboard does not create accounts or reset passwords in shared-project mode; those actions belong to the account application. Email links remain separately gated on verified delivery and the Dayboard callback. The password-only path neither requires nor claims working SMTP. Do not set release attestations or describe shared workspaces as live until the corresponding hosted Auth, invitation, persistence, and recovery checks are recorded.

## Use

- The default board has Inbox, Next, In progress, Waiting, and Done. Someday and Archive are separate views.
- Only a task title is required. Areas, project links, dates, notes, checklists, priority, and estimates are optional.
- Pin tasks to Today. Three is a suggestion, not a blocking limit.
- Capture several tasks at once with Paste a list. One task per line; area tags such as `#career`, `#life`, or `#home-projects` optionally select the area. The dialog shows examples from the current board. Original area-ID tags continue to work after renaming.
- Drag cards between columns on desktop, or use the always-available status selector. Mobile uses one column at a time and supports List view.
- Repeating tasks generate the next occurrence on completion. Completing a recurrence and creating the next task are one undoable transaction.
- The public app starts with no tasks or projects. A separate local JSON import can provide starter suggestions. Clear suggestions only removes untouched starter tasks.
- Projects are a directory of user-entered links and context, not a list of automatic commitments. No personal project URLs are embedded in the public app.

## Import work (1.4.0)

Use **Import** beside New task, or **Settings & backup → Import work**. This is available on **This browser** and an enabled private **My Dayboard**. It does not activate the separate shared-workspace pilot.

- **ClickUp:** choose a task-data CSV export. IDs, task links, descriptions, statuses, dates, priorities, owners, checklists, and original columns are retained where provided.
- **Monday:** choose an Excel `.xlsx` export and select **Monday** as the source. Choose the worksheet to review; updates on other worksheets are not automatically joined to tasks. Formatting-only group/subitem relationships and hyperlink destinations are not reconstructed. Explicit parent IDs remain in source details.
- **Other task tables:** CSV, TSV, semicolon-separated files, and ordinary `.xlsx` workbooks can be mapped by column. A custom title column can be chosen even when automatic detection fails.
- **Slack, Teams, OneNote, or other text:** paste selected content, including relevant replies. Local rules suggest action lines and checkboxes. Reference passages, completed checkboxes, requests, and uncertain ideas start skipped. This is basic text extraction, not AI interpretation or a live account connection.

Every import previews editable titles, notes, statuses, priorities, due dates, and follow-up dates. Select an existing Area and optional Project for new tasks. Source status mappings and individual overrides are available for task tables. No new Areas or Projects are created automatically. New tasks are not pinned to Today, and imported recurrence rules are not activated.

Use a stable **Workspace / board name** across exports. Matching uses the source service, namespace, and item ID (or a supported task URL). Exact unchanged matches are skipped; changes require an explicit **Update existing task** choice. Title-only matches are possible matches and cannot overwrite existing tasks. Updates preserve local Area, Project, recurrence, and edited personal notes; checklist and task-field replacements are shown in the preview. Missing source records never delete Dayboard work.

The entire batch is one validated save. **Undo this import** restores the preceding board until another change is saved. Storage failures or stale concurrent edits leave the existing board intact and retain the preview. Source information is visible in task details and included in JSON backups. The first import advances the workspace to schema v3 and retains the exact previous saved record once under `dfe.dayboard.v1.before-imports-v3`; existing v1/v2 boards remain readable.

Files and pasted content are processed in the browser. Confirmed items and their source details save to the displayed destination: local storage for **This browser**, or the private account for **My Dayboard**. Preview files are not uploaded, no links are fetched, and no remote AI or third-party scripts are loaded. Preview data stays in page memory. Source attachments are references only. Files must be at most 8 MB for Excel or 5 MB of text for CSV/TSV; a batch may contain up to 500 proposals. Pasted text is limited to 100,000 characters. Excel reading requires a browser with `DecompressionStream('deflate-raw')`; use a current browser or CSV when unavailable. Encrypted/macro-enabled or malformed workbooks are rejected. Formulas are never evaluated; available saved values are read.

## Display (1.5.3)

Use **Display** in the top bar, or open it from Settings & backup. Choices apply immediately and are saved in the current browser:

- **Text size:** Standard (16px), Larger (18px, default), or Largest (20px). Interface text scales together, including task titles, controls, notes, and metadata. Task titles lead each card above its area and urgency cues, with bolder type and a larger scale than notes or labels in every display mode. At the default text size, board titles are 21px, list titles 20px, and Today titles 24px. A subtle black outline around task-title letters reinforces their edges across display modes; it is softer in light mode and omitted for printing and forced colors.
- **Title outline:** A live slider beneath the card preview adjusts the black letter edge from Off (0%) to Stronger (100%). The default 35% retains the subtle 0.35px outline; 100% is 1px. Its Default button resets only the outline. The setting saves per browser, follows every task view, and remains softer in light mode.
- **Spacing:** Comfortable shows card notes; Compact reduces card padding and gaps and hides card notes. Spacing does not change text size.
- **Contrast:** Standard, Balanced (the default for new preferences), or Stronger. Balanced combines readable edges with softer area colors; Stronger increases text and boundary contrast. Existing saved contrast choices are retained.
- **Card tint:** Subtle, Medium (default), or Rich. A card's background tint, left stripe, and labeled area marker identify its area in every layout.
- **Urgency emphasis:** Subtle, Standard (default), or Prominent. A separate badge on the right uses red for overdue, orange for today, yellow for the next seven days, and neutral gray for later or no date. Waiting tasks use the earlier applicable due/follow-up date. Completed and archived tasks are quiet and have no active deadline warning. High priority and pinning to Today do not change deadline urgency.
- **Urgency labels:** Labels + icons (default), or Icons only. Dates and accessible descriptions remain available in either setting.
- **Area colors:** Each area has a color picker and an individual Default button. Career defaults to blue, Life to green, legacy DFE to purple, and Custom to teal. New areas suggest an unused palette color where available. Other saved palette choices are preserved, and custom colors follow area identities through renames. The original DFE amber and Custom purple records stay intact; their recommended appearances use purple and teal to keep areas distinct and leave warm defaults for deadlines.
- **Color mode:** Dark or Light. The existing quick theme button remains available.

The same area/urgency language appears in board cards, task lists, Today, shortlist previews, Inbox, Dates & follow-ups, Someday, and Archive. Projects and review counts carry the same area color. Labels remain available on mobile, and calendar-day changes refresh deadline badges on return to the page or within a minute while open. The board retains its five columns and responsive mobile column selection. When five readable columns cannot fit, the desktop board scrolls horizontally rather than shrinking the lettering.

Text size, title-outline strength, contrast, tint, urgency emphasis/labels, and custom area-color overrides are stored separately under `dfe.dayboard.display.v1`; they do not modify the workspace or travel with JSON backups. Local theme and density preferences remain in workspace settings; hosted-board preferences use a per-account/workspace browser key. **Reset reading & colors** restores Larger text, the 35% title outline, Balanced contrast, Medium tint, Standard urgency with labels, and the recommended area appearance. It preserves color mode, spacing, and board data. Display changes work with the existing content-security policy; no external assets or inline HTML styles are needed.

## Areas

Fresh boards start with **Career, Life, and Custom**. Use **Add area** in the sidebar to create another, or the button beside **AREAS** to rename an existing area. **Area colors** in that manager opens the Display color pickers. The same manager is available from Settings & backup. Any area can be renamed; names must be nonempty, unique without regard to case, and at most 80 characters. There is no fixed area-count limit beyond the overall workspace storage limit.

Areas have stable identities, so renaming one preserves its task and project assignments, including archived tasks and recurring work. All task/project forms, filters, review counts, capture tags, and exports use the saved catalog. Boards with more than five areas use an area selector in the toolbar to keep controls compact. Areas cannot be deleted in this version.

Existing schema v1 boards automatically receive **Career, Life, DFE, and Custom**, with their original assignments, settings, and records intact. Reading an old board does not rewrite its saved record. Before the first edit is saved in schema v2, the exact original record is retained once under `dfe.dayboard.v1.before-areas-v2`. The live address and main storage key stay unchanged.

## Persistence and privacy

The application shell is public. **This browser** stores its independent local board under `dfe.dayboard.v1`. Opening the app, enabling account capability, or signing in does not upload it. **My Dayboard** is hosted only after explicit creation, and subsequent edits there save to the account. When both private account mode and shared mode are disabled, no authentication client or backend connection is started. There are no analytics or external fonts. The optional Supabase client is bundled with the application, rather than loaded from a third-party script host.

An organic visitor can use the personal board without creating a hosted account or workspace. The privacy policy distinguishes browser-local content, infrastructure processing, and content deliberately saved to a private account or shared workspace. For hosted boards, routine operator oversight uses account/workspace metadata, counts, retained payload sizes, and activity timestamps; the operator inventory does not return task/note bodies or invitation credentials. This is not end-to-end encryption: privileged administrators can technically access hosted content. See [HOSTING.md](HOSTING.md) for operator access, storage monitoring, and the remaining retention/deletion limitations.

Download a JSON backup to preserve the entire workspace, including area names and base palette markers, or transfer it manually. Custom Display color overrides are browser preferences and are excluded from the backup. Schema v1, v2, and v3 backups can be imported. Schema v3 includes imported source metadata. Merge adds incoming records and keeps the newer timestamp for matching tasks; current project and area metadata win matching-ID collisions. Distinct imported areas keep their own identities even if their names collide, in which case the imported name receives an `(imported)` suffix. On **This browser**, Replace validates the entire file before replacing that local workspace. Private account JSON imports support Merge only, preserving IDs and Today without replacing newer account work wholesale. CSV export uses current area names and is for reading in spreadsheets, not complete restoration. CSV cells are protected against formula execution.

Writes validate state before persisting. A failed durable write does not publish the change to in-memory state. A previous snapshot supports recovery, and conflicting writes from another tab are rejected. Corrupt local data is never silently reset. A valid replacement import is the explicit recovery path. Settings clearly describe device-local storage, backup, and lack of notifications. Due dates are in-app dates; they do not send messages or system reminders.

## Optional shared workspaces

When the shared pilot is enabled, use the account and board selector to keep **This browser**, private **My Dayboard**, and each named shared workspace separate. In shared-project mode, use an existing verified MayhemManaged account. The two applications share account identity, password, account removal, service limits, and availability; their application data and permissions remain separate. Signing in does not create or join a Dayboard workspace and does not upload personal content. A password is passed directly to Supabase Auth and is not retained in Dayboard's data, drafts, logs, or storage; the SDK stores the resulting session in Dayboard's separate namespace.

Only an approved organizer can create a shared workspace, with an operator-set quota of **three owned shared workspaces by default**. A private account board does not consume this quota. Other people must explicitly accept a current invitation for their verified email. Organizer approvals are explicit; a business support/contact address is not automatically approved as an application account. In dedicated hosting mode, the registered Before User Created hook additionally restricts new account creation to approved organizers or current invitees. That project-wide signup restriction does not apply to the shared MayhemManaged account system.

A shared workspace starts empty with a **General** area; it does not inherit the personal board's categories or records. Creating a workspace makes that approved organizer its owner. Every current member can read and edit its tasks, notes, projects, and areas. Owners additionally manage invitations and member removal. Assignees must be current workspace members. Invited members do not gain permission to create shared workspaces. Their own private account board is a separate capability.

Invitations are email-bound, expire after seven days, and require verified sign-in with the invited address. The person reviews the destination before accepting. Owners receive a copyable link; this application does not send invitation messages automatically. Removal stops future authorized reads and writes, clears assignments, and preserves existing shared work. Previously downloaded content cannot be recalled.

**Copy from personal board** starts with no Areas selected. It shows the destination and content counts before adding independent copies. Only the selected Areas and disclosed content are included, including any imported source evidence attached to the selected tasks. Personal originals, Today selections, display choices, and review history are not uploaded. Copies receive new record IDs; subsequent personal and shared edits are independent. A task's invalid or cross-Area project/recurrence reference is cleared in the prepared copy rather than pulling in unselected private context. The additive `20261211170000_dayboard_import_source.sql` migration must be applied before a schema-v3 task is shared.

Shared Today selections are private to the signed-in person. Theme, spacing, and review preferences use an account-and-workspace-scoped browser key. Text size and contrast remain device preferences. Auth uses a separate storage namespace. None of those team keys replaces `dfe.dayboard.v1` or its existing backups.

Shared writes submit only changed records with their expected versions. Stale edits fail without overwriting the newer record. An open editor also checks the version from when it opened, including after a background refresh. A recurring completion and its successor commit together. Undo reverses only the original action, and fails atomically if a later edit changed an affected record. Unrelated edits remain intact.

A lost response leaves the save **unconfirmed**, not silently successful or safely failed. Retry resends the original request ID and payload; the server receipt prevents duplicate tasks. Further shared changes and workspace switching are blocked until that result is resolved. Drafts stay visible on errors, and confirming an earlier save does not erase later typing. Session or access loss switches back to Personal. Unfinished team drafts and pending requests remain in memory in that tab, scoped to the original account and workspace; restoring them requires fresh membership authorization. They are not an offline queue and do not survive closing the tab.

JSON team exports contain board content and assignment references. Import adds independent copies, matches assignments only to existing members, and never imports membership or replaces shared work. JSON export is useful for content recovery; it is not a database backup of permissions, receipts, or activity history.

The server schema and exact RPC/access contract are documented in [supabase/README.md](supabase/README.md). Disabling organizer approval stops future shared workspace creation; it does not suspend an existing membership or revoke outstanding invitations. The database runbook describes those separate controls. The staged deployment and acceptance criteria are in [TEAM_ROLLOUT.md](TEAM_ROLLOUT.md), and current infrastructure/operations are recorded in [HOSTING.md](HOSTING.md).

## Hosted pilot status — November 17, 2026

The user-approved dedicated Supabase project **Dayboard** (`llkfchgbvnejrsqgvxgc`) has been created in **HoltsniderTech**, using the **$0 / Free provisioning quote**, in US East (`us-east-1`). It was healthy at provisioning. Both migrations are installed. The November 16 initial inventory had **0 Auth users, 0 organizer approvals, 0 workspaces, 0 task records, and 0 invitations**.

All 10 application tables have RLS enabled. Inspected grants prevent browser roles from reading the operator inventory, changing organizer approvals, or executing the Auth hook. Security advisers reported **0 warnings, 0 errors, and 7 informational findings** for private tables with RLS but no direct client policy; these tables intentionally use guarded RPC access.

**The Before User Created hook is registered and enabled.** Dashboard inspection confirmed email confirmation ON, anonymous sign-in/manual linking OFF, and only Email authentication enabled. New users remain allowed subject to the hook. The Site URL and sole allowed redirect are exactly `https://dfe-dayboard.onrender.com/`, with no wildcards. Exposed schemas are `public` and `graphql_public`; `dayboard_private` is excluded.

Exactly one real OTP request for an unrelated synthetic address returned **HTTP 403** with **“Shared Dayboard access requires a current invitation or host approval.”** No user or session was created; post-request counts at **2026-11-17 20:46:06 UTC** remained **0 Auth accounts, 0 organizer approvals, 0 workspaces and 0 invitations**. This verifies only negative admission. Custom SMTP is OFF with no provider configured. Positive/invited signup, invitation expiry/revocation, delivery, hosted two-user/concurrency checks, backup/restore and deletion operations remain gates. No release attestations were set and team mode remains disabled; see [TEAM_ROLLOUT.md](TEAM_ROLLOUT.md) for evidence.

## Development and deployment

Use Node.js 22 or newer. The build installs pinned packages from `package-lock.json` if its build dependency is absent. Dependencies include the bundled Supabase SDK, esbuild, and PGlite for isolated PostgreSQL tests.

```sh
node apps/dayboard/build.mjs
```

The build checks all application modules, runs the personal, client, database, admission, UI, and build-configuration tests, bundles the browser application, and writes `apps/dayboard/dist/build-info.json`. Serve `dist`, not the unbundled `public` directory. Tests use synthetic identities and an isolated local database; they do not access a hosted project. Shared-account tests also load unrelated application tables, permissions, and existing Auth identities to check that Dayboard access remains independent.

Private account mode and shared teams are separate build options. After private-access and successful password-login verification, the selected private-only deployment uses:

```text
DAYBOARD_PERSONAL_ENABLED=true
DAYBOARD_TEAMS_ENABLED=false
DAYBOARD_SUPABASE_URL=https://APPROVED_SHARED_PROJECT.supabase.co
DAYBOARD_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
DAYBOARD_HOSTING_MODE=shared-project
DAYBOARD_AUTH_MODE=password
DAYBOARD_SHARED_PROJECT_APPROVED=true
DAYBOARD_PERSONAL_ACCESS_VERIFIED=true
DAYBOARD_PASSWORD_AUTH_VERIFIED=true
```

Shared teams additionally require `DAYBOARD_TEAMS_ENABLED=true` and, for this shared backend, `DAYBOARD_WORKSPACE_ACCESS_VERIFIED=true` after their own approval, membership, invitation and collaboration checks. Keep teams disabled for the private-board release.

The optional `DAYBOARD_ACCOUNT_APP_URL` supplies an HTTPS origin for the MayhemManaged account-management link. Omit it until the destination is verified. The defaults remain `DAYBOARD_HOSTING_MODE=dedicated` and `DAYBOARD_AUTH_MODE=email-link`. Dedicated mode requires `DAYBOARD_AUTH_ADMISSION_VERIFIED=true` after testing the registered signup hook. Password authentication requires `DAYBOARD_PASSWORD_AUTH_VERIFIED=true` after a successful hosted login with an existing verified account.

To offer email links, choose `DAYBOARD_AUTH_MODE=email-link` or `password-and-email-link`, name the actual sender in `DAYBOARD_EMAIL_PROVIDER`, and separately verify `DAYBOARD_SMTP_VERIFIED=true` and `DAYBOARD_AUTH_CALLBACK_VERIFIED=true`. In shared-project mode, email-link requests set `shouldCreateUser:false`; they never provision new identities. Password-only builds do not offer an email-link form or an account-registration/reset flow. The supported provider methods are [password sign-in](https://supabase.com/docs/reference/javascript/auth-signinwithpassword) and [email-link sign-in](https://supabase.com/docs/reference/javascript/auth-signinwithotp).

Do not enable these settings on the live service until the matching activation gates pass. Approval and `*_VERIFIED=true` flags are **manual operator attestations**, required by the build; they do not configure Auth, run the hosted checks, or replace server authorization. Record the evidence before setting them. The shared-project choice does not relax database identity, membership, invitation, organizer, or quota checks.

Only an HTTPS origin and publishable API key are accepted. Service-role and secret keys are rejected. The build permits connections only to that backend's HTTPS/WSS origin in its Content Security Policy. When disabled, the output contains an empty backend URL/key and retains the same-origin policy.

Render configuration:

- Service type: Static site
- Repository: `https://github.com/shnider42/daily_flyer`
- Release branch: select the reviewed release commit and verify the actual service target before deployment
- Build command: `node apps/dayboard/build.mjs`
- Publish directory: `apps/dayboard/dist`
- Auto deploy: on commit
- Local browser use needs no account credentials. Hosted modes use the public configuration above; no privileged server credential is shipped to the browser.

## Important boundaries

The shared release includes the current personal display controls and schema v3 import compatibility. External import parsing runs locally; approved items save to the selected local or private account board. Selected work can be explicitly copied into a shared workspace only when teams are enabled. Importing does not connect or synchronize external accounts.

Team activation still requires the hosted sign-in, invitation, concurrency, and recovery verification documented in [TEAM_ROLLOUT.md](TEAM_ROLLOUT.md).
