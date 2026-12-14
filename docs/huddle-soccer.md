# Huddle soccer: December 14, 2026 refresh

Huddle's soccer editions share one reviewed 2026/27 snapshot. English and Polish
open with Arsenal; Brazilian Portuguese opens with Manchester City. A deliberate
club selection survives a language change. The existing NFL product is separate.

## Coverage

- All 15 completed Premier League matches for Arsenal and Manchester City are
  included and reconciled to each club's official league-table row.
- Both clubs' six completed Champions League league-phase matches are covered,
  alongside selected domestic cup matches and confirmed upcoming fixtures.
- The Premier League table covers all 20 clubs. Match records for clubs other than
  Arsenal and City remain partial; an absent match does not mean it was not played.
- New catch-up stories have English, Polish and Brazilian Portuguese copy, source
  links, event/publication dates, club tags and spoiler flags. Older Portuguese
  stories remain dated historical coverage and are not silently translated.
- This is a reviewed edition, not a live score feed. Fixtures can change. The UI
  distinguishes a future fixture from an elapsed fixture whose result has not
  been verified and warns when the edition ages.

The principal sources are [Manchester City results](https://www.mancity.com/results),
[Manchester City fixtures](https://www.mancity.com/fixtures/mens),
[the official club-hosted league table](https://www.mancity.com/tables/mens),
Premier League club pages and match reports, UEFA competition results and reports,
and Arsenal's official fixture information. Individual records retain the specific
source URLs used to verify them.

## Update and build

Edit `daily_flyer_v2/data/huddle_soccer.json`. Keep `as_of`, `standings_as_of`,
coverage notes and each source's review date truthful. Preserve fixture identities
when changing a scheduled match into a result. Add missing opponents to `teams`
and leave unverified scores empty. Only add a club to `complete_results_teams`
when its full league record reconciles with the published standings.

Current stories use Portuguese at the top level and localized content under
`translations.en-US` and `translations.pl-PL`. Each localized story contains
`title`, `safe_title`, `summary`, `context` and `detail`. The protected title must
not reveal a result, ranking, streak or other outcome. Shared links enable spoiler
protection; revealing one story does not reveal every result.

Run the soccer-only build:

```sh
python3 scripts/build_huddle_soccer.py
node --test tests/nfl_catch_up.test.cjs
python3 -m unittest tests.test_huddle_soccer -q
```

The build emits `nfl_catchup/soccer/index.html` with its embedded snapshot and
`nfl_catchup/soccer/data.json` with the same data for the English/Polish page.
The published Portuguese shell and language routing are now represented in the
renderer and `static/huddle_soccer/` sources, so regeneration preserves them.
The English/Polish page is authored in `nfl_catchup/soccer/edition.html`.

Check date/club filtering, knowledge levels, spoiler protection, language changes,
match status and the source panel in the browser. The existing Render build runs
the Node suite, which also checks that both published snapshots match the source.

## Deployment

The existing staging branch is `feat/huddle-soccer-i18n`; production is
`feat/nfl-catch-up`. Both deploy automatically on Render. Check the current branch
heads before publishing, deploy staging first and verify it, then advance the
production branch without overwriting concurrent work. No new service or paid
plan is required for this refresh.

- Staging: <https://dfe-huddle-soccer-staging.onrender.com/soccer/edition.html?lang=en-US>
- Production: <https://dfe-nfl-catch-up.onrender.com/soccer/edition.html?lang=en-US>
- Portuguese: <https://dfe-nfl-catch-up.onrender.com/soccer/?lang=pt-BR>
