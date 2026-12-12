# MayhemManaged API implementation plan

**Next milestone.** Test the Sources experience with GitHub, Slack and Teams before requiring an advertising account. A nontechnical client should understand what to enter, where to find it, and what will appear in Mayhem. Use the no-account practice workshop first, then review the same flow with the user's public issue or selected message text. Real Google Ads spend reconciliation follows once this workflow is clear.

## Sources hub and current capability inventory

Audited against the deployed MayhemManaged branch on December 10, 2026. A provider offering an API, our adapter being implemented, a particular operator being authorized, and a successful recent request are four different facts. The Sources screen must preserve that distinction.

| Source | Implemented ingestion | Live adapter status | Destination |
| --- | --- | --- | --- |
| Nager Holidays | Country/year lookup, selected-date preview and deduplicated save | Public v4 API, on demand | Calendar |
| GitHub | One public issue URL, preview and duplicate detection | Public API, on demand; no private repositories or recurring sync | Project board |
| Google Ads | Seven completed days of spend for a configured customer and campaign; daily CSV also supported | Private single-operator pilot implemented; real account access must be configured and verified | Campaign ledger |
| Meta Ads | One-campaign daily CSV with explicit metric mapping | Provider API exists; adapter and authorization not implemented | Campaign ledger |
| LinkedIn Ads | One-campaign daily CSV with explicit metric mapping | Provider API exists; adapter and authorization not implemented | Campaign ledger |
| ClickUp | Task CSV and saved task/project links | Provider API exists; live list adapter not implemented | Project board and references |
| Slack | Selected pasted messages and thread links | Provider API exists; selected-message app not implemented | Project board and references |
| Microsoft Teams | Selected pasted messages and message links | Provider API exists; tenant consent and adapter not implemented | Project board and references |
| Google Drive | Saved document links and operator-written context | Provider API exists; file picker and document ingestion not implemented | References |
| SmartRead | Saved project links and a compatible task CSV | Exact vendor and API availability unconfirmed | References and project board |
| Built-in campaigns | Native entry and daily CSV | No external authorization needed | Campaign ledger |

`public/connections.mjs` is the source catalog and status presentation module. Each entry declares its actual method, destination, setup, scope, limitations and supported action. `app.mjs` binds these actions to the existing preview/apply workflows. The catalog makes no requests during rendering. Provider reads stay in their own adapter modules; shared account validation and persistence remain the only path into saved records.

The Sources hub exposes the three implemented API workflows directly. It explains unfinished adapters while preserving useful import and link paths. Provider selection preselects the appropriate task importer or restricts the campaign destination to that provider. Empty destinations offer a correctly configured campaign instead of an unusable import form.

### Status and request behavior

- **Available on demand** describes the public adapter's capability. It does not claim an active subscription or automatic updates.
- **Setup not checked / setup required / operator access required** state what blocks the Google pilot.
- **Configured · access unverified** means the required server configuration is structurally present. Only a successful Google report verifies API access for that request.
- **Last read succeeded / last read failed** describe an actual provider request during the current visit. File imports and local saves cannot establish API access.
- Requests have bounded timeouts. One read per provider runs at a time in a workspace. Switching accounts clears temporary status and prevents late responses from entering the new workspace or reopening an unrelated dialog.
- Read failures leave existing records in place. Provider errors give a next action and never expose raw upstream credential details. Google quota failures preserve a bounded retry delay when supplied; the application does not repeatedly retry in the background.
- Preview and apply are separate. Exact duplicates remain unchanged; replacing an existing spend amount requires selecting that day. Other metrics and notes remain intact. A competing cloud revision prevents stale application.

Request activity is intentionally **in memory for this visit**, not a durable sync log. Imported records and their existing provenance are persistent. Persistent connections, encrypted per-client credentials, multi-user OAuth, background jobs, automatic retries and sync history remain the next backend milestone. Do not label this release as a self-service integration platform.

## Sources usability and practice testing

The prepared Sources workshop supports samples for all 11 catalog entries without signing in or configuring a provider. Its practice workspace exists only in memory: it does not load authentication, account configuration, saved workspace data or real client records. Refreshing clears the practice work. It uses the same input parsers and account model as Mayhem so the preview and destination can be reviewed together. These files being prepared does not establish completed visual QA or a live deployment.

`public/source-guides.mjs` supplies source-specific instructions; `source-inputs.mjs` validates inputs; `source-review.mjs` presents editable task titles, dates and statuses with visible warnings. The practice modules and `sources-preview.html` / `sources-preview.mjs` provide the workshop, built by `build-sources-preview.mjs`.

| Route to try first | What the client supplies | What to explain and demonstrate |
| --- | --- | --- |
| GitHub | One public issue address, copied after opening **Repository → Issues → an issue** | The address contains `/issues/` and a number. A repository homepage, issue list or pull request is a different input. Read the issue into a preview; show its title, original link and open/closed status becoming a Project board task. Support a sample and an optional real public lookup. |
| Slack | Selected message text; optional original-message link and date | Explain how to copy the text and use the message's **⋯ → Copy link** when available. A project label is a name the client chooses, not an account ID. Review suggestions before adding tasks. A link alone does not fetch the conversation. |
| Microsoft Teams | Selected message text; optional original-message link and date | Select text and copy it, or use **Copy text / Copy message** on mobile. Use **More options → Copy link** if present; otherwise leave the link blank. The paste route works independently of personal versus work/school account setup. Do not require a tenant connection or substitute a chat invitation for a message link. |

For Slack and Teams, explain that the original date helps interpret wording such as “tomorrow”; leave an unresolved date blank and show why. Keep other people's commitments, ambiguous requests and contextual passages visible for review rather than silently treating them as accepted work. Preserve the selected source text and optional link, and keep separate passages distinct when they share one thread link. Show **input → proposed task → Project board** in the same exercise, with the destination workspace clearly named.

Other routes use their supported sample, CSV or saved-link behavior. In particular, a Google Ads **sample report/CSV** demonstrates campaign-ledger mapping; it is not a successful Google API connection. The actual Google Ads adapter remains the separately configured, single-operator, spend-only pilot below. Slack and Teams paste previews do not establish OAuth connections. Workshop actions do not write to providers or start background synchronization.

### Human help references

- [GitHub: navigating to Issues](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/creating-an-issue) and [issue URL examples](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/autolinked-references-and-urls).
- [Slack: copy a link to a message](https://slack.com/help/articles/203274767-Forward-messages-in-Slack).
- [Teams: copy message text](https://support.microsoft.com/en-us/teams/chat/copy-and-paste-text-in-microsoft-teams) and [copy a specific-message link](https://support.microsoft.com/en-us/teams/chat/share-a-link-to-a-specific-message). A saved link does not grant access to the original conversation.

The next visual review should establish whether the user can complete each of these three routes without explanation from the developer, recover from a wrong link, understand unchecked suggestions, edit a proposed date/status, save to the expected destination, and repeat an import without duplicating work. Use sample data first; real advertising credentials are not a prerequisite for this review.

## Available in the pilot

**Calendar → Find holidays** reads public holidays for the selected market and year from Nager Holidays. Select dates to create calendar events. Regional entries show their subdivision codes. Existing imports keep their identity after edits and backup/restore.

**Project board → From GitHub** reads one public issue by URL. Preview its title, notes, source and status before adding a task. Repeat imports offer to open the existing task. Both public lookups work in the example or private workspace and send only the market/year or public issue coordinates.

**Campaigns → Read Google Ads** is a single-operator, on-demand spend connector. It uses the dedicated project's Supabase Edge Function and a service account granted read-only access in Google Ads. The signed-in operator selects a local Google Ads campaign and enters the Google Ads campaign ID. The account-local, seven-completed-day preview shows amounts in USD, skips unchanged entries and requires explicit selection of changed amounts. Saving preserves the other metrics and notes. Conversion mapping and multi-client self-service OAuth are later milestones.

### Activate the Google Ads pilot

1. Enable the Google Ads API in the service account’s Google Cloud project and obtain the appropriate Cloud project access level for the intended test or production customer. In the chosen Ads customer, open **Admin → Access and security** and grant the service account email **Read-only** access. Google sunset developer tokens on September 9, 2026; this connector does not require or send one. [Google service accounts](https://developers.google.com/google-ads/api/docs/oauth/service-accounts) · [Cloud project access transition](https://developers.google.com/google-ads/api/docs/api-policy/developer-token) · [Access levels](https://developers.google.com/google-ads/api/docs/api-policy/access-levels)
2. In the dedicated MayhemManaged Supabase project's **Edge Functions → Secrets**, configure the following values. Use the verified operator's UUID from **Authentication → Users**. Keep credential values in the secret store. The frontend takes no provider secrets.

| Secret | Value |
| --- | --- |
| `MM_ADS_OWNER_ID` | UUID of the single authorized workspace owner |
| `MM_ADS_CUSTOMER_ID` | Target Ads customer ID, 10 digits without hyphens |
| `MM_ADS_SERVICE_ACCOUNT` | Service account credential JSON containing `client_email` and `private_key` |
| `MM_ADS_LOGIN_CUSTOMER_ID` | Optional manager ID, only for access through a manager |

3. The function is `mm-google-ads` with JWT verification enabled. Its source is under `supabase/functions/mm-google-ads`. It validates the user with Supabase Auth, checks the configured owner, and restricts its Google requests to the configured customer and two fixed reporting queries. An authenticated `{action: "status"}` request checks configuration shape without minting a Google token or calling Google. A different operator receives no customer or configuration details.
4. Open **Sources → Google Ads → Check setup**. Once setup is present, choose a local campaign and preview seven completed days. Compare the preview with a Google Ads export using the same reporting timezone. Reopen the preview after saving to check that identical rows are already recorded. Reading and saving are separate actions. To disconnect this managed pilot, remove the provider secrets and revoke the service account's access in Google Ads. Saved ledger results remain available.

### Release order for the Sources hub

The Sources changes are prepared on a separate review branch. Publish the updated `mm-google-ads` function first, retaining JWT verification, then release the frontend after authorization to deploy. The earlier deployed function has no status action; the new frontend handles that mismatch with an operator-update message. No database migration is required by this change. The Render service tracks `feat/mayhem-managed` and deploys on commits to that branch; a review-branch push alone must not be described as a live release.

## Starting point and hosting decision

The Render site now uses managed email accounts and owner-scoped Supabase Postgres workspaces. The fictional example stays in browser storage. See [Accounts and database](DATABASE.md) for the storage and migration pipeline. The campaign ledger accepts one result per local campaign and reporting date. Dollar amounts use USD, leads and sales are whole counts, and a missing metric stays unknown. Both the dashboard and audit read these records. The existing CSV preview, validation and JSON backup provide the migration and reconciliation paths.

The first private connector runs as a Supabase Edge Function and validates the operator's Supabase session. The existing static Render site calls that function. The account setup flow already offers explicit adoption of an existing local client workspace.

Start on demand to avoid an always-running worker. A free Render web service can sleep and its filesystem is ephemeral. The pilot already uses dedicated Supabase Postgres. Verify backup coverage and restore procedures before depending on it as the only copy. Scheduled jobs and a worker become a separate hosting decision when daily unattended sync is worth paying for. [Render free instance limits](https://render.com/docs/free)

## Target workflow for self-service connections

1. **Sign in and select the workspace.** Use the verified MayhemManaged Supabase identity. Scope every resource query to that operator’s authorized workspace, even in the one-client pilot.
2. **Connect Google Ads.** The server starts OAuth, binds a one-use state value to the session and validates the callback. Use an authorization code flow with PKCE where supported, exact redirect URIs and secure HTTP-only session cookies. Keep provider credentials and refresh tokens encrypted server-side. Limit the adapter to reporting operations. Google’s OAuth scope covers more than reporting, so prefer a read-only Ads account role. Production access depends on the OAuth application's Google Cloud project access level and permitted use. [OAuth security guidance](https://www.rfc-editor.org/rfc/rfc9700.html) · [Google Ads OAuth](https://developers.google.com/google-ads/api/docs/oauth/overview) · [Cloud project access levels](https://developers.google.com/google-ads/api/docs/api-policy/access-levels)
3. **Pick and map.** Show the external account ID, currency and reporting timezone. Let the operator bind each external campaign ID to an existing or new campaign and assign its persona. Present available conversion actions for explicit lead, sale and purchase-value mapping. Keep unmatched campaigns and ambiguous conversions in the preview. Start with USD and retain the native currency for later expansion.
4. **Fetch and preview.** Read campaign-day spend and conversion-action-day metrics separately, then join them at the campaign-day level. Convert cost micros once. This avoids multiplying spend by the number of conversion actions. Preserve attribution settings and distinguish counts from provider-attributed fractional credit. Stage fractional values as attributed conversions pending a schema decision. Rounding them into whole sales would distort the audit. [Google conversion reporting](https://developers.google.com/google-ads/api/docs/conversions/reporting)
5. **Reconcile and apply.** Show new rows, changed metrics, unchanged matches and conflicts with CSV or manual entries. For a conflict, show both sources and let the operator choose per metric. A confirmed batch updates results and provenance together. New evidence enters the persona audit as linked. A human review still requires an evidence note.
6. **Operate and disconnect.** Show account, date range, last successful sync, most recent error and a retry or reconnect action. Revocation stops fetches and deletes stored tokens. Give the operator a separate choice to retain or purge imported evidence and its history.

## Delivery order by source

| Source | First usable operation | Access or fidelity gate |
| --- | --- | --- |
| Google Ads | Fetch spend and mapped conversion actions per campaign per account-local day. | Production access for the Google Cloud project, access to the client’s customer ID and explicit action mapping. The current pilot reads spend only. [Reporting](https://developers.google.com/google-ads/api/docs/conversions/reporting) |
| Meta Ads | Read account Insights at campaign level with daily buckets. Map selected action types and their values to the same preview. | Request ads_read and verify app access for the client’s assets. Record the attribution basis and retain a per-channel label for platform-claimed sales. [Insights](https://developers.facebook.com/docs/graph-api/reference/adaccount/insights/) |
| LinkedIn Ads | Read adAnalytics by campaign and day. Expose supported spend and lead fields. | Advertising API product access, reporting permission r_ads_reporting, authorized ad account and a supported version. Treat an unexplained empty result as unknown until account access is verified. [Reporting](https://learn.microsoft.com/en-us/linkedin/marketing/integrations/ads-reporting/ads-reporting) · [Access tiers](https://learn.microsoft.com/en-us/linkedin/marketing/integrations/marketing-tiers) |
| Built-in campaigns | Keep native entry and CSV for owned channels. Feed them through the same reconciliation rules. | The operator owns the metric definitions. Cross-platform totals represent reported activity. Verified unique orders would require order IDs and a commerce or CRM source. |
| ClickUp | Authorize one workspace and select one list. Page through tasks and map statuses into the Dayboard task model. | Retain workspace and task IDs. Explicitly include or exclude closed tasks, subtasks and tasks in multiple lists; complete every page. Preserve local persona, follow-up and notes when a task changes. Validate a pull before adding webhooks. [OAuth](https://developer.clickup.com/docs/authentication) · [Get Tasks](https://developer.clickup.com/reference/gettasks) |
| Google Calendar and Outlook | Import selected client touchpoints with provider UID, timezone and recurrence-instance identity. Derive the day shown on the current calendar. | Request appropriate read scopes and enforce selected calendars server-side; the provider grant can cover more than that selection. Keep Google sync tokens per calendar and Graph calendar-view delta links per calendar and fixed date range. Rebuild the provider mirror when a cursor expires, preserving local notes and mappings. [Google scopes](https://developers.google.com/workspace/calendar/api/auth) · [Google incremental sync](https://developers.google.com/workspace/calendar/api/guides/sync) · [Outlook change tracking](https://learn.microsoft.com/en-us/graph/delta-query-events) |
| Drive and notes | Let the operator pick a brief, save its file ID, title and link, then attach it to a local note or review. | Use the Picker with per-file drive.file access. That provider permission permits modifying selected files; the first adapter must perform reads only and describe that distinction. Treat a moved, deleted or inaccessible source as a review flag. [Drive scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) |
| Slack and Teams | Capture a selected message as a proposed task, note or reference. Preserve the source permalink and a user-approved excerpt. | Start with a Slack message shortcut. For Teams, retain the paste/link route until tenant consent and permissions for the selected-message workflow are confirmed. [Slack shortcuts](https://docs.slack.dev/interactivity/implementing-shortcuts/) · [Microsoft Graph message access](https://learn.microsoft.com/en-us/graph/api/chatmessage-get) |
| SmartRead | Keep the existing link and CSV workflow. | Confirm the actual vendor URL, product edition, API access and a sample export with the pilot operator before estimating an adapter. |

## Service contract and storage

| Proposed endpoint | Responsibility |
| --- | --- |
| POST /api/connections/:provider/start and GET /api/oauth/:provider/callback | Start and finish authorization. Return available external accounts through the authenticated session. |
| PUT /api/connections/:id/mappings | Save selected source account, campaign bindings, persona and conversion mappings with a revision. |
| POST /api/sync-runs | Accept connection, date range and request ID. Return a run ID. Fetch into staging in resumable, bounded batches. |
| GET /api/sync-runs/:id and POST /api/sync-runs/:id/apply | Return status, proposed values, conflicts and freshness. Apply a reviewed revision atomically and return its change summary. |
| GET /api/workspace and DELETE /api/connections/:id | Return the account projection consumed by existing views, or disconnect a provider with an explicit retention choice. |

Store workspaces and membership, connections and encrypted credentials, external object mappings, sync runs with checkpoints, staged observations, canonical results and per-field provenance. Put a unique constraint on **workspace + provider + external account + external campaign + reporting day + metric + attribution basis** for normalized observations. Keep the current canonical result key of **workspace + local campaign + day**. A reconnect reuses the same external identity. Manual edits keep an override with author, timestamp and source. Apply against the reviewed workspace and mapping revisions so stale previews cannot overwrite newer work.

Use a single active sync per connection, honor retry delays, bound retries, and resume from the last committed page. For late conversions, re-read a configurable recent window and provide a historical backfill. Update source-owned values and flag manual overrides. Keep the last successful snapshot visible during failures. Redact secrets and message contents from logs and exports. Keep the encryption key outside the database. For the pilot, discard temporary raw responses after reconciliation and retain normalized values plus the history needed to explain a correction.

## Release gates

| Milestone | Evidence needed to ship |
| --- | --- |
| 1. Sources visual review without provider accounts | Use the practice workshop to follow source instructions, preview/edit tasks and see their destination. Try GitHub, Slack and Teams samples, then an optional public issue or pasted messages. Verify wrong-link recovery, visible warnings, optional source dates/links and duplicate handling. Confirm no saved client workspace is involved. |
| 2. Local contract and fixtures | Replay a CSV and a provider fixture for the same campaign/day. Identical observations leave totals unchanged. Unknown, zero, fractional attribution and currency mismatch each have a distinct outcome. A v1 backup restores with the same persona links. |
| 3. One Google Ads client | Configure the pilot, import seven completed days, and match spend to the client export within currency rounding. Replay the same days without changing totals. Explain each residual difference before sign-off. Conversion mapping is a later milestone and must separately reconcile lead/sale definitions, timezone and attribution basis. |
| 4. Recovery and privacy | Exercise quota delay, token revocation, interrupted fetch, concurrent apply, stale preview, a late conversion and a second workspace denied access. A retry produces the same result. A disconnected account makes no further requests. |
| 5. Expand breadth | Add the client's next paid channel and one source of project evidence. Run a weekly review and record whether the combined evidence changed a campaign decision or generated a follow-up task. Use that result to prioritize scheduling and further providers. |
