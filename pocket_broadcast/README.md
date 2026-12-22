# DFE Pocket Broadcast

An unofficial 2D Patriots play viewer. The field and unnumbered pixel sprites are adapted from Pocket Gridiron on feat/pocket-gridiron at 422467f. Motion is a reconstruction. Play results, starting spots, timestamps, possession and scores come from ESPN's public NFL summaries when available. Routes, exact catch points, blocking, and player positions are illustrative. Kicks and returns can include several actions in one feed event.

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

