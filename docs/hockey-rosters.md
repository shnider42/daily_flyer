# Pocket Hockey roster snapshot

The December 23, 2026 build covers 797 distinct NHL roster members across all 32 clubs. The regular season sample spans 34–40 games per club. These are bundled files. Launching a game or joining a room does not call the NHL.

Each club dresses 20 players. The remaining roster records include scratches, injured players and call-ups. The game does not simulate daily availability. NHL.com [game previews](https://www.nhl.com/news/topic/game-previews/) published December 19–22 informed the opening units and benches. Each club's `sourceUrls` in the catalogue links its actual roster, season statistics and projection.

- `data/teams-hockey.json` preserves the six-starter API and the existing club IDs, order and colors. The action ratings match the simulation's five skaters and goalie.
- `data/clubs.js` exports `HockeyClubs` keyed by each catalogue team's `short` abbreviation. The first 12 entries are four center, left wing and right wing trios. The next six form three defense pairs. Slots 18 and 19 are the starting and backup goalies. The remaining records are reserves. `pos` stores the NHL designation, which can differ from the slot played.
- `scripts/hockey_lines.json` stores NHL player IDs in that same order and the publication date of each linked projection. Dallas and Philadelphia projected 11 forwards and seven defensemen. The game adds a twelfth forward from each roster and leaves the seventh defenseman in reserve. Tampa Bay uses rostered forwards to cover an unavailable player and a defenseman projected to play wing. Edmonton uses Tristan Jarry as backup because projected backup Matt Tomkins was absent from the December 23 roster. These adjustments can put a scratched or injured player in the game.

## Numbers and estimates

| Data | Source and method |
| --- | --- |
| Player identity, number, position, shooting or catching hand, weight in pounds | [NHL roster feed](https://api-web.nhle.com/v1/roster/BOS/20262027), by club and season |
| Games, goals, assists, shots, ice time and goalie results | [Regular season club statistics](https://api-web.nhle.com/v1/club-stats/BOS/20262027/2), summed by NHL player ID across all clubs to account for trades |
| Hits, blocked shots and takeaways | [NHL real-time skater report](https://www.nhl.com/stats/skaters?report=realtime) |
| Peak skating and shot speeds in mph, skating bursts and percentiles | [NHL EDGE skater data](https://api-web.nhle.com/v1/edge/skater-detail/8477956/20262027/2) |

`toi` is average seconds on ice per game, weighted by games played. `sv` divides saves by shots faced across all stints. `gaa` uses goals allowed per 60 minutes. Missing save percentages remain null. Players with no appearances keep zero games, goals and assists. Tracking is only requested for skaters with games played.

Pocket Hockey estimates ratings on a 50–99 scale. Skating blends peak speed and the frequency of bursts above 20 mph. Shooting combines goals and shots per game with shot power. Passing uses assists and ice time. Defense uses position, minutes, blocked shots and takeaways. Physical play uses hits and weight. The overall formula weights those attributes by role. Goalie ratings use save percentage and workload. The formulas shrink small samples toward neutral values. The NHL supplies the statistics. All rating formulas are specific to this game.

## Refresh

Run from the repository root with Python 3 and curl. The optional scratch cache is scoped to the UTC day and season. It allows interrupted downloads to resume. Use a new cache after a schedule change or if a game finishes during the refresh.

```sh
python3 scripts/refresh_hockey_rosters.py --season 20262027 --cache /tmp/pocket-hockey
node --test tests/pocket-sports/accuracy.test.mjs tests/pocket-sports/engine.test.mjs
```

Use `--output` to preview files in a separate directory. Update the source URL, date and list of player IDs on a club's line card when adopting a new projection. A null ID allows the generator to select a player by position, rating and games played. Missing players get the same fallback. Projections older than 14 days are ignored during refresh.

The script validates the club count, roster identities, positions, season and games played across feeds before writing either file. Keep both generated files together in the release so the roster menu and simulation agree.
