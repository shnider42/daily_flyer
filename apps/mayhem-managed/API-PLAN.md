# MayhemManaged API implementation plan

**First release target.** One operator can connect one Google Ads account, preview seven days of campaign results, reconcile them against an export, and use the accepted results in a persona review. Start with on-demand reads. Add the second provider after this whole workflow works for a real client.

## Starting point and hosting decision

The Render static site currently owns no credentials. Client records live in browser storage. The campaign ledger accepts one result per local campaign and reporting date. Dollar amounts use USD, leads and sales are whole counts, and a missing metric stays unknown. Both the dashboard and audit read these records. The existing CSV preview, validation and JSON backup provide the migration and reconciliation paths.

Keep the local edition available. For the connected pilot, deploy a small Node web service on Render that serves the same frontend and a same-origin API, plus durable PostgreSQL for the authorized workspace. Let the operator import a v1 JSON backup, preview the client and counts, and explicitly adopt that copy. Browser storage belongs to its origin, so a separate pilot URL needs that transfer. Subsequent edits in the connected workspace use the server as the authority. Keep the fictional account local.

Start on demand to avoid an always-running worker. A free Render web service can sleep and its filesystem is ephemeral. Free Render Postgres expires, so agree on a durable database and its cost before moving a real client. Scheduled jobs and a worker become a separate hosting decision when daily unattended sync is worth paying for. [Render free instance limits](https://render.com/docs/free)

## The first connection, end to end

1. **Sign in and select the workspace.** Use an existing verified DFE identity if it can issue a session for this service. Otherwise use a single invited operator with a managed identity provider. Scope every resource query to that operator’s authorized workspace, even in the one-client pilot.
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
