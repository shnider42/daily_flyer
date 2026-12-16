# Reviewed release archive

The Overview uses native HTML disclosures for each reviewed release, newest first. Official links and summaries remain readable without JavaScript. Related-issue links retain each dossier's own status.

## Current coverage

Thirteen releases from August 21 through December 15, 2026, reviewed December 15. Hotfix 2.0.2 is the latest reviewed release. Its PS5 fix covers an audio fault that preceded a freeze or crash. Wider memory issues remain unverified. Update 3.0 remains a development target. This is selected coverage; each entry links the complete publisher changelog and retains its original release date, summary review date and uncertainty. Nine dated developer updates/previews are displayed separately as historical announcements, not counted as releases.

## Publication

Edit `patch_notes` and `developer_updates` in `data/issues.json`. Set `patch_notes_reviewed_at` after a factual review and `page_updated_at` on deliberate publication. Preserve earlier assessments when later evidence changes a caveat.

`.github/hllv-patches/build.py` is now a reusable renderer of the current ledger. `--dry-run` validates without writing; its normal command replaces only the archive HTML. The old `notes.json` and dated review reports remain historical inputs and are not the current source of truth.

Use `python -B .github/hllv-homepage/publish.py` for the complete publication. It refreshes the archive and resource table and publishes matching issue, feature and Catch Up snapshots with the HTML and deployment manifest. Old immutable assets remain available for already-open pages.

Validate with `python -B .github/hllv-patches/test_archive.py --unit --check-published`. The archive workflow now has read-only permissions: it validates the committed ledger, rendered archive and published snapshots, with optional browser checks. It never reruns the October migration or pushes generated changes.

The daily source collector refreshes announcements, source accessibility and bounded discussion monitoring. It does not approve bug statuses or promote planned features into released gameplay.

Each release has a direct shareable URL, such as `/#hotfix-2-0-2`, which opens that release summary. The official publisher website is now checked alongside Steam announcements, with source identities and text hashes kept separate when their wording differs.
