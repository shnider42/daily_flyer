# Infierno Liberado

A public evidence ledger for Hell Let Loose: Vietnam bugs, features, changing functionality and moderated community ideas.

## Privacy policy

`/privacy.html` describes Infierno Liberado's account and community data, public visibility, providers and storage, browser preferences and sessions, retention, and manual privacy requests. It is linked from the shared footer, the community disclosure, and the registration/submission acknowledgments. Form links open in a new tab so reading the policy preserves unsaved input. The policy applies only to Infierno Liberado. Its source and maintenance instructions are in `.github/hllv-privacy/`; publish deliberate changes with `python .github/hllv-privacy/publish.py`. The account/database submission policy identifier remains `community-v1`.

## Features & changes

The `#features` section tracks current behavior separately from a feature's latest
development direction, with individual source dates, history, planned release targets
and related bug records. `#feature/HLLV-F008` is an example of a plan revised after
community feedback. The first feature review covers 14 selected topics from Community
Feedback 6–8 and Patch 1.6, reviewed October 16, 2026.

`data/features.json` is the editable ledger; the live page reads a content-addressed
snapshot. `.github/hllv-features/README.md` documents review and publishing. Automatic
announcement matches flag possible updates for review; they never change status.
Existing Suggestion Box approval and account permissions remain separate. These
feature records are curated through the repository, not a new moderator dashboard.

The December 15, 2026 review covers **160 issue dossiers, 85 content topics, 38 Catch Up briefings and 13 releases**. [Hotfix 2.0.2](https://hellletloose.com/blog/hllv-hotfix-2-0-2) introduced temporary Community Server matching in Quick Deploy, fixed one PS5 audio freeze or crash and missing Hard Capture Points on the six original maps, and adjusted helicopter explosion effects. The website and Steam changelogs have separate content hashes. Both document the same release. The new Last patch option in Catch Up links to the four affected topics at `/#catch-up?since=2026-12-15`.

Twelve public Support replies add context to seven existing dossiers and two new reports. HLLV-159 covers empty server counts and missing favourites. HLLV-160 covers unusually dense white fog, with the game name corrected in a follow-up. HLLV-146 now records active investigation of Windows launch blocks. The reviewed record distinguishes these reports from released fixes. See `reviews/2026-12-15-resource-refresh.json` and the same day's issue, feature and Support reviews for scope, source identities and limitations.

The December 11 snapshot contained 158 issue dossiers, 83 content topics, 36 Catch Up briefings and 12 releases. Hotfix 2.0.1 was the latest all-platform release at that review. The December 10 roadmap and the then-planned 2.0.2 work remain in the historical record.

The December 8 snapshot contained 147 issue dossiers, 76 content topics, 35 Catch Up briefings and 11 release summaries. At that review, Update 2.0, released December 7, was the latest reviewed release. The review refreshes 31 existing dossiers, adds 23 scoped records, advances Khe Sanh/ANZAC and other explicitly released features, and incorporates recent Support follow-ups. Foliage aim assist and Garrison XP have explicit fixes; wider flicker, missing DLSS options, Frame Generation and the EOS search cap remain qualified. Exact provenance, changed records, review locks and remaining coverage limits are recorded in `reviews/2026-12-08-update-2-review.json`.

The November 26 snapshot contained 124 dossiers, 61 content topics, 25 Catch Up briefings and 10 release summaries, through Hotfix 1.7.1. The November 18 snapshot contained 123 dossiers, 56 content topics and 20 briefings. Those reviews and their original release targets remain historical records.

The November 10 snapshot contained 118 issue dossiers, 49 content topics and 20 Catch Up briefings. The November 10 review adds fresh crash observations, a qualified white-flicker workaround report, a separately scoped PS5 graphics report, six previously omitted content topics and a combat-audio briefing. No existing bug status changed and no newer release was established. Review coverage and exclusions are recorded in `reviews/2026-11-10-source-review.json`.

The November 9 snapshot contained 117 issue dossiers, 43 feature topics and 19 Catch Up briefings. The November 9 review incorporates Community Feedback #9 (November 6), seven new qualified reports and recent Support follow-ups. Patch 1.7 (October 21) remains the latest verified release. Certain PS5 crashes now have an official memory explanation; additional memory, replication and NVIDIA settings fixes remain unreleased. New feature targets stay separate from live behavior. Coverage, source checks and exclusions are in `reviews/2026-11-09-source-review.json`.

The October 28 snapshot contained 110 issue dossiers and 33 feature topics. The October 28 source review refreshes six existing dossiers and adds seven separately scoped reports from October 22–27 public replies. Patch 1.7 remains the latest verified release. Support escalation and diagnostic advice do not establish reproduction, root cause or a shipped fix; the single positive voice-volume outcome remains player-reported. Existing statuses, feature baselines and Catch Up gameplay rules are preserved. Coverage and exclusions are in `reviews/2026-10-28-source-review.json`.

The October 21 Patch 1.7 review updates 15 existing dossiers, adds 19 scoped release-documented defects, updates five feature topics and adds 17 functionality/content topics. Voice-volume scaling and manual-exit boat shutdown have release evidence; broader replication, persistence and rendering issues are not automatically closed. Khe Sanh and ANZAC remain future 2.0 content; base-PS5 QSSR has no stated release date. Coverage and limits are in `reviews/2026-10-21-patch-1-7-review.json`.

The October 20 review added a qualified settings-persistence report, two older Support follow-ups, and Clan Tags/rank emblems as tracked requests. Original evidence dates and that review remain in `reviews/2026-10-20-official-response-review.json`.

The October 16 bug review refreshed 14 dossiers and added 8 separately scoped issues. Its historical coverage is retained in `reviews/2026-10-16-bug-evidence-review.json`. The ledger distinguishes support reports, official acknowledgement, reproduction, released changes, post-fix monitoring, and root-cause certainty.

## Review workflow preview

`/review-preview.html` replays six Patch 1.7 examples with before/after comparisons,
source evidence, editable proposals, practice decisions, and retained local history.
It is a browser-local demonstration; approval does not publish or change tracker
records. `.github/hllv-review-preview/README.md` documents its scope and the remaining
requirements for real moderator publication.

## Core rule

**Unknown is a valid result.**

The tracker records what was observed and who made each claim. It does not infer a root cause simply because a plausible explanation exists.

## Record types

- **Issue**: a canonical problem statement.
- **Observation**: one report or measurement tied to an issue.
- **Incident**: an operational event, especially for SoulSniper and other community servers.
- **Evidence**: a source and the exact claim it supports.
- **Hypothesis**: a proposed cause kept separate from a confirmed cause.

An official patch note is strong evidence that a defect class existed and that a change shipped. It does not prove that every historical incident with similar symptoms had that cause.

A Team17 Support reply confirms that Support received, investigated, or escalated a report. It does not automatically mean the development team reproduced the bug.

A SoulSniper outage can establish that the server became unavailable when operator telemetry supports it. It does not by itself distinguish a game-server crash from hosting, networking, backend connectivity, RCON behavior, or an administrative restart.

## Local preview

From the repository root:

```bash
python -m http.server 8000
```

Then open `/hllv_tracker/`.

## Deployment and evidence refresh

The existing Render static site is `hllv-bug-track`, service `srv-dac8c36k1f9s73dfq2cg`, in the approved My Workspace. It auto-deploys `feature/hllv-bug-evidence-tracker` from `hllv_tracker` with no build step. Do not create another service or change sibling Daily Flyer deployments.

The site reads a published immutable snapshot built from the committed `data/issues.json`. The scheduled collector separately checks Steam publisher announcements and the six newest published English Vietnam articles on the official website, and refreshes `official-feed.json` and reply-discovery leads; it never approves bug statuses or rewrites reviewed explanations. A reload or deployment does not perform an editorial review. The October 5 maintenance workflow is a guarded one-time migration, not a schedule or an unattended evidence classifier. Original issue dates, player observations and uncertainty are retained. `generated_at` identifies the snapshot review; `last_updated` identifies the most recent recorded issue evidence.

## Page-wide Last updated

The global header reads the saved UTC `page_updated_at` from `data/issues.json` and displays it in America/New_York time with its timezone. It changes only when the published tracker is deliberately updated, never on a visitor reload. `generated_at` remains the evidence-review date; issue and source dates retain their separate meanings. Missing/invalid timestamps display a date-only fallback or Not available, never the current time. The October 7 refresh is a one-time reviewed update, not a scheduler.

## Consistent static snapshots

The editable source remains `data/issues.json`. Published pages fetch a content-addressed `data/issues.<hash>.json`, and load a content-addressed evidence module. This prevents the new page from accidentally combining with an older cached data file or script. The deployment manifest records the actual application URLs. Tests exercise those exact URLs from the ordinary homepage, without test-only random cache-busting. Run `.github/hllv-evidence/publish_assets.py` after deliberate data or evidence-module changes, and publish the resulting HTML, manifest and immutable files together. The older dated migration workflows are not a general-purpose refresh pipeline; do not assume a data-only commit updates the snapshot referenced by the page. Old immutable snapshots are retained so already-open pages remain functional.

## Suggestion Box pilot

The original Suggestion Box pilot was closed by default and invitation-only. UI assets are content-addressed. Its separate Supabase schema, permissions, tests and activation checklist live in `suggestion_box/`; no private submissions or reviewer correspondence belong in this repository. The original pilot requires the external connection, reviewer authorization and privacy settings before activation. The current community UI is covered by the later community modules and workflows. The existing game evidence is not refreshed by this feature.

## Catch Up gameplay guide

`/#catch-up` is linked from the homepage introduction and the top navigation. It
offers thirty-eight reviewed returning-player briefings with independent date, familiarity
and optional role controls. Three reading levels present factual comparisons,
current rules, official sources and related bug records. Every level preserves
access to all reviewed facts; Catch Up does not provide tactical advice. It covers
selected October 7–December 15, 2026 changes, reviewed December 15; it is not a complete
tutorial. Filtered briefings and expanded topics are shareable through the URL.

Source, review locks and maintenance instructions are in `.github/hllv-catch-up/`.
Run `.github/hllv-homepage/publish.py` to publish the guide and shared assets
together. Changes to a linked live rule or cited source require another factual
review. Automatic announcement collection can flag review needs but cannot publish
new explanations. The guide has no account or database writes.

## Refreshing the complete public view

1. Review new primary-source claims and recent qualified Support replies. Update the editable issue/feature ledgers and the affected Catch Up summaries and locks. Keep publication, evidence, review and accessibility dates separate.
2. Run the nightly source collector after the reviewed ledgers are stable. It checks citations across issues, features, patch notes and developer updates; redirects away from a cited Steam thread remain unavailable even when the destination returns HTTP 200.
3. Run `python -B .github/hllv-homepage/publish.py`. The reusable archive renderer, reviewed resource table, current collection script and immutable snapshots are published together. The archive uses the ledger's actual count and dates; it no longer reruns a dated migration.
4. Validate referenced bytes and the visible desktop/mobile routes before pushing the existing deployment branch. Update the DFE directory entry to the resulting tracker commit.

The Sources & tracker coverage table shows separate dates and scope for editorial reviews, announcements, link checks, monitored discussions, bounded discovery and affiliate coverage. Collection retains previous good data on failure. An unavailable source, unconnected video channel or partially scanned forum stays explicitly limited rather than receiving an all-current label.

## Publisher website timing

Official articles can appear before their Steam copies. `.github/hllv-ux-20261012/official_website.py` reads the publisher’s structured article text, validates article identity and publication dates, and retains separate per-source check results. It does not treat an article title or a reachable link as proof that the full text was reviewed. Collection preserves previous good records on failure; reviewed bug/feature states still require a deliberate evidence update. The existing nightly schedule is unchanged. Each release now has a shareable `#hotfix-2-0-2`-style URL that opens its summary directly.
