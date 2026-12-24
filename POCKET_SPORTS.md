# Pocket Hockey + Pocket Soccer

Two DailyFlyer games with a shared, headless JavaScript simulation, mobile input,
roster provider, browser saves and match events. The live browser build is in
`daily_flyer/themes/pocket_sports_assets/`; a Flask backend is available in `daily_flyer/sports.py` and integrates into DailyFlyer
as a blueprint. No build step or paid API is needed for the playable client.

- Hockey: 6 players per side, all 32 NHL clubs, momentum, rebounds, checking,
  goalie saves, three periods and golden-goal overtime.
- Soccer: 11 players per side, the completed 2025/26 Champions League round of 16,
  plus Borussia Dortmund current, 2013 Wembley-final XI and 2015/16 classics.
  Dribbling, passes, tackles, throw-ins, corners, goal kicks, two halves and overtime.
- Both: Quick play, unlimited practice, a four-round arcade cup saved between
  matches, difficulty settings, adjustable match length, goal replays and results.
- Mobile: left movement thumb, right contextual pass/shoot/burst cluster; sizes,
  sensitivity, shot assistance and handedness are adjustable while paused.
- Desktop: WASD/arrows, J pass or switch, hold/release Space shoot, K burst.
  Hold Q to contain in soccer; Q switches skaters in hockey. Actions are
  remappable. P/Esc pauses.

## Pocket Hockey 2.0 · Shift play

Open [Pocket Hockey](https://dfe-pocket-soccer.onrender.com/sports/?sport=hockey).
Use **View lineup** to see season totals, measured speeds where available, and
estimated abilities. Pick a dressed player there to start Player Lock. The
[December 23 roster](docs/hockey-rosters.md) covers 797 players and 32 clubs.
Four forward trios, three defensive pairs and two goalies dress per club.
The soccer catalogue retains the original 209 entries and historical teams.

Solo play lets you choose any dressed skater or either goalie. Online, choose
**Online 6v6**, create or join a match, and save a side and an opening player.
Choose team control to switch among available skaters. The CPU covers open
positions. A minimum of two people can play, including on the same side.
[Server notes](server/pocket-sports/README.md) cover private room lifetime,
prediction, compressed updates, reconnects and the twelve-client check.
Twelve human seats are experimental on the free server.

| Action | Standard gamepad | Touch | Default keyboard |
| --- | --- | --- | --- |
| Skate / hustle | Left stick / click stick | Stick / outer edge | WASD or arrows / K |
| Pass / switch / call | RT | A | J |
| Wrist / slap | Right stick up / hold down then up | B / hold and release | Space / hold and release |
| Saucer / poke | RB | X | L |
| Dump / challenge | Hold right stick click | Hold Y | Hold I |
| Change forwards / defense | D-pad right / left | F LINE / D LINE | F / G |
| Forecheck / breakout | D-pad up / down | SKILL then PRESS / BREAK | 1 / 2 |
| Deke / block | LB | SKILL then DEKE / BLOCK | E |
| Track the play | LT | SKILL then VISION | Left Shift |

The gamepad layout adapts [NHL 26 Total Control](https://www.ea.com/games/nhl/nhl-26/controls-hub).
In possession the face buttons A, B, X and Y trigger reverse hit, between
the legs, toe drag and a close-range scoop. Without possession they lift the
stick, check, hip check and pin. On touch, tap SKILL to use these four moves.
Trigger plus a face button chooses a receiver. Gamepad and keyboard assignments
are adjustable. Goalie lock supports skating, pad drops, pokes and distribution.
After a catch, pass before the whistle.

Change with the puck safely away. A carrier finishes the play before leaving.
In a lock, either D-pad line command requests your relief and later requests
your return. The CPU covers the shift and you return automatically at high
energy. Recovery continues on the bench and during intermissions. Fatigue
affects burst availability, acceleration, top speed and accuracy. Final results
show a scoring log and individual shifts, time on ice, shots, assists and saves.
Carry the puck behind the net to screen a defender, then feed the slot or
curl around a post and shoot. The back and sides of both nets deflect the
puck. Only a shot through the front opening below the crossbar can score.
The goalie tracks the near post. Skaters can bank a pass off the rounded
boards. Icing and offside remain disabled. Fighting and delay-of-game penalties
use shortened timers. Cup progress and preferences stay in browser storage.

On phones, the camera frames the open ice above the controls in portrait
and between the thumb groups in landscape. It accounts for the safe area,
handedness, control size and lift. The two line keys sit beside each other.
The hockey defaults are an 88 px stick, 48 px face buttons, 72% opacity
and a 12 px inset and lift. Narrow screens can fit the face buttons down
to 44 px. Use **Settings → Touch controls → Reset touch controls** to
apply these defaults to an existing custom layout.

On touch devices, **Dynamic ice** starts at up to 1.70×, looks ahead and widens
on rushes and long passes. It keeps a locked goalie in the crease view. Tap
or drag the overview to inspect the rink at the current zoom. **Follow play**
on the map returns to live tracking. In **Camera & Zoom**, the **Follow play**
preset keeps a fixed zoom, and **Full view** holds the whole rink steady.
Reduced motion disables tilt, adaptive zoom and skate effects. The old mobile
default upgrades once. Custom presets stay in place. **Crowd volume** adjusts
the quieter background and reactions independently of shots and the horn.

**Hybrid 2D / 3D** is the default rink style. Jerseys and helmets
use shaded 3D meshes cached by viewing angle. The skaters, boards, glass,
seating and goal mesh project onto the ice in Canvas 2D. Camera defaults stay
at **Dynamic ice** on touch and **Full view** on desktop. Under **Camera & Zoom**,
select **Classic 2D** to switch artwork while keeping your camera and zoom.
**Auto** adjusts the field resolution during play. **Low** and **High** use
fixed pixel budgets. Neither the controls nor the match clock scale with it.

### Hockey rendering checks

Follow the [3D game performance guide](docs/3d-game-performance.md). Both
builds ran Boston vs Toronto with scripted movement and Auto quality in
headless Linux Chromium 141.0.7390.0, software Canvas 2D and software
compositing at about 60 Hz. Each run measured 30 foreground seconds after
3 seconds of warm-up. This compares the actual defaults, including the
camera change on phones from 2.05× to 1.70× Dynamic ice. Desktop uses Full
view. The last column gives median, 95th percentile and worst frame intervals.
Arrows show buffer changes during sampling.

| Build | Viewport @ DPR | CSS field | Field buffer | Mean FPS | Frame intervals (ms) |
| --- | --- | --- | --- | ---: | --- |
| `4997617` | 390x844 @ 2 | 390x788 | 780x1576 | 59.84 | 16.7 / 16.8 / 33.4 |
| Wraparound | 390x844 @ 2 | 390x796 | 780x1592 | 59.84 | 16.7 / 16.8 / 33.4 |
| `4997617` | 844x390 @ 2 | 844x342 | 1688x684 | 58.40 | 16.7 / 16.8 / 66.7 |
| Wraparound | 844x390 @ 2 | 844x342 | 1688x684 | 57.20 | 16.7 / 16.8 / 50.1 |
| `4997617` | 1280x720 @ 1 | 1280x631 | 1280x631 | 59.50 | 16.7 / 16.7 / 66.7 |
| Wraparound | 1280x720 @ 1 | 1280x631 | 1280x631 | 59.80 | 16.7 / 16.7 / 33.4 |
| `4997617` | 2560x1440 @ 1 | 2560x1351 | 1566x827 → 1348x711 → 1426x753 | 48.64 | 16.7 / 33.4 / 83.3 |
| Wraparound | 2560x1440 @ 1 | 2560x1351 | 1566x827 | 49.01 | 16.7 / 33.4 / 50.1 |

Both phone layouts exceeded the mobile compatibility target. The 1440p
run stayed below the desktop target on this software renderer. Hardware
and iPhone Safari timings remain untested.

In a 30-second local room test, one host rendered Dynamic ice at 390x844
DPR 2, CSS field 390x796 and 780x1592 buffer, on the same software backend.
Eleven scripted guests filled the other seats. With 50 ms of extra delay
each way, all seats stayed connected. The host measured 59.82 FPS with
16.7 / 16.7 / 50 ms frame intervals, 8.19 updates/s and 116 ms median
round trip (145.4 ms at the 95th percentile). The observed simulation
rate was 60.06 ticks/s. This does not measure public server capacity.

Run the Node sports and shared-control suites, then the three Python route
suites. For a 12-seat test on a locally running production-style server, use
`node server/pocket-sports/check-six.mjs 8000 50`. A local 10-second run with
50 ms added each way processed 1,102 polls at 59.8 simulation ticks/s with
no client errors. The median compressed response was 1,397 bytes. This
measures a single local match. Independent network and hardware tests are
still needed to determine production capacity.

## Shared implementation

| Module | Responsibility |
| --- | --- |
| `core/pgi-controls.js` | Extracted PGI button activation, radial dead zone, normalized movement, scoped Safari gesture protection |
| `core/device-audio.js` | PGI iPhone playback-session activation and route recovery |
| `core/input.js` | Independent pointer ownership, cancellation, held input continuity, charge/release, action remapping |
| `core/movement.js` | Shared acceleration, stamina and movement for live play and dead-ball marking |
| `core/engine.js` | Seeded simulation, CPU positioning, possession, physical passes/shots, match lifecycle, event stream |
| `sports/football.js` | Football-only set-piece preparation, taker selection, stationary restarts and swept boundary decisions |
| `sports/rules.js` | Sport dimensions, movement coefficients, formations, period counts and documented rules |
| `core/math.js` | Fixed-step clock and swept collision helpers |
| `core/catalogue.js` | Validated provider loading and static snapshot fallback |
| `core/storage.js` | Versioned browser settings, cup progress and recent results |
| `core/view.js` | Sport-specific procedural rink/pitch and players; no downloaded artwork |
| `daily_flyer/sports.py` | Flask route registry and versioned, ETag-aware roster API |

`Match.step(1/60, {x, y, sprint})` and `Match.action(name, vector, power)` are
DOM-free and can run in Node. `snapshot()` is a render/replay snapshot, **not** a
complete authoritative save/restore protocol. Network multiplayer would still
need authority, reconciliation, input history, rooms and disconnect policy.

The DFE branch makes PGI's existing `controls.js` and `device-audio.js` re-export
these shared modules. Football-specific `primaryCommand` stays in PGI. Existing
PGI import paths and function signatures remain compatible. Thus shared input
fixes already have one source on that branch rather than three copied patches.

## Run and validate

Serve `daily_flyer/themes/pocket_sports_assets/` using any static host. For Flask:

```
python -m pip install -r requirements.txt
gunicorn web:app
node --test tests/gridiron/*.test.mjs tests/pocket-sports/*.test.mjs
python -m unittest discover -s tests -p 'test_*.py'
```

API: `GET /api/v1/sports`, `GET /api/v1/sports/hockey/teams`,
`GET /api/v1/sports/soccer/teams`. The client uses the API on DFE's `/sports/`
route with a validated bundled snapshot fallback; static hosting uses the same
bundled data directly. The API is public read-only catalogue data, with no user
records, credentials, runtime upstream scraping or write endpoints.

## Backport into DailyFlyer

Source branch: `feat/pocket-hockey-soccer`, based on PGI
`994ec5520dd44ff01f01028d57991cabe477a83d`.

1. Keep `daily_flyer/themes/pocket_sports_assets/core/` together with changes to
   the two PGI re-export files and the blueprint URL alias. Do not cherry-pick
   the re-export files alone. The blueprint serves `/pocket_sports_assets/` so
   browser-relative imports from `/gridiron/` resolve as they do on disk.
2. Register `daily_flyer.sports.create_sports_blueprint` with the asset directory.
3. Carry `tests/pocket-sports/` and `tests/test_pocket_sports.py` with the feature.
4. Run `node --test tests/gridiron/*.test.mjs tests/pocket-sports/*.test.mjs`.
5. Publish PGI only after deciding to adopt the branch; this work does not move
   the existing `feat/pocket-gridiron` deployment branch.

DFE routes: `/hockey/`, `/soccer/`, `/sports/`. DFE defaults recognize
`pocket_hockey`, `pocket_soccer` and `pocket_sports`.

## Football pacing and input update — engine 1.2.0

The pitch is 880 × 1400 world units (was 680 × 1080), about 68% more area.
Running speed is 150 (was 202), with gentler acceleration and slower passes.
Sprint is still available for short bursts. Camera fitting, goal mouths, CPU
positions and boundary detection use the sport dimensions; hockey coefficients
and rink dimensions are unchanged.

Football restarts have two states: `restart` during brief preparation, then
`restart_ready`. Minimum setup is 0.65 seconds for throw-ins, 0.9 for goal kicks
and corners, 0.6 for kick-offs, and 0.35 for goalkeeper distribution. The taker's
arrival takes at most 1.8 seconds; preparation no longer waits for every player
to settle. The CPU releases 0.25 seconds after readiness. Goal celebrations take
1.8 seconds and half-time takes 2 seconds before the next restart.

The human side aims with normal movement input and takes the restart with PASS
(or SHOOT for a kick). A command pressed during preparation is queued once and
uses the latest aim when ready. An idle human restart never releases itself.
Match time counts active play only. On opposition restarts, the controlled
player can move, sprint and switch defenders throughout preparation and release;
only restart-specific exclusion areas constrain movement. Throw-ins preserve
the existing team shape while nearby receivers move into position.

Automatic stoppages keep stick capture, heading, keyboard movement and sprint
held. Only stale shot charge is cancelled when play stops. Manual menus, tab
hiding and lost focus release controls. Each action surface owns its initiating
pointer, so another finger's release/cancel cannot cancel a held button; touch
and keyboard shot ownership are also separate.

Goal kicks use the goalkeeper, opponents clear the area, and the released ball
must travel to a recipient. Throw-ins have a short airborne phase, cannot score
directly, and cannot be recollected by the taker until another player touches
them. Controllable goalkeeper saves lead to held possession and distribution.
These are arcade approximations, not full IFAB enforcement: no referee, delayed
restart sanctions, indirect free kicks, offside or cards are modelled.

The 19-team catalogue keeps the original 16 sides in their dated Champions
League group, with current Dortmund and the two classics in separate groups.
Per-team metadata is optional and falls back to the catalogue season/date, so
older catalogues and hockey roster displays keep the same interface.

Backport this revision as a unit: engine, renderer, football restart module,
rules, app, catalogue JSON/validators, backend and tests. Football behavior
lives in `sports/football.js`; carry `core/movement.js` with the engine. PGI
input and device-audio exports are unchanged. The new `core/input.js` ownership
logic can be adopted independently by games that use that adapter.

Validation adds regression scenarios for restart timing and player authority,
goalkeeper distribution, both touchlines, direct throw-in goals, second touches,
corner crossings, close-range shots, second-half kick-off and Dortmund's final XI.

## Render deployment

Use the existing Flask application on branch `feat/pocket-hockey-soccer`:

- Runtime: Python; region: Virginia; instance: Free.
- Build: `pip install -r requirements.txt`
- Start: `gunicorn web:app --bind 0.0.0.0:$PORT --workers 1 --threads 4 --timeout 60`
- Environment: `DEFAULT_THEME=pocket_soccer`
- Auto-deploy the branch. `/` opens football; `/hockey/` opens hockey.

Verify `/api/v1/sports` reports engine `2.0.0`, both catalogue routes return
teams, and the browser can start a match after a successful deploy. The service
needs no database, secrets, persistent disk or scheduled roster scraping.

## Placement and accuracy — engine 1.7.0

Soccer and hockey share `core/ballistics.js` for intended placement, action
ratings and release accuracy. Pass, cross, shot and loft ratings are arcade
defaults based on roster position, identical for the same position across clubs.
They are not real-world player evaluations. An optional numeric `ratings`
object on a roster player can override `passing`, `crossing`, `shooting` and
`lofting` independently; missing or invalid values retain the position default.
The lineup dialog displays the same values used by the simulation.

The movement stick both selects a teammate and adds a modest directional lead
to the delivery. A neutral stick uses the assisted target. Tap A for a ground
pass, X for a loft/cross in soccer or a saucer in hockey, and Y for a soccer
through ball. B keeps its existing hold/release power control; in hockey Y
keeps its charged dump. These remain immediate contextual actions with the
existing multitouch ownership and defensive meanings. Gridiron's controls and
passing model are unchanged.

At release, a bounded centered error affects placement and, on ground passes,
pace. The relevant rating, distance, nearby pressure, fatigue, sprinting,
movement balance and excessive power determine the envelope. A clean 99 has
very little baseline error; pressure and poor aiming still matter. CPU players
use the same model, with the existing solo difficulty handicap retained.
Changing the human's assistance slider does not change CPU shot intention.

Crosses, lobs, saucers and dumps have fixed sampled landing points and physical
height. They never home toward a receiver or clamp an inaccurate delivery back
inside the pitch/goal. Receivers and opponents must reach the actual ball;
existing height, interception, goal-line, board and penalty handling decides
the result. Hockey's authoritative host samples every online release; clients
receive its ratings and trajectory through the existing snapshot protocol.

With aiming guides enabled, the crosshair marks intended placement, the letter
names the button, and the number gives the action rating. A faint shaded area
shows execution uncertainty. The A guide follows the currently selected pass;
X adds a cross guide from an attacking wing. Holding B or hockey Y switches
to that action's guide. Shot uncertainty lies across the goal line. Previews
use the same planning function as launches and consume no random numbers.
Guides respect the camera's portrait/landscape transform and can be disabled
in settings.

The existing shared deployment uses both `feat/pocket-hockey-soccer` (separate
Soccer service) and `feat/pocket-gridiron` (combined `/pocket-sports/` hub).
Keep this release synchronized on both branches after checking their remote
heads; do not overwrite unrelated changes. Hockey already includes its 1.6.0
online controller/room support on these branches.

Regression coverage includes progressive 70/90/99 accuracy, independent action
ratings, pressure/fatigue/range/power, directional lead, misses at boundaries,
fixed aerial flight, pure previews, CPU intent, hockey side parity, and network
and replay metadata. Run the existing Gridiron and Pocket Sports suites as well
as the Flask sports and hockey-room tests before publishing.

## Soccer defensive control swap — engine 1.7.1

Soccer A passes in possession and switches players off the ball, including
during an opponent's restart. The separate center button is now CONTAIN: hold
it while defending to stay goal-side, then release to move freely. Contain
does not tackle. The default keyboard bindings are J for A (pass/switch) and
Q for hold contain, and both remain remappable. The on-screen labels, restart
prompt, controls help and settings reflect these jobs. Hockey's controls and
soccer's attacking A pass, B tackle, X slide and Y keeper rush are unchanged.


## Soccer online 1v1 — engine 1.8.0

On the canonical Soccer service, choose **ONLINE 1v1**. The creator picks the
clubs and match settings, creates a private room, and shares the invite link
or six-character code. The two players control opposing full teams; unselected
footballers stay under CPU control. Both players mark ready, then the creator
kicks off. Mobile and desktop use the existing controls.

The Node authority runs the same Soccer match engine at 60 Hz through
`/api/v1/soccer/rooms`, isolated from Hockey rooms. Clients send bounded input
and sequenced actions; the authority owns shots, possession, restarts, score
and the clock. Local movement prediction and reconciliation keep controls
responsive. Neither browser is the match host. See
`server/pocket-sports/README.md` for limits and the full protocol.

Human control works for either side, including all restarts and goalkeeper
distribution. The away player gets their own selection marker, possession
labels, attack direction and goal-side containment. Solo home-side touch
bonuses are disabled online so both teams use equal rules and accuracy.

Either player may pause. Both choose Resume to continue. Inputs expire after
350 ms without an update; a stalled connection pauses the match and reserves
the player's seat for 60 seconds. Reloading the same tab and joining the same
code uses its private reconnect token. Full time offers a same-room rematch.
Leaving an active match ends its room; deploys and service restarts also end
rooms. No account, new dependency, persistent database or added service is
required. Keep the existing single worker / single instance deployment.

This release targets `feat/pocket-hockey-soccer` and its existing Render service
only. It does not update DFE master or the Gridiron deployment branch.

Verification covers Soccer authority, Flask/Node API integration, both client
views, input edge cases, and the existing Pocket Sports and Gridiron suites.
Browser checks use two independent tabs for invite/join, readiness, kick-off,
shared play, pauses/resumes, and mobile-sized layouts. A physical two-phone
latency/play-feel check remains useful after deployment.

## Soccer touch controls — engine 1.9.0

Soccer now uses translucent controls over the pitch in portrait and landscape.
Control opacity defaults to 45% (adjustable 10–100%) and applies to complete
controls. An owned press brightens that control to 100%. The fixed sports diamond
retains Soccer’s established meanings: A passes/switches, B shoots/tackles,
X lofts/crosses/slides, and Y leads/rushes the keeper. The visible Y attack label is
LEAD so it stays readable at smaller button sizes. Sprint and Contain sit near the
movement stick. Keyboard mappings and the Hockey layout remain intact.

**Settings → Touch controls** is available before play and through Pause. It has
a passive pitch preview and native sliders for opacity, movement size, action size,
edge distance, lift, dead zone, and sensitivity, plus a control-side swap. Native
range elements remain mounted throughout a drag. Values save automatically to
`dfe.sports.v1.settings.soccerTouch`; existing flat size, sensitivity and handedness
preferences migrate on first load. Reset Touch Controls changes only that record.

Shared source baseline: `chore/dfe-mobile-controls-standard` at
`2a1eba314ef06e3aaaa63c11d708ab4dcbb0ad33`, with a sports geometry profile and
gesture callback adapter added here. Served copies are packaged with:

```sh
node scripts/sync-mobile-controls.mjs --assets-root daily_flyer/themes/pocket_sports_assets
node scripts/sync-mobile-controls.mjs --check --assets-root daily_flyer/themes/pocket_sports_assets
node --test shared/mobile-controls/*.test.mjs tests/pocket-sports/*.test.mjs
```

Geometry fits real CSS-pixel rectangles, respects safe areas and keeps each hit
target at least 44px. Larger saved preferences recover on a larger screen. The
minimap avoids the measured controls in both orientations. Menu, settings, blur,
page hiding and viewport changes cancel held input without releasing a shot.

Verification: 393 shared-control and Pocket Sports tests, 15 Flask asset/API and
online-room tests, and 24 rendered Chromium checks passed. The browser checks
cover five viewport sizes (320×568 through 1440×900), maximum settings on either
side, minimap clearance, simultaneous pointer ownership, cancellation, native
slider updates, reload persistence, touch-only reset, and Hockey cleanup. Portrait
and landscape screenshots were inspected. Responsive iframes and dispatched
PointerEvents do not establish physical iPhone Safari comfort or native capture;
that device check remains open.
