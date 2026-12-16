# Catch Up: returning-player guide

Public route: `/#catch-up`. The homepage introduction and top navigation link here.
Thirty-eight curated topics describe released mechanics from the content ledger. The guide
is partial coverage of October 7–December 15, 2026, reviewed December 15. It is not a complete
tutorial, tactical ranking, or independent gameplay test.

The December 15 review covers Hotfix 2.0.2. Quick Deploy temporarily includes
Community Servers, which can still enforce their own entry requirements. The
PS5 fix covers audio breaking up before the game freezes or closes. Other
memory-related crashes remain separate. Two new briefings cover Hard Capture
Points on the original six maps and the timing of helicopter explosion effects.
The latter also records the December 7 visibility fix. The publisher article and
Steam post have distinct hashes and support one release comparison per topic.

The December 11 review incorporated Hotfix 2.0.1 into eight existing briefings
and added a rendering/collision briefing. At that point the roadmap and Hotfix
2.0.2 were still plans. The publisher website source uses its own article ID
and full-text hash.

The December 8 review advances the released baseline to Update 2.0. It follows the
November 27 content preview and December 3 date announcement through to the actual
December 7 full changelog. The previews remain checked announcements rather than
release comparisons. New topics cover Khe Sanh and its weather, cross-Unit Party
Chat, moving treatment, Tunnel upgrades, Commander Orders, early-leaving XP,
cosmetics and achievements, PC shader compilation, Aim Assist and cooldown rules.
Existing topics now include ANZAC and the seven new weapons, the new Bunker,
Favourites capacity and Quick Deploy, two Specialist slots, gamepad map controls,
audio, Mortar credit, Series S graphics modes and Huey aiming stability.

Only four pre-existing live-baseline locks change in this review: F002 (role
slots), F049 (combat/spawn audio), F058 (Mortar Unit credit), and F059 (memory and
vegetation). New released baselines receive individual reviewed locks. Other
existing baseline locks and all earlier source hashes are preserved. In particular,
the old EOS-search mitigation remains the last confirmed baseline; the 2.0 notes
do not explicitly establish delivery of the promised search-limit workaround.
Radio/Equipment swap, the separately named paid cosmetic packs and Xbox FSR 4.1
are likewise not promoted to released. The known Series S regression remains
distinct from new graphics modes and general optimisation. Update 3.0 targets
early 2027 and Twitch drops remain planned for that update.

The November 26 review advanced the released baseline to Hotfix 1.7.1. It added base
PS5 QSSR, the temporary Community Server visibility measure, Unit-name corrections,
and five topics covering marker controls, Mortar Aimer credit, console/vegetation
refinements, spawn/voice reliability and mounted aiming. The Xbox Series S regression
is linked as an open known issue: the November 19 follow-up target does not establish
a released fix. At that review, Update 2.0 remained an early-December target and
3.0 an early-2027 target.
The two changed existing baselines (server allocation and Unit-name display) were
re-reviewed before their locks changed. QSSR and five new baselines receive new locks;
all other existing baseline and source locks are preserved. The immutable review
record lists these exact changes in `reviews/2026-11-26-hotfix-1-7-1-review.json`.

The November 18 review checks the November 12 release-schedule notice and November 13
Khe Sanh preview. Update 2.0 now targets early December and Update 3.0 early 2027;
neither announcement establishes a new release. Both announcements are pinned as
reviewed sources, while the twenty released-change topics, live baseline hashes and
October 21 coverage boundary remained intact at that review. Rebuilding also imports the latest
reviewed summaries from the linked bug records.

The November 10 review rechecks the existing official sources and adds the previously
omitted Patch 1.6 combat-audio and spawn-sound changes. The released comparison window
remained October 7–21 at that review; no newer patch was then established. Existing baseline locks and source
hashes are preserved; only the newly reviewed audio baseline gains a lock.

The November 9 review adds graphics/display options, server-browser persistence,
Vote Kick, the Official Server inactivity timer, menus/tutorial labels, Unit naming,
vehicle impacts, Commander indicators and Tunnel-collapse timing. The latter two
retain the earlier Patch 1.6 documentation where Patch 1.7 repeats a rule. Existing
live baseline hashes remain unchanged; newly included baselines were checked
against the released notes before adding their locks.

The **Last patch** filter shows every topic with a change on the latest
reviewed release date. Sharing it saves that date in the link, so an older link
continues to cover the selected release when a later update arrives.

An optional `since=YYYY-MM-DD` includes release events on that calendar date and
later. Role filtering includes shared topics. Current rules always describe the
latest reviewed baseline, even when earlier changes are filtered out. Dates before
coverage and dates after the latest reviewed release have explicit limitations.
No matching records is never presented as proof that the game has not changed.

Familiarity is self-selected, independent of time away and optional role filtering:

- `depth=overview` / **A little**: short, plain-language summaries, additions first.
- `depth=refresher` / **The basics**: before-and-after release comparisons (default).
- `depth=detailed` / **Very well**: all topics listed, current rules and related fixes
  expanded inside each opened topic.

All tiers contain the same reviewed topics, comparisons and sources. Overview and
refresher disclose additional detail on demand. Hours played are not inferred or
collected. Switching familiarity preserves date, role and the open topic. Comparisons
describe a single release; the separately labelled current rules describe the latest
reviewed version. Earlier patch history still needs backfilling.

The URL preserves date, role, familiarity and an expanded topic. Copy-link has a selectable-text
fallback when clipboard permission is unavailable. There is no account storage,
publication action, gameplay tracking or network write.

Edit `topics.json` for factual summaries, context and sourced before/after descriptions.
Never infer an unrecorded earlier numeric value. The former tactical `guidance` field
is rejected by the build. `build.py` imports the current live baseline,
official sources and related bug summaries. `review-lock.json` pins the reviewed
feature `current` objects and source text hashes. A changed baseline or cited
source stops publication until the facts are re-reviewed and the lock deliberately
updated. Do not regenerate locks blindly. The SHA-256 feature hash is canonical
JSON with sorted keys, UTF-8, ensure_ascii=False and separators=(',', ':').

`reviewed_source_ids` records newer official announcements that were checked but
did not release new gameplay rules. Community Feedback #9, the November 12 schedule
notice, November 13 Khe Sanh preview, November 27 overview and December 3 release-date
announcement are pinned by source identity and content
hash for that purpose. They are included in the built source list so the browser
does not flag an already-reviewed announcement again;
it does not extend `coverage_through`, add a release comparison or promote a future
feature into a live baseline. Edited known sources and newer announcements still
require review. Source publication/review dates and the review lock are validated.

The existing announcement collector supplies review flags only. New posts and
changed cited source text display a notice; candidate feature matches can flag a
specific topic. No collected text is published as a factual revision automatically. New guide
topics and revisions use the existing repository editorial process; the separate
moderation practice preview is not a real publishing backend.

Publish through `.github/hllv-homepage/publish.py`. It emits immutable CSS, JS and
data files and includes them in `deployment-manifest.json`. Run `test_data.py` for
review-boundary checks and `test_browser.cjs` in the existing browser QA workflow.
