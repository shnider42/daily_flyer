# DFE Pocket Broadcast

An unofficial 2D Patriots play viewer. The field and unnumbered pixel sprites are adapted from Pocket Gridiron on feat/pocket-gridiron at 422467f. Motion is a reconstruction. Play results, starting spots, timestamps, possession and scores come from ESPN's public NFL summaries when available. Routes, exact catch points, blocking, and player positions are illustrative. Kicks and returns can include several actions in one feed event.

## Run

Use Node 22+ for `node --test feed.test.mjs` and serve the public directory over HTTP, for example with `python3 -m http.server 8065 --directory public`. Render serves that directory as a static site. No server, key, or data subscription is required. The undocumented feed can change or lag, and public access does not establish a redistribution license.

## Game selection

The initial broadcast is New England at Kansas City on Dec 21, 2026 (event 401873139). After that window the viewer checks the weekly scoreboard for an in-progress Patriots game first and a completed one second, retaining the last available event between games. While visible, each browser checks the live summary roughly every 15 seconds, slowing after the final whistle. A saved local copy is marked as a replay until a request succeeds.

Replay repeats the selected snap. Select a play to stay in the archive. Catch up accelerates the remaining plays, or the most recent six if already current. Go live returns immediately. ESPN may correct plays after they appear. Scores shown on archive plays reflect the recorded outcome of that play.
