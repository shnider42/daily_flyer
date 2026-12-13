# Random Operations squad navigation — 1.29.0

## What changed

The previous navigator replaced routes after roughly one second, when a goal moved or whenever the path was empty. Large searches ran to completion inside a simulation step. That could repeat expensive work even when the route remained useful, and a single difficult route could delay the rest of the simulation.

The new navigator retains the route and records why it needs another search. Searches that cannot finish within the shared work allowance continue on later simulation steps. This applies to computer infantry in generated operations: solo allies, opponents, additional field squads, reserves and AI-filled online rooms. Panicked civilians use the same bounded search scheduling without military approach preferences. Vehicle movement continues to use its existing road and hull navigation.

## Three responsibilities

| Responsibility | Rule |
| --- | --- |
| Reach the objective | Keep a connected mission route and the original route frame until there is a meaningful reason to replace it. |
| Respond to the local situation | Let the existing tactical layer choose personal cover, spacing, firing and casualty help using the soldier's observations. |
| React to immediate danger | Give a clear nearby shelter move immediate steering; a distant search must not delay that response. Resume the retained mission route when the interruption ends. |

A retained path is not permission to follow stale geometry. Upcoming movement must still have clearance. Goal changes, newly obstructed segments and sustained failure to make progress can trigger a replacement. Arrival is a valid outcome, so an empty route at the destination does not start another search. Failed or unreachable requests back off before retrying.

Substantial newly observed danger on an upcoming route segment can also request a replacement, with at least 12 seconds between danger-driven replans. Unchanged danger cells do not repeatedly restart the search. Weighted route smoothing preserves useful avoidance rather than cutting straight back through the same dangerous ground. Immediate clear tactical escapes remain available even when the soldier's current position is itself marked dangerous.

Temporary tactical movement has its own route record. Returning to the objective checks how the soldier can rejoin the mission route from their current position. It must not teleport the soldier, walk blindly back to a stale start or discard the entire mission plan after every cover decision. Actor collision, friendly spacing and ordinary movement speed remain physical.

## Different squads, consistent intent

Each squad has a seeded preference that stays stable for the round and across replacement lives. Adjacent squad assignments cycle through the available preferences, so additional squads can choose differently without random changes every few seconds.

| Preference | Effect on a suitable mission route |
| --- | --- |
| Direct | Strongly favors a short connected route, with a small allowance for witnessed danger. |
| Cautious | Gives more weight to nearby solid terrain and the soldier's observed danger, with a modest side preference. Wall proximity is only a route preference; tactical cover still requires a real obstruction between the soldier and the known threat. |
| Wide | Favors one stable side of the approach corridor when a comparable connected alternative exists. It does not guarantee a flank or knowledge of where an unseen opponent is facing. |

The preference is a bounded, nonnegative cost on ordinary navigation edges. It changes the choice among usable paths, never the interaction endpoint. The additional edge cost is capped at 25%; Direct has a smaller cap. It fades near both ends of the route. Explicit orders, exact interaction work, casualty recovery and urgent demolition withdrawal take priority over route style.

Members share a preference while retaining their own destination offsets and tactical decisions. They do not share a live enemy object or another member's private recovery-case knowledge. A narrow bridge may still be the only available route, so different preferences must converge there. Full autonomous leader personalities, independent mission selection and sophisticated coordination between leaders remain future work.

## Information boundaries

The existing map and static movement geometry remain available for navigation. This release does not add a separate per-soldier exploration map for undiscovered buildings or unseen destruction. Opponent information still passes through the perception layer: copied sightings, delayed local reports, anonymous sound cues and decaying witnessed danger.

An enemy vehicle's observed hull angle is copied with its contact position. A last-seen hull does not rotate or move in memory when the real hidden vehicle changes pose. Friendly hulls and observed hostile hulls can inform clearance; hidden live enemy positions cannot become routing input. Other soldiers remain dynamic bodies, rather than permanent walls added to the navigation grid.

Route records, pending jobs, reasons for replanning, hazard samples and search diagnostics remain private to the simulation. The optional public `routeApproach` label is allowed only on own-side computer soldiers. It is absent from enemy and human projections. The UI describes it as a preference; the immediate behavior label continues to show actions such as taking cover or helping wounded.

## Search cost

At the normal 30 Hz simulation rate, all pending infantry and civilian searches share a ceiling of **512 expanded grid nodes** and **4,608 tracked search operations per step**. The scheduler rotates between jobs in slices of up to 64 operations, including route attachment, reconstruction and smoothing. It starts at most four jobs per step. Immediate local clearance has a separate limit of 192 checks, so it does not require a full route search.

Static occupancy and edge-clearance results are cached by geometry revision and actor radius. A moved vehicle is a dynamic obstacle, so it does not require rebuilding the static grid. Temporary congestion can wait or use a local connector while preserving the mission route.

These are deterministic search-work limits, not a guarantee of a particular frame time. The rest of combat, drawing and existing geometry rebuilds still have a cost. The timing comparison below measures whole simulation steps as well as checking that the search limits were respected.

## Measured comparison

One isolated comparison ran the same four profiles with seeds **20261212, 6721 and 17**, at 30 simulation steps per second, for up to 120 simulated seconds per battle. The baseline is 1.28.0 commit `a924531`. Inputs are unchanged; the solo profile leaves the human-controlled soldier idle. Changed paths alter combat, so later workloads and outcomes are not identical. These are small regression samples, not an exhaustive balance study.

| Profile | Mean step before → after | Median run p99 before → after | Worst observed step before → after |
| --- | --- | --- | --- |
| Default solo, idle human | 0.442 → 0.481 ms | 1.865 → 3.031 ms | 32.636 → 32.806 ms |
| Default computer battle | 0.365 → 0.380 ms | 1.356 → 1.618 ms | 8.591 → 8.042 ms |
| Combined arms | 1.246 → 1.076 ms | 6.286 → 4.077 ms | 101.668 → 33.895 ms |
| Maximum industrial setup | 2.141 → 1.803 ms | 8.621 → 6.470 ms | 196.027 → 34.129 ms |

The maximum setup improves from 2.141 to 1.803 ms per step on average, about 16%, with its worst observed step reduced from 196.027 to 34.129 ms. Combined-arms cost also falls. The small default profiles have modest average overhead, so this is not a claim that every battle or every step became faster. The p99 column is the median of three run-level 99th percentiles, not a pooled percentile.

All **39,660 measured final steps** remain within the navigation allowances. Observed peaks are 493 expanded nodes, 4,608 tracked operations, 20 local checks and four initializations. The largest pending queue contains 26 requests. A separate controlled fairness fixture completes all 76 requests, including the last civilian-sized actor in the list.

All three combined-arms and all three maximum-size runs capture sectors. Overall, **11 of 12** final runs capture a sector, compared with 12 of 12 before. The remaining default computer battle ends by squad defeat at 74.2 seconds; it does not stall indefinitely. Controlled sector, recovery, demolition and passage fixtures all still complete through physical movement.

| Profile | Nearby protective shelter before → after | Sampled seconds with body overlap before → after |
| --- | --- | --- |
| Default solo, idle human | 39.2% → 42.4% | 0.59% → 0.00% |
| Default computer battle | 29.1% → 34.5% | 0.40% → 0.34% |
| Combined arms | 39.3% → 34.5% | 0.00% → 0.66% |
| Maximum industrial setup | 33.9% → 36.4% | 0.29% → 0.29% |

Shelter is weighted by eligible near-enemy actor samples; overlap is weighted by once-per-second world samples. Cover improves in some profiles and declines in combined arms. Route variation changes exposure, and this release does not claim universally better survival or tactical balance.

The diagnostics distinguish enqueued requests from actual search initialization: immediate clear legs can cancel a request before any search work begins. Reused-waypoint returns count movement calls, rather than distinct routes or a cache-hit percentage. There is no equivalent baseline counter, so no before-and-after search-count percentage is claimed. Per-seed outcomes, timing values, counters and changed runtime hashes are retained in `public/release.json`.

## Verification

Release verification covers route reuse, tactical interruption and return, changed geometry, unreachable goals, budgeted multi-step searches, immediate cover while searches are queued, physically distinct alternate approaches, convergence through a single passage and invariance under unseen enemy movement. Existing physical tests still require sector capture, case recovery and extraction, charge placement and evacuation, real MG shelter and passage through crowded doors.

The fixed-seed comparison uses the same four setup profiles and seeds on the previous and current runtime. It records objective progress and physical cover as well as time, so an apparent optimization cannot pass simply by stopping soldiers from doing anything. The navigation diagnostics also report queued work, route reuse, retry counts and any exceeded work budget. The reproducible command, run from `games/chalk`, is:

```sh
node scripts/scenario-ai-probe.mjs - navigation-comparison.json default-solo,default-spectate,combined-spectate,maximum-spectate 20261212,6721,17 120
```

Replace the first `-` with an archived `public` directory to compare another release. Node timings measure simulation work, excluding browser drawing, audio and device input. They are not measurements of physical iPhone Safari frame rate. Runtime hashes and the final gate counts are recorded in `public/release.json`.
