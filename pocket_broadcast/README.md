# DFE Pocket Broadcast

An unofficial 2D Patriots play viewer. The field and unnumbered pixel sprites are adapted from Pocket Gridiron on feat/pocket-gridiron at 422467f. Motion is a reconstruction. Play results, starting spots, timestamps, possession and scores come from ESPN's public NFL summaries when available. Routes, exact catch points, blocking, and player positions are illustrative. Kicks and returns can include several actions in one feed event.

## Run

Use Node 22+ for `node --test *.test.mjs` and serve the public directory over HTTP, for example with `python3 -m http.server 8065 --directory public`. Render serves that directory as a static site. No server, key, or data subscription is required. The undocumented feed can change or lag, and public access does not establish a redistribution license.

## Game selection

The initial broadcast is New England at Kansas City on Dec 21, 2026 (event 401873139). After that window the viewer checks the weekly scoreboard for an in-progress Patriots game first and a completed one second, retaining the last available event between games. While visible, each browser checks the live summary roughly every 15 seconds, slowing after the final whistle. A saved local copy is marked as a replay until a request succeeds.

## Following and replaying

The green Live bar follows the newest reported snap. The score and clock are the latest values from the feed. The snap time appears beside the play description. A failed request marks the display as saved until contact is restored.

Replay, either arrow, or selecting any list entry switches to an amber Replay bar, even for the newest snap. The scoreboard shows the selected snap's result and its starting clock. Incoming plays update the count behind without changing the selection. Go live jumps to the newest play. Catch up runs through the remaining plays and resumes following. Last 6 plays starts a short recap, and Stop holds the selected play.

After the game the bar says Final. Back to final restores the final score from any replay. ESPN may correct previously reported plays.
