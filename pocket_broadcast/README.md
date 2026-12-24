# DFE Pocket Broadcast

An unofficial 2D Patriots play viewer. The field and unnumbered pixel sprites are adapted from Pocket Gridiron on feat/pocket-gridiron at 422467f. Motion is a reconstruction. For the current broadcast, play results, starting spots, timestamps, possession and scores come from ESPN's public NFL summaries when available. Routes, exact catch points, blocking, and player positions are illustrative. Kicks and returns can include several actions in one feed event.

## Run

Use Node 22+ for `node --test *.test.mjs` and serve the public directory over HTTP, for example with `python3 -m http.server 8065 --directory public`. Render serves that directory as a static site. No server, key, or data subscription is required. The undocumented feed can change or lag, and public access does not establish a redistribution license.

## Game selection

The initial broadcast is New England at Kansas City on Dec 21, 2026 (event 401873139). After that window the viewer checks the weekly scoreboard for an in-progress Patriots game first and a completed one second, retaining the last available event between games. During a live game each visible browser checks the summary roughly every 15 seconds. Replaying a completed game uses a single snapshot. If the first request fails, the viewer can use its last saved game.

## Following and replaying

The green Live bar follows the newest reported snap. The score and clock are the latest values from the feed. The snap time appears beside the play description. A failed request marks the display as saved until contact is restored.

Replay, either arrow, or selecting any list entry switches to an amber Replay bar, even for the newest snap. The scoreboard shows the selected snap's result and its starting clock. Incoming plays update the count behind without changing the selection. Go live jumps to the newest play. Catch up runs through the remaining plays and resumes following. Last 6 plays starts a short recap, and Stop holds the selected play.

## Full-game playback

Completed games open at the first snap with the final score hidden. Choose **Watch from kickoff**, select a drive, or use the timeline to move between plays. Playback runs through every reported snap, kick and penalty in order. Each event occupies 7.5 seconds at normal speed, including time for the result. Timeouts, clock markers and commercial breaks are omitted. Scores and play descriptions are revealed near the end of each animation.

The speed selector offers 0.5×, 1×, 1.5×, 2×, 4× and 8×. Pause holds the current frame, including when the tab is hidden. The arrows move a play at a time. Drive buttons begin playback at the first event of that possession, including a kickoff where applicable. Drive labels refer to the receiving team on kickoffs. A per-game resume point and preferred speed are stored in this browser when possible.

**Show final** opens the original final score and full play log. **Watch from kickoff** returns to the replay. ESPN may correct previously reported plays.

To open the Patriots at Chiefs replay directly, use `?game=401873139`. Append `&drive=20` to cue the twentieth drive or `&watch=1` to play automatically. The optional `&view=final` opens the final result and play log instead.


## Patriots Classics

Open [Classics](./public/classics.html) from the broadcast header. The archive offers seven complete game sequences with 176 drive chapters and 34 shortcuts. It uses the same transport, local speed setting and per-game resume controls as completed modern games. Each selection loads a single local JSON file. It never polls ESPN or overwrites the saved feed. The menu and initial replay hide scores.

| Game | Direct link | Plays and penalties | Drives |
| --- | --- | ---: | ---: |
| Super Bowl XXXVI · St. Louis | `?game=sb36` | 161 | 23 |
| Tuck Rule Game · Oakland | `?game=tuck` | 182 | 28 |
| Super Bowl XXXVIII · Carolina | `?game=sb38` | 186 | 27 |
| Super Bowl XXXIX · Philadelphia | `?game=sb39` | 167 | 26 |
| Super Bowl XLIX · Seattle | `?game=sb49` | 158 | 23 |
| Super Bowl LI · Atlanta | `?game=sb51` | 179 | 24 |
| Super Bowl LIII · Los Angeles | `?game=sb53` | 164 | 25 |

Select **Key plays** to jump to a moment. Deep links can include a source play ID. Use `?game=sb36&play=3727` for the snap at 1:21, `?game=sb36&drive=23` for the preceding kickoff or `?game=sb36&play=3902&watch=1` for the last kick. A valid play ID takes precedence over a drive number. Play IDs distinguish snaps with the same game clock. `&view=final` reveals the result and entire play log.

### Rebuilding historical replays

With Python 3.10+ run `python3 import_classics.py /tmp/pb-seasons` from this directory, then `node --test *.test.mjs`. The importer caches six compressed season CSVs outside the site and regenerates the catalog and game files. For a new game, add the game ID, venue, shortcuts and historical team colors to the importer, a matching kit to `public/field.js`, and verified scoring and drive totals to the tests.

Play data adapted from [nflverse play-by-play releases](https://github.com/nflverse/nflverse-data/releases/tag/pbp), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Each export records its source game ID. The importer uses corrected drives and scores, resolves historic franchise abbreviations, separates kicks and conversions, and produces concise original play calls. It retains snaps with charged challenge timeouts. Clock-only entries and standalone timeouts are omitted. The time is the recorded snap clock, which may be repeated or rounded in older records. The kit colors, field art, weather and movements are illustrative.
