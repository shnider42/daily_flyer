# MayhemManaged API implementation plan

**First release target.** One operator can connect one Google Ads account, preview seven days of campaign results, reconcile them against an export, and use the accepted results in a persona review. Start with on-demand reads. Add the second provider after this whole workflow works for a real client.

## Available in the pilot

**Calendar → Find holidays** reads public holidays for the selected market and year from Nager Holidays. Select dates to create calendar events. Regional entries show their subdivision codes. Existing imports keep their identity after edits and backup/restore.

**Project board → From GitHub** reads one public issue by URL. Preview its title, notes, source and status before adding a task. Repeat imports offer to open the existing task. Both public lookups work in the example or private workspace and send only the market/year or public issue coordinates.

**Campaigns → Read Google Ads** is a single-operator, on-demand spend connector. It uses the dedicated project's Supabase Edge Function and a service account granted read-only access in Google Ads. The signed-in operator selects a local Google Ads campaign and enters the Google Ads campaign ID. The account-local, seven-completed-day preview shows amounts in USD, skips unchanged entries and requires explicit selection of changed amounts. Saving preserves the other metrics and notes. Conversion mapping and multi-client self-service OAuth are later milestones.

### Activate the Google Ads pilot

1. Enable the Google Ads API in the service account’s Google Cloud project. In the chosen Ads customer, open **Admin → Access and security** and grant the service account email **Read-only** access. Obtain a developer token with access to the intended customer (test or production). [Google service accounts](https://developers.google.com/google-ads/api/docs/oauth/service-accounts) · [Developer tokens](https://developers.google.com/google-ads/api/docs/api-policy/access-levels)
2. In the dedicated MayhemManaged Supabase project's **Edge Functions → Secrets**, configure the following values. Use the verified operator's UUID from **Authentication → Users**. Keep credential values in the secret store. The frontend takes no provider secrets.

| Secret | Value |
| --- | --- |
| `MM_ADS_OWNER_ID` | UUID of the single authorized workspace owner |
| `MM_ADS_CUSTOMER_ID` | Target Ads customer ID, 10 digits without hyphens |
| `MM_ADS_DEVELOPER_TOKEN` | Google Ads developer token |
| `MM_ADS_SERVICE_ACCOUNT` | Service account credential JSON containing `client_email` and `private_key` |
| `MM_ADS_LOGIN_CUSTOMER_ID` | Optional manager ID, only for access through a manager |

3. The deployed function is `mm-google-ads` with JWT verification enabled. Its source is under `supabase/functions/mm-google-ads`. It validates the user with Supabase Auth, checks the configured owner, and restricts its Google requests to the configured customer and two fixed reporting queries.
4. In the signed-in campaign ledger, preview one campaign and compare its seven completed days against a Google Ads export with the same reporting timezone. Reopen the preview after saving to check that identical rows are already recorded. Reading and saving are separate actions. To disconnect, remove the provider secrets and revoke the service account's access in Google Ads. Saved ledger results remain available.

## Starting point and hosting decision

The Render site now uses managed email accounts and owner-scoped Supabase Postgres workspaces. The fictional example stays in browser storage. See [Accounts and database](DATABASE.md) for the storage and migration pipeline. The campaign ledger accepts one result per local campaign and reporting date. Dollar amounts use USD, leads and sales are whole counts, and a missing metric stays unknown. Both the dashboard and audit read these records. The existing CSV preview, validation and JSON backup provide the migration and reconciliation paths.

The first private connector runs as a Supabase Edge Function and validates the operator's Supabase session. The existing static Render site calls that function. The account setup flow already offers explicit adoption of an existing local client workspace.

Start on demand to avoid an always-running worker. A free Render web service can sleep and its filesystem is ephemeral. The pilot already uses dedicated Supabase Postgres. Verify backup coverage and restore procedures before depending on it as the only copy. Scheduled jobs and a worker become a separate hosting decision when daily unattended sync is worth paying for. [Render free instance limits](https://render.com/docs/free)

## Target workflow for self-service connections

1. **Sign in and select the workspace.** Use the verified MayhemManaged Supabase identity. Scope every resource query to that operator’s authorized workspace, even in the one-client pilot.
2. **Connect Google Ads.** The server starts OAuth, binds a one-use state value to the session and validates the callback. Use an authorization code flow with PKCE where supported, exact redirect URIs and secure HTTP-only session cookies. Keep provider credentials and refresh tokens encrypted server-side. Limit the adapter to reporting operations. Google’s OAuth scope covers more than reporting, so prefer a read-only Ads account role. Production access also depends on the developer token and its permitted use. [OAuth security guidance](https://www.rfc-editor.org/rfc/rfc9700.html) · [Google Ads OAuth](https://developers.google.com/google-ads/api/docs/oauth/overview) · [Developer token access levels](https://developers.google.com/google-ads/api/docs/api-policy/access-levels)
3. **Pick and map.** Show the external account ID, currency and reporting timezone. Let the operator bind each external campaign ID to an existing or new campaign and assign its persona. Present available conversion actions for explicit lead, sale and purchase-value mapping. Keep unmatched campaigns and ambiguous conversions in the preview. Start with USD and retain the native currency for later expansion.
4. **Fetch and preview.** Read campaign-day spend and conversion-action-day metrics separately, then join them at the campaign-day level. Convert cost micros once. This avoids multiplying spend by the number of conversion actions. Preserve attribution settings and distinguish counts from provider-attributed fractional credit. Stage fractional values as attributed conversions pending a schema decision. Rounding them into whole sales would distort the audit. [Google conversion reporting](https://developers.google.com/google-ads/api/docs/conversions/reporting)
5. **Reconcile and apply.** Show new rows, changed metrics, unchanged matches and conflicts with CSV or manual entries. For a conflict, show both sources and let the operator choose per metric. A confirmed batch updates results and provenance together. New evidence enters the persona audit as linked. A human review still requires an evidence note.
6. **Operate and disconnect.** Show account, date range, last successful sync, most recent error and a retry or reconnect action. Revocation stops fetches and deletes stored tokens. Give the operator a separate choice to retain or purge imported evidence and its history.

## Delivery order by source

| Source | First usable operation | Access or fidelity gate |
| --- | --- | --- |
| Google Ads | Fetch spend and mapped conversion actions per campaign per account-local day. | Production-capable developer token, access to the client’s customer ID and explicit action mapping. [Reporting](https://developers.google.com/google-ads/api/docs/conversions/reporting) |
| Meta Ads | Read account Insights at campaign level with daily buckets. Map selected action types and their values to the same preview. | Request ads_read and verify app access for the client’s assets. Record the attribution basis and retain a per-channel label for platform-claimed sales. [Insights](https://developers.facebook.com/docs/graph-api/reference/adaccount/insights/) |
| LinkedIn Ads | Read adAnalytics by campaign and day. Expose supported spend and lead fields. | Advertising API product access, reporting permission r_ads_reporting, authorized ad account and a supported version. Treat an unexplained empty result as unknown until account access is verified. [Reporting](https://learn.microsoft.com/en-us/linkedin/marketing/integrations/ads-reporting/ads-reporting) · [Access tiers](https://learn.microsoft.com/en-us/linkedin/marketing/integrations/marketing-tiers) |
| Built-in campaigns | Keep native entry and CSV for owned channels. Feed them through the same reconciliation rules. | The operator owns the metric definitions. Cross-platform totals represent reported activity. Verified unique orders would require order IDs and a commerce or CRM source. |
| ClickUp | Authorize one workspace and select one list. Page through tasks and map statuses into the Dayboard task model. | Retain workspace and task IDs. Preserve local persona, follow-up and notes when a task changes. Validate a pull before adding webhooks. [OAuth](https://developer.clickup.com/docs/authentication) · [Get Tasks](https://developer.clickup.com/reference/gettasks) |
| Google Calendar and Outlook | Import selected client touchpoints with provider UID, timezone and recurrence-instance identity. Derive the day shown on the current calendar. | Start with read access to the chosen calendar. Use Google sync tokens or Microsoft Graph calendar-view delta links. Rebuild the affected range if a cursor expires. [Google incremental sync](https://developers.google.com/workspace/calendar/api/guides/sync) · [Outlook change tracking](https://learn.microsoft.com/en-us/graph/delta-query-events) |
| Drive and notes | Let the operator pick a brief, save its file ID, title and link, then attach it to a local note or review. | Use the Picker with per-file drive.file access. Treat a moved, deleted or inaccessible source as a review flag. [Drive scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) |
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
| 1. Local contract and fixtures | Replay a CSV and a provider fixture for the same campaign/day. Identical observations leave totals unchanged. Unknown, zero, fractional attribution and currency mismatch each have a distinct outcome. A v1 backup restores with the same persona links. |
| 2. One Google Ads client | Connect, import seven completed days, and match spend to the client export within currency rounding. Reconcile the selected lead and sale definitions on the same timezone and attribution basis. Explain each residual difference before sign-off. |
| 3. Recovery and privacy | Exercise quota delay, token revocation, interrupted fetch, concurrent apply, stale preview, a late conversion and a second workspace denied access. A retry produces the same result. A disconnected account makes no further requests. |
| 4. Expand breadth | Add the client's next paid channel and one source of project evidence. Run a weekly review and record whether the combined evidence changed a campaign decision or generated a follow-up task. Use that result to prioritize scheduling and further providers. |
