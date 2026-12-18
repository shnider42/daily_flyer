# Pocket Baseball — version 0.16.0

A solo and private-room 1v1 baseball game in the Daily Flyer repository, inspired
by the readable pitching, timing and broadcast presentation of early-2000s
baseball games. Eleven original fictional clubs, plus a selectable fan-made Backyard Kids roster: 12 clubs, 240 players, 21 pitch types, and 13 parks.

## Version 0.16.0

**View ballpark** offers Field, At bat, Outfield and Aerial cameras. At bat
uses the live lens and player positions on the current device. The camera
can cut away between halves and stays on the play during pitches and reviews.

- Modern Yankee Stadium adds its own playable fence, short porch, frieze,
  Monument Park and elevated train. A room host can select it for both players.
- Old Shea has an open four-tier bowl, a skyline scoreboard and an apple.
  Fenway has a working wall scoreboard, roof seats and Kenmore lights.
  Wrigley has brick and ivy, the clock, pennants and neighborhood rooftops.
  The ballparks are stylized interpretations.
- Hitters load over the rear shoulder, stride, track the pitch, make contact
  and finish the swing. Catchers set up behind the plate with a moving mitt.
- A force requires possession and a touch of the base. A tag has glove travel
  that depends on the catch and runner, including on slides and returns.
  Review keeps the timing, contact location and distinction between a measured
  touch and a runner retired short. The base camera shows the runner at full
  opacity without changing the live visibility preference.
- The sound mix responds to the quality of contact, glove work, dirt, walls,
  the crowd and the location of the play. Local ambience varies by park.

Run `npm test` and `npm run verify:games` from this directory for the rules and
full-game sweeps. Open `/check-expansion.html` to check the park cameras and
other touch controls at five sizes in the compatibility renderer.

## Version 0.15.0: more individual players and a baseball rhythm

### Visible player variety

Twelve physique profiles now separate shoulder width, chest, waist, hips, arm
and leg thickness, torso depth and belly contour. The original eight shapes
are more distinct, with new wiry, muscular, barrel and heavy profiles. Individual
height and overall build vary independently: the fictional roster spans
0.85–1.16 in height scale and 0.80–1.25 in build scale. Every original club's
starting lineup includes shorter, taller, lighter and heavier players.

Sixteen skin tones use a separate stable sequence from height, weight, face
proportions, hair and playing abilities. Face width, jaw, nose, brows and eyes
also vary. Existing Backyard characters retain their individual identities,
including Kenny's seated setup. Appearances persist on the bases, in the field
and in replays.

Playing ratings, swing timing and strike-zone rules are unchanged. As before,
individual height/build scale the existing hit-by-pitch body capsule; physique
profile details and routines do not choose the result of a pitch. The short and
tall pitching rigs now reach the actual release point in both renderers, and
the mound presentation keeps the pitcher grounded while preserving that release.

### Batting routines

Most hitters have ordinary settling, bat-tap, shoulder-roll or foot-set routines.
Two hitters in each original club have a signature routine: 22 of the 132
fictional hitters including reserves. These use original player names and are
stylized interpretations of the requested inspirations:

| Inspiration | In-game routine |
| --- | --- |
| Nomar Garciaparra | Glove adjustments and toe taps |
| David Ortiz | Hand clap and a broad, measured settle |
| Gary Sheffield | Fast, pronounced bat waggle |
| Ichiro Suzuki | Upright bat point and sleeve touch |
| Richie Sexson | Tall, rangy setup with a quiet stretch |
| Kevin Youkilis | Narrow feet, high hands and an upright bat |

Boston Harbor's Evan Ward has the glove-and-tap routine; its fourth hitter has
the clap-and-settle routine. The roster identifies special routines beneath
the player's style. The player-motion preview adds routine selection, a frozen
routine frame and a Time/step-out clip. Preview overrides never edit the roster.

Primary visual references: MLB's [Nomar routine video](https://www.mlb.com/video/nomar-s-pre-at-bat-routine-c2298319983),
[stance history](https://www.mlb.com/news/top-batting-stances-in-baseball-history),
[stance team](https://www.mlb.com/news/mlb-all-batting-stance-team), and
[Sexson feature](https://www.mlb.com/cut4/richie-sexson-smashes-his-scoreboard-face-with-mammoth-homer/c-66228674).

### Six- and nine-inning flow

| Format | Pace |
| --- | --- |
| 3 innings | Existing pitch timing and manual Next controls |
| 6 or 9 innings | Walk-up/reset, routine or occasional step-out, pitcher set, delivery |
| Practice | Existing quick pace, regardless of the saved innings selection |

Ordinary longer-game resets take roughly 2–3 seconds. A new hitter or occasional
step-out usually takes roughly 3–4 seconds. The catcher returns the ball during
a normal reset; the batter visibly settles before the pitcher becomes ready.
Full signature routines mainly occur on entry or a step-out, with smaller
motions between ordinary pitches. These are deliberately compressed game
timings, not a recreation of every second of a professional game.

Balls and strikes automatically continue after 1.55 seconds, and fouls after
1.85 seconds. Completed plate appearances, live plays, inning changes,
challenges and home-run highlights keep their review/continue opportunities.
The control can still advance an ordinary count card early.

**TIME**, or the configurable **T** key, grants a 3.95-second batter reset before
the delivery, once per plate appearance. It preserves the count, cannot cancel
a windup, airborne pitch or live baserunning play, and does not replenish after
a foul or pitching change. A new plate appearance or half inning restores it.
The regular Pause remains available for longer breaks. Old keyboard layouts
that already use T retain that binding and receive a free key for Time.

The same rules apply online. The server owns the deadlines and Time allowance;
calling Time cancels an opponent's active pitching meter. Repeated or stale
commands cannot erase a pitch. Pauses and disconnections freeze the clock,
reconnections retain Time usage, and automatic count continuation clears old
Next signals. Cosmetic cadence choices do not consume outcome randomness.

The cadence label stays visible even with Expert guidance and compact phone
controls, so an unavailable Pitch button always has a visible explanation.

Validation: **473 automated tests pass**, including complete six- and nine-inning
games, 1,152 physique/stance/swing/hand combinations, all 96 roster-pitcher
release targets, deterministic cadence, replay identity, Time ownership, stale
input rejection and reconnect state. **192 browser checks pass**: 53 desktop,
103 expansion/responsive, 27 cadence/appearance and 9 two-client online checks.
These include 2560×1440 desktop and 430×932 phone layouts, actual touch/keyboard
Time input, paused deadlines, automatic count continuation, WebGL startup and
an opponent's Time cancelling a running pitch meter through reconnect. Browser
checks are not physical iPhone or GPU-performance measurements.

## Version 0.14.0: player identity and desktop controls

### Builds, batting stances and swing styles

All 240 roster players now have an explicit body, batting stance and swing style.
Every club covers the complete catalog across its hitters, reserves and staff.
The proportions are visual: existing height/build, playing ratings, joint lengths,
strike-zone and hit-by-pitch bounds, swing timing and ball physics are unchanged.

- **Eight body profiles:** balanced, lean, broad, stocky, compact, solid, rangy
  and tapered. Shoulder, chest, waist and hip outlines, plus arm and leg thickness,
  vary independently. Uniform details and accessories follow the new silhouettes.
- **Eight stances:** balanced, upright, crouched, open, closed, wide, high hands
  and low hands. Foot placement, torso set, hand height and bat waggle differ.
- **Six swings:** compact, level, uppercut, long arc, two-handed finish and
  one-handed finish. Each has its own load, stride, rotation, finish and recovery;
  top-hand release happens after contact for the appropriate finishes.

The two renderers share the descriptors and pose sampling. All 768 combinations
of physique, stance, swing and handedness retain the same contact-frame bat tip
and grips. Pitch-release targets, seated posture and bunts stay aligned. Replay
identities retain all three style descriptors. Existing snapshots use safe defaults.

The roster lists each player's style, and the at-bat header identifies the stance
and swing between pitches. `check-players.html` lets you choose any named player,
freeze a pose, compare preview-only styles, and jump to contact or release.
Overrides never change the real roster or saved match.

### A desktop layout and direct mouse aiming

At widths of at least 901 CSS pixels, mouse/keyboard mode uses a two-column setup,
readable scoreboard and labels, rectangular action buttons, visible pitch keycaps,
and horizontal throwing/running controls. Touch keeps its compact layout.

With **Point directly at the plate** selected, mouse position maps onto the actual
projected plate plane, including perspective and mirrored field coordinates.
Left-click swings or starts/releases the pitch meter; right-click makes a power
swing. Ordinary buttons and keyboard actions remain available. The mouse is free
and does not use pointer lock. **Drag the aim pad** remains an option.

Open **Controls** in setup, **Controls & keyboard** in pause, or press **K**.
Choose Automatic, Mouse & keyboard, or Touch controls. Automatic follows the input
being used, including hybrid-device transitions. The current layout, mouse aim
choice and keyboard bindings save with existing preferences on this device.

There are 29 configurable keyboard actions across batting, pitching, aiming,
base decisions, menus and mound showdowns. The binding editor rejects simultaneous
conflicts, permits shared keys in separate game contexts, and keeps current key
hints synchronized. Escape always remains available for pausing or cancelling;
Tab and browser shortcuts remain available. Restore default keys is built in.
Defaults retain Space, Shift, F, 1–5, WASD/arrows and existing runner controls;
**L** opens the roster, **H** the field guide and **K** Controls.

Developer browser checks in `check-desktop.html` cover real controls and menu
transitions at laptop, HD and 1440p sizes, with a phone regression check and manual
batting/pitching/running fixtures. `check-expansion.html` retains the broader
responsive scouting/park/pitch checks. These checks do not measure physical
Safari/iPhone GPU performance.

The v0.14.0 automated regression suite passes **453 tests**, including all style
and handedness combinations, immutable replay appearances, input preference
round-trips, perspective mouse aiming, existing multiplayer rules, and the
prepared-player geometry budget.

Live release checks passed **53 desktop/input checks** and **103 expansion and
responsive-interface checks**. These cover 1280×720, 1920×1080 and 2560×1440
desktop layouts, portrait phones and landscape, actual pointer aiming and
two-click pitching, right-click power contact, key remapping, and pause/settings
transitions. A two-client online check also held gameplay while either player
used Controls, resumed both clients, delivered a keyboard-selected splinker with
the same result/count, and advanced through the next-play handshake. Browser
checks used the compatibility picture; they are not physical-device FPS claims.

## Version 0.13.0: a bigger league and more expressive baseball

### Player animation

The shared pose sampler now connects pitcher set, windup, release and recovery
without a joint snap. The throwing hand eases into its exact simulated release
point and back out along the follow-through. Both-handed delivery slots keep
their actual release height, including the seated pitcher.

Fielders shift their weight while waiting, gather as the pitch is delivered,
track the visible ball with their head, and prepare differently for grounders
and overhead catches. Catchers shift toward actual pitches and drop into a low
block. Running has stable individual cadence, leg pivots and a gathering lean
around a bag. Batters plant and turn their feet; a power swing has a stronger
finish while preserving the same contact frame. Slides, out-runner aftermath,
held-ball positioning, and tag replays retain their existing authority.

Both the 3D and compatibility renderers use the same poses, including recorded
replay time. The new articulation adds no player draw calls. No animation moves
a simulation actor or determines a hit, catch, slide, tag or out.

### Five new clubs

Every club has nine starting hitters, three reserves, and eight named pitchers.
The new clubs have original uniforms, individual player appearances and distinct
strengths, with weaker areas that remain visible in play.

| Club | Playing identity |
| --- | --- |
| Seattle Evergreens | Outfield range and reliable pitching; moderate power |
| Phoenix Firebirds | Power and strong arms; weaker contact and gloves |
| Miami Tides | Speed and versatile bats; inconsistent throwing accuracy |
| Detroit Motors | Heavy arms, middle-order power and durable pitchers; slower runners |
| Montreal Voyageurs | Contact, switch hitters and command; less power and pitching endurance |

The original seven club IDs and ordering remain stable for saved options,
replays and online snapshots. New teams work on either side of a private room.

### Four more usable pitches

| Pitch | Available pitcher | Base speed | Playing behavior |
| --- | --- | --- | --- |
| 12–6 curve | Southpaw | 74 mph | Nearly vertical break with a deeper drop |
| Vulcan change | Sidearm | 80 mph | Arm-side fade followed by late downward tumble |
| Palmball | Knuckleball | 72 mph | Mild fade and an earlier sinking path |
| Splinker | Flamethrower | 95 mph | Hard, late arm-side run and downward break |

These are gameplay tuning values. Every pitch is available in a repertoire;
profiles remain at five choices or fewer. The default balanced starter is
unchanged. New shapes preserve pitch-hand mirroring, release and endpoint
continuity, deterministic snapshots and the CPU's visible-flight-only read.

Primary grounding: MLB's [curveball](https://www.mlb.com/glossary/pitch-types/curveball),
[changeup](https://www.mlb.com/glossary/pitch-types/changeup), and
[splitter](https://www.mlb.com/glossary/pitch-types/splitter) definitions, plus its
[Vulcan change discussion](https://www.mlb.com/news/pirates-prospect-mike-burrows-pitching-breakdown),
[palmball example](https://www.mlb.com/news/palmball-throwing-holdzkom-fans-three-in-mlb-debut/c-92749558),
and [splinker explanation](https://www.mlb.com/amp/news/jhoan-duran-on-his-unique-splinker-pitch.html).

### Three new original stadiums

| Stadium | Main distances | Shape and setting |
| --- | --- | --- |
| Cascade Field, Seattle | LF 326 / CF 408 / RF 318 ft | A 16-ft right wall, cedar pavilions, steel canopies, evergreens, commuter rail and mountain ridge |
| Mesa Grounds, Phoenix | LF 338 / CF 402 / RF 315 ft | A 410-ft left-center notch and low right porch; sandstone terraces, copper roofs, cactus garden and canyon horizon |
| Tidewater Park, Miami | LF 330 / CF 400 / RF 322 ft | A 418-ft left-center gap; art-deco pavilions, an open wave sculpture, palms, marina and waterfront promenade |

The parks' walls and permanent exterior solids use shared collision and display
geometry. A line drive can rebound from Cascade's high right wall while clearing
the lower wall in Mesa or Tidewater. Canopies and architecture remain outside
fair territory. Landmarks survive the Performance setting; additional detail is
cached and tiered. Detailed quality also adds padding seams to existing stadium
walls without changing their dimensions or rules.

### Finding the new content

**Scout the matchup** in setup or pause compares current club strengths, the
active pitchers' repertoires, and the selected park. Pitch descriptions explain
arm-side, glove-side, speed and drop. An open online report refreshes after a
pitching or lineup change. **View ballpark** hides setup and lets the player
browse all 12 parks; the chosen park is retained when returning to setup.
**Park details** opens the park report directly. The desktop **V** slide shortcut
now reaches the slide command, matching the existing on-screen label.

Developer checks: `check-expansion.html` runs actual responsive game controls in
an iframe with disposable preferences; `check-players.html` provides a close-up
motion inspector; `check-parks.html` retains all-park scene previews. The complete
game sweep's quick mode now rotates club pairings across 12 parks and all pitcher
profiles instead of repeatedly checking only the first pairing.

Validation: all **431 automated tests pass**. **48 complete simulated games** finished across all 12 parks, with
3,116 pitches, 116 bunts, 20 cutoff catches and 18 relay throws. The longest
continuous live play was 12.367 seconds. Automated tests cover roster integrity,
new pitch trajectories, room reconnection, shared park surfaces, pose continuity,
release/contact alignment, replay and close-play regressions. Browser layout
checks and physical-device GPU performance are separate measurements.

## Version 0.12.0: readable close plays and physical slides

This release concentrates on playing and understanding the field on a phone.

- **Out runners stay in the picture.** A runner finishes the stop or slide,
  gets up, reacts, and jogs toward the dugout. The out takes effect immediately;
  the remaining motion is presentation only and follows recorded game time.
- **The field explains the play.** Compact cues identify possession, the actual
  throw and destination, recent bag touches, and the call. A tag has a glove
  reach toward the recorded contact point, and the held ball stays in that glove
  after the play ends. Wall contact, relays, retouches, and errors have distinct
  messages. The same cues and tag reach work in the compatibility picture.
- **Sliding has timing and a physical cost.** The runner controls add
  **SLIDE / V** beside HOLD and RETURN. The shared timing cue reads early,
  **SLIDE NOW**, or late. An early slide loses more speed; a lowered body reduces
  tag reach gradually; the leading foot can touch the bag before the body arrives.
  A slide cannot create momentum, reverse a runner instantly, undo a completed
  tag, or improve a forced run through first. Automatic slides remain available
  when a runner is already approaching a contested bag.
- **Tag plays have a focused replay.** **WATCH TAG** opens the base camera,
  starting near the call at half speed. Quarter speed, scrubbing, a contact
  marker, and **AT THE CALL** help inspect possession and the runner's arrival.
  The recording includes a short aftermath and preserves the original action
  after a review.
- **Solo close calls can be challenged.** An eligible final tag near the bag
  offers **CHALLENGE** to the affected side before the next pitch. A narrow,
  deterministic umpire sight-line margin can produce a missed bang-bang call;
  review compares the saved tag and touch evidence without rerunning the play.
  Overturns rebuild bases, outs, runs, hits, and the next-batter decision once,
  including a third out or a run at home. Calls with other runners still in
  motion, force plays, and online games are not challenge eligible. Online tag
  replays retain the authoritative call.
- **Home run bounces use the visible park surfaces.** Shared descriptors now
  cover legacy buildings, roofs, scoreboards, boxcars, trees, and seating steps
  as well as the newer scenery. Rotated boxes, sloped roofs, trunks, canopies,
  and seating treads have matching physical shapes. Initial overlap is resolved
  without trapping an escaping ball. Exterior bounces do not change an already
  awarded home run or consume gameplay randomness.
- **Hard contact and extra bases depend more on the actual play.** Getting
  under a pitch loses exit speed instead of combining easy loft with full power.
  Squared contact and a well-timed power swing still reward the hitter. Running
  assistance takes clearer gap opportunities according to the runner's speed,
  the ball, and the defender's arrival; it does not award automatic doubles.

Controlled no-error gap checks cover Harbor, Fenway, and Shea, two runner speeds,
three launch angles, and four directions (72 contacts). They show fast runners
turning suitable gaps into doubles while slower runners hold first, and Fenway's
left-wall carom producing a single where the deeper right gap produces a double.
These are fielding/running checks, not estimates of ordinary game batting rates.

All **418 automated tests pass**. A sweep of **36 complete games across all nine
parks** finished with 3,298 pitches, 102 bunts, and 95 cutoff/relay sequences;
the longest live play was 12.833 seconds. The release checks include swept
tag ordering, same-fielder retags after leaving a base, slide momentum, both
directions of a review, third-out and home-runner score correction, replay
evidence, both renderer backends, and shared scenery geometry. Responsive browser
checks are separate from physical-phone GPU performance; no physical iPhone
frame-rate claim is made. The repository's
[3D performance guide](https://github.com/shnider42/daily_flyer/blob/master/docs/3d-game-performance.md)
describes that distinction and the render-budget checks.

## Version 0.11.2: rebuilding Shea’s shape

Shea now has one broad circular horseshoe, centered farther into the field,
in place of the pinched grandstand centered on home plate. Four deep seating
levels share that circle: orange field boxes, blue loge, green mezzanine and a
steep red upper deck. Continuous blue fascias, dark undersides, a high outer
shell, rim lights and staggered deck ends establish the stadium’s bowl. Detailed
quality adds seat-row lines, aisles and concrete ribs. Spectators and seat colors
follow the actual deck surfaces in both renderers and at every quality level.

The outfield wall now follows 96 short, continuous curved faces with rounded
shoulders and a smooth center-field cap. The existing 338 / 371 / 410 / 371 / 338
foot anchors and eight-foot wall remain. Rendering, warning track, field queries
and ball collisions all use that same outline. Generic outfield pavilions are
replaced by low service buildings and stepped bleachers; the apple and larger
scoreboard sit beyond the open outfield. A tan foul-territory apron connects the
field and lower bowl. The park overview approaches through the open end so the
entire horseshoe is visible on desktop and phone layouts. Playing cameras keep
their existing framing.

Geometry references include the official Mets’ [1976 seating plan, page 68](https://library.sfo2.cdn.digitaloceanspaces.com/publications/baseball/yearbooks/BNEWMMG-1976-new-york-mets-media-guide.pdf),
[Mets Heritage aerial](https://www.metsheritage.com/item/birdseye-view-of-gameday-at-shea/),
and [Jeffrey Hayes’ 2008 upper-deck panorama](https://commons.wikimedia.org/wiki/File:Shea_Stadium_(51069133137).jpg).
The older seating plan informs the bowl topology, not the later fence dimensions.
This remains a stylized playable interpretation, with Shea’s real open outfield.

Release checks: all 374 automated tests pass. A targeted sweep of 32 complete
Shea games finished across eight club pairings and four seeds: 1,615 pitches,
50 bunts, 16 cutoff catches and 15 relay throws. No continuous live play exceeded
14.72 seconds. Fence tests cover every curve joint and physical rebounds.
Browser checks cover desktop, portrait and landscape views in the compatibility
renderer; scene-graph tests cover 3D geometry, seats and quality transitions.
Physical phone GPU performance is not measured by those checks.

## Version 0.11: a deeper roster and a more complete baseball game

### Seven clubs and individual player identity

Four new original teams join Boston Harbor, Brooklyn Foundry and the Backyard Kids.
Every club has nine batting slots, three reserves and eight pitchers. The roster
now contains 140 named players, including 80 new players.

| Club | Playing identity | Uniform identity |
| --- | --- | --- |
| Queens Comets | Contact, speed, strong middle infield and better command | Blue caps, cream pinstripes and orange trim |
| Pittsburgh Rivets | Sure gloves, accurate throws and middle-order power | Black and gold shoulder trim |
| Bay City Seals | Fast runners, gap contact and outfield range; less home-run power | Cream with teal caps and orange chest bands |
| Austin Outlaws | Big swings and outfield arms; more demanding command and accuracy | Sand jerseys, plum caps and piping |

The original fictional clubs also gain more visible individuality: beards,
stubble, mustaches, eye black, braided hair, compression sleeves, high socks,
and four batting setups. Those setups converge on the same timed contact pose.
Equipment is batched into the existing animated joints; it adds no extra draw
calls to an otherwise equivalent player rig. Team wordmarks, surnames and visual
traits follow players through fielding, batting, substitutions and replays.
Browsing clubs evicts unused model templates instead of retaining all 140 players.

### Seventeen pitches and a rebuilt knuckleball

Four distinct pitch types extend the catalog:

- **Circle change:** slower arm-side fade and drop.
- **Knuckle curve:** a sharper spinning curve, separate from the low-spin knuckler.
- **Gyro slider:** compact sideways movement with late downward break.
- **Forkball:** slower and deeper downward movement than the splitter.

Power and Movement pitchers now carry five pitches. The flamethrower adds the
hard gyro slider; the southpaw adds the circle change. Desktop shortcuts support
1–5, and the mobile picker keeps each option on a 44-pixel tap target.

Knuckleballs no longer use a repeating sine wave. Six seeded irregular force
changes create a smooth path that can drift, reverse or stay comparatively quiet.
The pitch is generated once, so authority, prediction and snapshot restoration
see the same trajectory. Hangers have more spin and much less movement; better
knucklers visibly rotate slowly. Velocity varies more naturally. The CPU still
estimates from observed ball positions and commits without reading the hidden
endpoint or future force changes. Replay stores recorded positions and the seam
spin only. Pitch speeds, spin rates and movement strengths are game tuning.

### Running, throwing and cutoff play

Runners accelerate into a sustained sprint 14% faster than their former rated
pace, gather slightly around a bag and plant before reversing. Player speed
differences remain. The same movement model informs advancement, retreat,
tag-up, steal and hit-versus-error estimates.

Automatic runners keep their lead while reading airborne contact. They return
for reachable catches, but can break before the bounce when a descending ball
has no reachable air catch. Two-out running, force requirements, physical bag
touches, traffic separation and manual HOLD/RETURN keep their existing authority.
A brief commitment interval prevents automatic retreat decisions from oscillating.
Steal choices consider the runner, lead, delivery, catcher arm and score deficit.

Cutoff men line up toward the lead threat early in deep outfield plays. With only
the batter running, they prepare toward second. Relay selection weighs actual
throw hops, rolling friction, setup time and both legs; a strong arm can still
throw directly. An AI cutman reassesses the baserunner after the catch. Human
queued destinations remain authoritative. Infield decisions and bunt transfers
are quicker enough to preserve both successful bunts and defensive outs.

### Three detailed real-park interpretations

| Park | Main distance anchors | Distinctive features |
| --- | --- | --- |
| Old Shea Stadium | LF 338 / CF 410 / RF 338 ft | Four colored horseshoe decks, rim lights, orange foul poles, skyline scoreboard, apple and hat, bullpens, parking and airport backdrop |
| PNC Park | LF 325 / CF 399 / RF 320 ft; 410 ft notch | Yellow Clemente Bridge, riverwalk, Allegheny River, Pittsburgh skyline, limestone pavilions and 21 ft right-field wall |
| Oracle Park | LF 339 / CF 391 / RF 309 ft; 415 ft alley | Brick arcade, Portwalk, McCovey Cove, boats and kayaks, supported giant glove and bottle, bay bridge and waterfront buildings |

Distance markers, physical wall heights, live scoreboards, scenery and exterior
home-run collision targets use shared geometry. Large landmarks have matching
hitboxes, so home runs continue into the setting. Open outfields remain open,
with spectators confined to stands. Each venue retains its key landmarks at
Performance quality and adds detail at Balanced and Detailed. These are stylized
playable interpretations, not architectural surveys or complete ground-rule replicas.

Primary references: [PNC ground rules and dimensions](https://www.mlb.com/pirates/ballpark/ground-rules),
[Oracle ballpark guide](https://www.mlb.com/giants/ballpark/information/guide),
[Mets Shea history collection](https://www.metsheritage.com/collection/a-day-at-shea/),
and MLB's [knuckleball](https://www.mlb.com/glossary/pitch-types/knuckleball),
[knuckle curve](https://www.mlb.com/glossary/pitch-types/knuckle-curve), and
[forkball](https://www.mlb.com/glossary/pitch-types/forkball) glossary entries.
Historical Shea distance anchors are cross-checked in the sources documented in
parks.mjs. The existing Fenway, Wrigley, Harbor, Maple, Railway and Schoolyard
venues, opacity sliders, replays, home-run celebrations and online rooms remain
part of the same game.

Validation covers complete club catalogs, pitch handedness, knuckleball continuity
and determinism, runner decisions, cutoffs, real HTTP room creation/reconnection,
new park hitboxes, board orientation and finite rendering geometry. The expanded
full-game sweep uses all nine parks, eight club pairings, four seeds, all eight
pitcher profiles and all three difficulty levels. check-layout.html includes
visible five-pitch and knuckleball fixtures for checking the actual game controls
at phone, landscape and desktop sizes.

Release checks: all 369 automated tests pass. All 288 full simulated games
finished, spanning 14,942 pitches, 494 bunts, 128 cutoff catches and 123 relay
throws. The longest continuous live play was 14.72 seconds. Browser checks
covered the actual five-pitch controls at 375×667, 430×932 and 932×430, forkball
and knuckleball deliveries, new club rosters, and all three new park scenes.
The cloud browser used the compatibility renderer; automated scene-graph checks
cover the 3D models, instance geometry, orientation, batching and disposal.
Physical iPhone GPU performance still needs playtesting on the device.

The 0.11.1 release also fixes stadium scoreboard caching when changing clubs
at an unchanged score. Both renderers refresh the team abbreviations, then
resume reusing the unchanged board and stadium background.

## Version 0.10: fuller parks and a clearer running view

All six venues now have a shared scenery design used by the 3D and compatibility
pictures. Fenway adds Monster-deck steelwork, city storefronts, roof details, and
concourse stalls. Wrigley adds a scoreboard crown and clock, pennants, a red
marquee, rooftop terraces, and a surrounding low-rise residential block. Harbor
opens onto water, ferry docks, cranes, and a cable-supported bridge. Maple has
pitched-roof homes, porches, hedged gardens, paths and driveways, a tree line,
treehouse, picnic tables, and a tire swing. Railway Sandlot adds gravel and
loading yards, detailed boxcars, a water tower, and a distant steel rail bridge.
Schoolyard adds campus walks, paved playground space, court markings, a clock,
a mural, playground equipment, and neighborhood greenery. These are stylized
park interpretations. Shared dimensions, fences, and home-run collision volumes
retain their existing gameplay geometry.

Open **Graphics** from the home screen, or **Picture & running visibility** from
the pause menu. Three native sliders apply immediately and save on the device:

- **Graphics quality:** Performance, Balanced / auto, and Detailed. Identity
  landmarks remain at every level; scenery density and picture resolution vary.
- **Running panel:** 0–100% background opacity, starting at 20%. This affects the
  live running controls and pre-pitch runner panel. Text, base labels, focus
  outlines, selected destinations, and button hit areas remain readable.
- **Runner visibility:** 10–100%, starting at 25%. Actual baserunners are
  see-through, including during replays; batters, defenders, and celebrations
  keep their normal appearance. The ball stays fully visible.

The 3D scenery is batched by detail level, and changing the slider reuses its
buffers. Runner materials are isolated per live model and reused; 100% restores
original materials. The compatibility renderer composites each translucent
runner once onto a reusable cropped layer, avoiding opacity accumulation from
stacked body parts. Its stationary background remains cached. Settings stay
local and do not alter scores, RNG, runner commands, or online authority.

All 337 automated checks pass for this release. Regression coverage includes
both menu-loading paths, material isolation and resource disposal, all six park
quality tiers, shared collider alignment, immutable scenery budgets, and
saved-value normalization. Browser checks confirmed saved sliders survive a
reload, all settings fit a 375 × 667 viewport, and an actual two-seat private
match keeps the graphics panel open during an online pause and closes it safely
when the other player leaves. Browser QA uses the actual game and responsive
iframe sizes; cloud WebGL is unavailable, so image
checks cover the compatibility picture, while 3D scene/material behavior is
covered by automated tests. Physical iPhone/Safari GPU performance is not
measured by these checks.

Developer visual checks: **check-parks.html** supplies unobstructed park,
paused-fielding, and paused-batting views using the real renderers, three sample
baserunners, opacity/quality controls, and four canvas sizes. **check-layout.html**
checks the actual game UI at phone, landscape, and desktop viewports.

## Version 0.9.1: opening-menu crash fix

The WebGL renderer now represents an absent celebration as `null` while the
menu is open. In 0.9.0 it used `false`, which did not short-circuit the optional
access to the celebration's actor list. The first menu frame could therefore
throw and show **The field couldn't open** before a game started. The same
failure could occur when returning to the menu after a celebration.

Renderer regressions cover initial menus with and without game state, active
celebrations, and returning to the menu with already-created celebration models.
These exercise the actual 3D render method and scene graph while stubbing the
GPU draw; the earlier compatibility-browser checks did not exercise this path.
The release also updates the asset versions so a reload requests the fixed code.
Both new regressions failed on 0.9.0 and pass with the correction; all 318
automated checks pass for 0.9.1.

## Version 0.9: players, animation, replays, and home runs

This is the second combined patch in the three-release sequence: priorities 3
and 4. The gameplay changes from 0.8.1 remain in place.

Players have tapered jerseys and limbs, shaped faces and jaws, curved cap bills,
helmet flaps, smaller facial features, rounded cleats, and articulated gloves.
Stable facial differences, uniform names and numbers, Backyard accessories, and
Kenny's seated rig retain each player's identity. The compatibility picture uses
the same proportions and poses. Running strides respond to actual movement
speed; batting includes weight transfer and recovery; fielders gather, transfer,
throw, and recover; feet-first slides ease into their extended pose. Both-handed
pitch releases and bunt grips still meet their simulated targets.

Meaningful completed plays offer **REPLAY**. **Broadcast**, **Ball cam**, and
**Field angle** show the same recorded play; use the timeline, **PLAY/PAUSE**,
and **½× / 1× / 2×** speed controls, then **BACK TO GAME**. Playback is detached
from scoring, input, RNG, and event audio. One local clip is retained, with a
bounded 20 Hz recording buffer. Online authority continues receiving updates;
the replay closes if the match advances to another play.

A legal home run scores once when it clears the fence. The ball then continues
with gravity and drag, rebounds off shared visible exterior roofs, signs,
terraces, and tree canopies, and rolls or settles on the ground or a roof.
Returning caroms can strike the fence from outside. These objects use the same
positions and dimensions in physics and both pictures. The post-fence flight
has a 12-second simulation limit, and **SKIP** immediately returns to the result
controls. **NEXT** starts the next play and clears the old ball.

Exhibition home runs finish with one of three short celebrations: salute, point,
or a teammate greeting. A brief automatic replay follows and ends within eight
active wall-clock seconds unless the player takes over its controls. Batting
practice keeps the full flight and carry-distance record, without celebrations
or automatic home-run replays. Future modes must explicitly qualify for
celebrations; adding derby itself belongs to the next patch.

The final paired patch, priorities 5 and 6, remains expanded mound showdowns,
manager arguments and ejections, and the additional practice/derby modes.

## Version 0.8.1: defensive decisions, pitch movement, bunts, and running controls

This is the first combined gameplay patch in the planned three-release sequence.

Defenders read the ball's projected path, including ground hops and wall caroms,
and move toward a reachable interception. One player takes responsibility for the
ball; the others receive separate backup, cutoff, base-coverage, and support
assignments. A short reaction delay gives fielders time to read the ball, and
stable ownership keeps assignments from oscillating between players. Movement
stays bounded by each player's running speed.

Deep outfield throws can use a physical cutoff: outfielder to relay player, then
relay player to the selected bag. Each leg still needs a real throw, reception,
and transfer. The final destination remains the base chosen by the player.
Arm strength, accuracy, hops, errors, actual base contact, and force/tag rules
continue to apply. Choosing another bag during the first leg redirects the
cutman's next throw; it does not change the airborne ball's current destination.

Pitch movement now matches the batter's view: a right-hander's slider, sweeper,
and curve move toward screen-right; two-seamers and sinkers tail screen-left.
Left-handers mirror that movement. Individual pitchers and delivery slots vary
the amount of lateral movement and drop without reversing a pitch family. The
marker remains the initial aim line, and CPU hitters still judge visible flight.

Bunts have a wider timing window and separate directional placement from contact
location, making a well-timed attempt more useful. Location and execution still
matter: misses, fouls, popups, and two-strike foul-bunt strikeouts remain possible.
CPU batters can choose a situational sacrifice bunt.

During live play, select a runner and tap **1ST**, **2ND**, **3RD**, or **HOME** on
the running diamond to choose that runner's destination. The card shows who is
selected, their current movement, and their destination. **HOLD** and **RETURN**
remain separate actions; occupied bases, forces, and required retouching explain
when a command is unavailable. The same commands serve solo and private 1v1.

The player models, animation, replay, and home-run presentation follow-up is
included in 0.9 above.

## Version 0.8: fielding, runners, pitch reads, and player identity

The defensive simulation now distinguishes a ball reaching a base from a fielder
receiving it and touching the bag. Force plays require possession and a foot at
the base; plays without a force require a physical tag. Forces are recalculated
after outs, and third-out force plays remain different from time plays.

Every player has independent arm strength, throwing accuracy, glove work, and
running speed. Long throws use gravity and lose energy on each bounce. A weak
outfield arm may need several hops where a strong arm carries the ball. Small,
seeded execution errors depend on difficulty of the pickup/receive, running and
transfer pressure, accuracy, and glove skill. A bobble delays possession and an
offline throw can pull a receiver away from the base. Errors appear in the final
line score. Outcomes use the same authoritative simulation in solo and 1v1.

Runners distinguish batted fly balls from defensive throws, physically retouch
on catches, respect occupied bases and runner order, and take a head start with
two outs. Assisted running judges visible ball position, defender possession,
runner speed, and estimated defensive arrival. It takes clear extra bases and
can retreat when an unforced attempt becomes unsafe. **HOLD** and **RETURN**
remain explicit player instructions. Infielders begin covering a visible steal
during the delivery rather than waiting until the catcher has the ball.

### Aim line and CPU hitting

The pitching marker is the initial **aim line**, before pitch movement. Curves
and splitters drop below it; sliders and sweepers finish to its side. Left-handed
pitchers reverse lateral break. Aim higher or to the opposite side to compensate.
Release timing, pitcher command, fatigue, and knuckleball flutter add bounded
uncertainty. Good releases still have a small execution margin.

CPU hitters observe successive rendered ball positions. They estimate arrival
and location, commit before the plate, and cannot adjust after commitment. Their
read does not use the pitch's final target, type, exact contact time, hanging
flag, or flutter parameters. Late break can defeat the initial read, and a prior
visible speed influences their timing on the next pitch. Contact uses the same
difficulty-dependent windows as a human batter. A stronger difficulty improves
reading precision; it does not reveal the destination.

### Clubs and character graphics

Choose **YOUR CLUB** and **OPPONENT CLUB** on the home screen. The original Boston
Harbor and Brooklyn Foundry remain, and **Backyard Kids** adds a fan-made playable
roster: Pete Wheeler, Stephanie Morgan, Pablo Sanchez, Kiesha Phillips, Achmed
Khan, Mikey Thomas, Tony Delvecchio, Ernie Steele, and Annie Frazier, with reserves
and an eight-player pitching staff. Kenny Kawaguchi has a seated delivery and
wheelchair representation. The room creator and guest bring their selected
clubs; park and roster choices survive reconnects.

The roster screen preserves the original 1997 **1–4 baseball** batting, running,
pitching, and fielding categories. Pocket Baseball's contact/power multipliers,
metres-per-second speed, arm/accuracy/glove values, command/endurance, positions,
jersey numbers, handedness, and pitch repertoires are gameplay adaptations. These
are not official professional statistics or an exact recreation of the original
engine. Card and hidden-rating transcriptions are documented in `rosters.mjs`:
[1997 cards](https://thegamehaus.com/gaming/all-backyard-baseball-1997-players-stats-steam-edition/2024/10/09/)
and [reported hidden ratings](https://thegamehaus.com/sports/all-backyard-baseball-1997-players-secret-stats/2024/10/10/).
The numeric sources are secondary transcriptions, not verified original source
code. The [publisher's original roster description](https://www.backyardsports.com/games/baseball97)
provides the character reference.

Both WebGL and compatibility rendering use player-specific body proportions,
skin, hair, caps, shirts, and character details. Pickup, bobble, receiving, tagging,
throwing, running, and seated movement have distinct poses. Player rigs are
prepared for the selected clubs before play and reused during live frames.

### Four additional parks

| Park | Character and playing difference |
| --- | --- |
| Wrigley-inspired | Ivy/brick, rooftop seats, center scoreboard; 355/368/400/368/353 ft anchors. |
| Maple Yard | Houses, clothesline, shed, wooden fences; especially short right field. |
| Railway Sandlot | Freight cars, warehouse, dusty outfield; a deep left-center pocket. |
| Schoolyard Commons | School, basketball court, playground; a tall brick left wall and angled right side. |

Fenway-inspired and Harbor Field remain selectable, making six parks. The same
wall segments and heights drive both renderers and ball collisions. Wrigley's
published distances come from the [Cubs' history page](https://www.mlb.com/cubs/ballpark/information/history);
marker angles and wall height are gameplay approximations. Neighborhood fields
are original designs. Special lodged-in-ivy rules are not simulated; the ivy
surface behaves as a playable wall.

## Play

Serve `public/` with any static HTTP host. For local development:

```sh
node games/pocket-baseball/server.mjs
```

Open `http://localhost:4173`. The default is a three-inning exhibition, with the
human playing the visiting team. Six- and nine-inning games and batting practice
are also available. Tied games continue into extra innings. Baserunning practice
starts with runners on first and third so leads, steals and tag-ups are available
immediately. Choose **Play a friend** for an online match.

| Action | Touch | Keyboard |
| --- | --- | --- |
| Aim bat / locate pitch | Left pad | Arrows or WASD |
| Contact swing | SWING | Space |
| Power swing | POWER | Shift |
| Bunt | BUNT | F |
| Choose pitch | Current pitcher's repertoire buttons | 1–5 |
| Select a pitchout | PITCHOUT in pitching tactics | O |
| Position the defense | Defensive alignment selector before pitching | Mouse / touch |
| Pitch meter | Tap PITCH, then RELEASE in gold | Space twice |
| Throw / queue a throw | 1ST, 2ND, 3RD, HOME diamond | 1–4 (4 is home) |
| Set the selected runner's destination | 1ST / 2ND / 3RD / HOME running diamond | 1–4 |
| Add the next base to the selected runner's route | Tap the desired destination | E / Space |
| Hold at next reachable bag | HOLD | Q |
| Return to last touched bag | RETURN | B |
| Select another runner | Runner chips | R |
| Extend / shorten a lead | LEAD + / BACK before the delivery | X / Z |
| Queue or cancel a steal | STEAL before the windup; send during delivery | C |
| Pick off a runner | Base buttons in HOLD THE RUNNERS | Touch or mouse |
| Tag up after a fly catch | Tap the destination; the runner retouches first | 1–4 or E / Space |
| Next pitch / change sides | Result card button | Enter / Space |
| Jab in a mound showdown | JAB | A / Space |
| Guard / dodge in a showdown | GUARD / DODGE | S / D |
| Pause | Pause button | Escape |

Rookie, Club and Pro change timing forgiveness and CPU skill. Simple, Moderate
and Expert change guidance only. These settings are intentionally independent.
Simple shows a timing cue and strike zone; Moderate removes the timing cue;
Expert minimizes explanatory overlays.

### Phone controls and field visibility

The compact phone layout keeps a short score/count/base strip at the top and
the main controls in the lower corners. **Pause** is the only always-visible
utility button; sound, roster changes and the field guide are available there.
Player details and repeated instruction panels clear during the delivery and
live play so the pitcher, ball and strike zone remain visible.

With runners aboard, the compact runner control opens lead and runner-selection
options when needed. **STEAL** stays directly accessible for the selected runner,
including during the delivery. The same control cancels a queued steal while
that cancellation is legal. The expanded card retains all pickoff and lead
choices.

When pitching, tap the current pitch name to open the repertoire. **TACTICS**
opens positioning and pitchout options. Only one secondary panel is open at a
time; choosing a pitch, starting the meter, or beginning a delivery clears the
relevant panel. The pitch meter appears while setting the release. BUNT, POWER,
and SWING remain direct actions, with no extra menu step to hit the ball.

Live running and throwing keep their destination controls along the bottom.
Small portrait and landscape layouts use the same commands and timing. The
full desktop layout remains available on larger screens. The developer layout
preview includes tall, shorter-height, small-phone and landscape viewports;
these verify layout rather than emulating mobile hardware or browser performance.

## Ballparks

The **Ballpark** selector changes the menu preview and the actual field in
exhibitions, both practice modes, and private 1v1. **Fenway Park** is the
default. **Harbor Field** retains the original park. The room creator chooses
the park for both online players, and reconnecting restores that same field.

The Fenway-inspired field uses the Red Sox's published distance markers:

| Landmark | Distance from home |
| --- | --- |
| Left-field line | 310 ft |
| Left-center | 379 ft |
| Center | 390 ft |
| Deep-center triangle | 420 ft |
| Deep right | 380 ft |
| Right-field line | 302 ft |

The straight left-field wall is 37 ft 2 in high, with a manual-scoreboard style
face and seats above it. Center-field walls reach 17 ft; the bullpen fence is
5 ft and the short right-field section is 3 ft. The outfield is asymmetric and
has actual corners, including the deep-center triangle. The outline between
the published markers is a playable approximation, not a surveyed reproduction
of Fenway Park. The fictional clubs and original game branding remain.

`public/parks.mjs` is the common source for field dimensions, wall segments,
and heights. Both renderers and the authoritative simulation use it. A drive
below the Monster's top rebounds into play; a ball must clear the local wall
height to become a home run. Wall rebounds use the struck wall's direction,
including at the angled center-field boundary. Fielders stay inside the chosen
park's boundary. Park selection does not change batting timing or contact power.
Fair balls that bounce over a low fence receive a ground-rule double, with
runners awarded two bases from their original positions. An airborne carom
from above a lower wall can clear that lower wall for a home run; an escape
after striking a lower wall and clearing a higher one receives two bases.

Dimension references: [Red Sox facts and figures](https://www.mlb.com/redsox/ballpark/facts-figures),
[Fenway information guide](https://www.mlb.com/redsox/ballpark/information/guide),
and [Fenway tours](https://www.mlb.com/redsox/ballpark/tours) for the more precise
37 ft 2 in Monster height. Boundary awards follow the relevant
[MLB ground rules](https://www.mlb.com/official-information/umpires/ground-rules).

## Pitchers and pitch balance

Choose **Your pitcher** and **Opponent** before an exhibition. Batting practice
uses the chosen opponent. Both clubs now have named nine-player batting orders, three reserves,
and eight-pitcher staffs. These are original fictional players with deliberately
balanced ratings, not current MLB rosters or measured professional pitching data.

| Profile | Repertoire | Tradeoff |
| --- | --- | --- |
| Balanced | Four-seam, changeup, curveball, slider | Original familiar mix and dependable command |
| Power | Four-seam, slider, cutter, splitter | Higher velocity with less forgiving command |
| Movement | Sinker, changeup, curveball, cutter | More movement and changes of shape |
| Knuckleball | Knuckleball, four-seam, changeup | Three pitches, an approximately 82 mph fastball, and imperfect knuckleball command |
| 104 mph | Four-seam, slider, splitter | A fresh, well-released fastball can reach 104 mph; weaker command and short relief stamina |
| Southpaw | Four-seam, two-seam, sweeper, changeup | Left-handed release with a high leg kick |
| Sidearm | Two-seam, slider, slurve, changeup | Lower arm slot and a different approach angle |
| Finesse | Eephus, screwball, curveball, four-seam | Left-handed submarine delivery; changing speeds instead of overpowering hitters |

Knuckleball flutter is generated once from the seeded pitch state. Rendering
does not invent movement or consume random values. Even a well-executed knuckler
has some control uncertainty; poor releases make a flat, hanging pitch more
likely. The hanging state is not announced before the batter must decide.
Sinkers, cutters and splitters have different speeds, break directions and late
movement, rather than being renamed copies of the original pitches.

The familiar batting timing and aiming controls remain. Individual batting
ratings apply modest contact and power differences, and runner speed follows the
player. Early/late pull direction mirrors for left-handed batters. Switch hitters
take the opposite side against the current pitcher's throwing hand.

## Rosters and pitching changes

Open **Rosters** from the home screen or the team control during a game to inspect
either club's batting order and bullpen. Each player has a name, jersey number,
position and batting/throwing hand. The bullpen shows pitch selection, delivery,
pitch count and remaining energy. Starting pitcher choices are saved; each fresh
game begins with a rested staff.

Pitching changes are available at a dead ball: before a delivery, on the result
card, or between halves. The replacement keeps the current count, outs, runners
and score. A removed pitcher cannot return. You can also prepare your own next
inning's pitcher while your team is batting. There is no warm-up delay or
three-batter minimum in this arcade implementation. Opening the roster calls time;
closing it only resumes a pause that the roster itself requested.

Pitch counts reduce energy, then velocity and command. The CPU also uses its
bullpen as a pitcher tires. Batting practice keeps the opponent fresh so it
remains useful for learning a specific repertoire. The 104 mph specialists
are **Jace Navarro** for Boston, **Troy Vance** for Brooklyn, and the adapted
**Ronny Dobbs** profile for Backyard Kids. The top velocity
is a ceiling, not a promise for every release.

Six deliveries have different poses, release heights and windup lengths:
classic windup, high leg kick, compact stretch, sidearm, submarine and seated. A lefty
mirrors the throwing arm, glove, release position and lateral pitch movement.
The ball leaves the rendered throwing hand at the simulated release time.

## Hit by pitch

Pitch location now reaches the batter's box, so an inside miss can hit the batter.
The engine checks the ball's swept path against the batter's body on either side
of the plate, including at 104 mph. The batter recoils and the ball becomes dead.
An awarded hit-by-pitch sends the batter to first, advances only forced runners,
and can force in a run or end a walkoff. It does not add a hit.

A swing or a strike takes precedence over an award. Even in that case the body
contact stops a concurrent steal, rather than letting a dead ball become a live
catcher's throw. The bounded input allowance remains open for valid delayed swing
messages before the final call. Injuries are not simulated; ejections now follow
a mound showdown as described below.
Rule reference: [MLB hit-by-pitch glossary](https://www.mlb.com/glossary/standard-stats/hit-by-pitch).

## Mound showdowns

After two awarded hit-by-pitches against the same club, the hit batter can choose
**TAKE FIRST** or **CHARGE THE MOUND** on the result card. A first HBP raises a
warning. The count is per club, across pitchers, and resets when that club charges;
accepting the base keeps the next incident eligible. CPU hitters can also charge.
There are no offers during ordinary batting practice, after a game-winning award,
or when either club cannot supply the necessary replacement.

Charging drops the bat and moves the batter to the mound. The short minigame uses
**JAB (A/Space), GUARD (S), and DODGE (D)**. A jab has a visible 0.42-second windup;
all moves have recovery periods and spend energy. Guard absorbs most of a jab,
dodge avoids it, and a successful defense opens a stronger counter. Energy
recovers while the game runs. The fight ends after ten seconds or an earlier
stoppage, then the umpire separates the players.

Both participants are ejected, regardless of the fight winner. An available
reserve takes the hitter's batting slot, fielding position, and place on base;
an available reliever takes the mound. The HBP award, count, outs, runners, and
score stand. Winning the fight grants no baseball score bonus. This is an arcade
rule, not a recreation of professional disciplinary procedures.

**Mound showdown** on the home screen opens a repeatable practice drill at the
charge/take-first choice. Each attempt restores the selected starters and reserves.
In 1v1, the server owns actions, impact timing, energy, and ejections. Only the
hit batting side can choose to charge. Pauses and disconnects freeze the fight;
a reconnect restores the same participants and pending actions. Prediction may
advance the presentation clock but cannot invent damage or roster changes.

## Animation and ballpark sound

Both the WebGL and compatibility pictures share the same animation poses and
release points. Batters now load their legs, transfer weight, and follow through;
pitchers plant and recover; runners counter-rotate their shoulders; catchers rise
for the play. The mound sequence uses its own tracking camera, guard/dodge/jab
poses, recoil, dust, and approaching officials. The bat, live ball, and batting
reticles are hidden during a fight.

Ballpark audio uses layered bat cracks, glove pops, pitch and throw air, dirt
footsteps and slides, bounces, wall impacts, a quiet crowd bed, cheers, organ
phrases, and separate fight/umpire sounds. Cached noise buffers and short-lived
audio nodes keep the effects inexpensive. A limiter controls peaks. Sound starts
only after a gesture, and mute/pause/menu transitions clear pending sounds.

Spoken commentary and play-by-play captions have been removed. The client no
longer loads a commentary controller, schedules speech, or renders a radio
caption panel. Previous commentary preferences cannot enable them again. Score,
count, pitch results and control guidance remain part of the game interface.

## Small ball and defensive positioning

**Bunting:** tap **BUNT / F** as the ball reaches the plate. A squared bat has a
wider timing window than a full swing and deadens the ball for a short play in
the infield. Horizontal aim angles the bunt toward a baseline; it no longer
means trying to meet the pitch on that side of the strike zone. Vertical aim,
pitch location, and timing still matter. A poor attempt can miss, go foul or pop
up. A foul bunt with two strikes is a strikeout. Contact and power swings retain
their previous timing and ball-flight behavior.

A bunt stays live: runners and fielders must reach their destinations, and the
defense chooses its throw. With fewer than two outs, runners on first or second
automatically try one base once the bunt is on the ground. A runner on third
holds unless you send them; use the existing runner controls for a squeeze. Neither advancing the runner nor reaching first is
guaranteed. **Baserunning practice** starts with runners on first and third so
these decisions can be tried without waiting for runners to get aboard.

**Pitchouts:** before the delivery, choose **PITCHOUT / O** and use the usual
pitch meter. Every pitcher can throw one without changing their normal
repertoire. The ball goes well outside, away from the batter; taking it adds a
ball to the count and can produce a walk. If a runner goes, the catcher receives
a faster transfer into the throw. The defense still chooses a base and the ball
and runner still race physically. Pitchouts do not grant automatic outs.

**Defensive positioning:** choose an alignment before pitching. The selection
physically changes fielder starting locations and stays with that club until it
is changed. It cannot be changed during a delivery or a live play.

| Alignment | Purpose | Tradeoff |
| --- | --- | --- |
| Normal | Balanced starting positions | No special coverage advantage |
| Double play | Bring the middle infield closer to second | Less coverage toward the corners and through the holes |
| Infield in | Shorten a play at home and close on soft infield contact | Ground balls have more room to get through |
| Deep | Give the outfield a head start on long drives | More room for short hits to land |

These are tactical choices within the assisted fielding system. They do not
replace physical pickups, throws, force plays, tags, or the runner controls.
In 1v1 the server validates both the defending side and the current play; a
reconnect restores the chosen positioning. Bunts use the existing bounded swing
timing allowance, and immediate local animation cannot decide an outcome.

## Decisions while the ball is in play

**Running:** the batter initially heads for first. Select a named runner, then
tap the destination on the diamond. For example, tap **2ND** while the batter is
still heading toward first to try for a double, or **HOME** to request the whole
route. The runner must physically touch each intermediate bag. The moving marker,
route, and highlighted destination show the current instruction. **HOLD** stops
at the next reachable bag, and **RETURN** goes back to the last touched bag when
legal. Occupied bases and forces disable illegal destinations and explain why.
For a caught fly, a destination beyond the original bag queues a tag-up after
physically retouching. Running past first remains a risk: throws, tags, and
runner travel are resolved in the same simulation.

**Defense:** fielders move to the ball automatically. Choose any of the four
bases while they are gathering it. The choice queues a physical throw; selecting
another base while the ball is already traveling queues the following throw.
It never changes a ball's destination in midair. Long throws beyond an
outfielder's carry can use a cutoff player before reaching the chosen base.
Simple guidance suggests a play without overriding the player's choice. Forces
require the appropriate runner to be forced; other outs require a tag. A follow-up
throw can produce another out when the timing allows it.

**Leads and steals:** the ON BASE card selects a runner and shows their lead.
LEAD + and BACK move between on-base, normal and aggressive leads. These are
physical offsets of zero, 2.4 or 4.8 metres. A longer lead helps the runner's jump
but increases both the distance and automatic reaction time needed to return.
STEAL queues a jump on the delivery; a second press before the windup cancels it.
The runner can also be sent during the delivery. Slow pitches provide more
running time. A lead runner must be going before a trailing runner can steal
into their occupied bag. The catcher then uses the same physical throw and tag
system as other fielding plays. A steal does not create a hit or consume the
batter. With runners aboard, the CPU leaves four seconds to make a choice before
pitching; the original empty-base pace is preserved.

**Pickoffs:** choose an occupied base before delivering a pitch. The pitcher
throws over, the receiver covers the bag, and the runner returns physically.
RETURN can react faster than the automatic return from an aggressive lead. An
explicit arcade rule allows **two pickoff attempts per batter**. This is not an
implementation of professional disengagement/balk rules.

**Tag-ups:** catching a fly or foul fly records the batter's out and keeps the
play live for the remaining runners. A runner who left the bag returns to touch
it after the catch. Tap a destination to queue an advance after that retouch;
a runner who has already retouched can head straight toward the selected bag.
The defense can double off an early runner
at the original base. Legal scoring fly outs produce sacrifice-fly results.
Third-out catches cancel the run; third-out retouch/tag plays use the appropriate
time of the home crossing.

## Private 1v1

Choose your pitcher, then **Play a friend**. The creator shares a six-character
room code and plays their selected visiting club; the guest brings their own club
and pitcher as the home team. The creator's innings and difficulty apply to both teams.
Each player can retain their preferred presentation guidance. Both press READY
to start and acknowledge the result/half-inning card before the next play.

The server owns the simulation, score, bases, counts, catches and calls. Either
player can call time. A manual pause must be cleared by the player who called
it; a disconnected player gets 120 seconds to reconnect to the same seat.
**Rejoin your match** recovers the saved seat after a refresh in the same tab.
Leaving explicitly ends the room. Rooms are temporary and do not survive server
restarts. There are no accounts, public room directory or matchmaking.

Pitching staffs, pitch counts and substitutions also belong to the server.
Managers can change only their own pitchers, including during their own time-out;
the change does not clear either player's pause. Pitch and play identifiers reject
stale changes, and reconnecting restores the current pitcher and used bullpen.

The browser previews the swing immediately and extrapolates movement briefly.
Official contact and scoring wait for the server. The transport validates room
generation, side, pitch identity and monotonically increasing action sequence;
identical retries do not repeat an action. Connection timing is measured by a
server challenge, with accepted swing rewind bounded to at most 200 ms.
Inputs outside the connection window are rejected rather than moving a past
pitch into a later play. This is a casual private-room implementation, not an
anti-cheat competitive service: clients receive reproducible pitch trajectories
and submit their release-meter quality.

## Implemented baseball

- Balls, strikes, swings and misses, takes, two-strike fouls, strikeouts, walks and hit-by-pitches.
- Forced walk advancement, hits, base occupancy, runs, outs, lineup rotation,
  half innings, skipped final home halves, walkoffs and extra innings.
- Thirteen pitch types across eight distinct repertoires. Pitch-meter execution
  affects location and effectiveness, including knuckleball control and hang risk.
- Named lineups and bullpens, left/right/switch batting, left/right pitching,
  six deliveries, pitcher fatigue, CPU pitching changes and a 104 mph specialist.
- Contact, power and bunt attempts, timing-dependent spray, spatial bat aim, grounders,
  line drives, fly balls, physical catches, ground pickups, throws to every base,
  wall rebounds, and fair home runs.
- Articulated player rigs, coordinated deliveries and throwing motions, runner
  movement and slides, broadcast camera transitions, a physical park
  scoreboard, pitch/contact feedback, bat/glove/crowd sounds and organ accents.
- Physical lead-offs, queued steals, catcher throws, bounded pickoff attempts,
  tag-up retouching, doubling off, sacrifice flies and a baserunning practice mode.
- Tactical pitchouts and physical normal, double-play, infield-in and deep
  defensive positioning; two-strike foul bunts and live bunt fielding.
- Private authoritative two-player rooms, shared readiness and pauses, bounded
  swing compensation, and temporary same-tab rejoin.

### Current limits

Field movement remains assisted; baserunning destinations and throw choices are
player decisions. It does not yet implement pinch hitters, defensive substitutions, balks,
dropped-third-strike advances, infield fly, or a complete appeal
system. Ball four awards mandatory walk advancement and ends a concurrent steal;
optional further advances on a live walk are not simulated. Tag-up controls
automatically enforce retouching instead of allowing intentional missed-base
appeals. This remains an arcade game rather than a full professional rules
simulator. Harbor and Foundry use original fictional players; Backyard Kids uses
recognizable game characters with the adaptations described above.

Pitch speed labels describe the pitch profiles; visible pitch flight is slowed
for readable arcade timing. Ball size is modestly exaggerated for phone screens.
Neither presentation choice changes the simulation's collision radius.

## Engine and rendering

`public/engine.mjs` is a headless, seeded, fixed-step 120 Hz simulation. It has no
DOM, audio, rendering or networking dependency. The client issues commands;
rules own the outcomes. `snapshot()` / `restore()` preserve simulation, random
state and clock remainder. Events drive presentation without feeding it back
into physics.

`public/renderer.mjs` uses the vendored Three r160 runtime already used by DFE
Skyward. The same fence-radius function drives the park and collisions. Ball
presentation interpolates prior/current positions, while swept collision and
analytic pitch timing avoid fast-ball tunneling. Fixed field textures, shared
geometry, an instanced crowd, cached scoreboard textures, capped device pixel
ratio and adaptive resolution keep GPU work bounded. The drawing buffer is only
resized when dimensions or pixel ratio actually change.

Player detail is grouped into joint meshes to keep draw calls bounded. The
strike zone uses quieter thirds and clearer corner markers. A pitch-location
mark appears only after the pitch resolves; it does not reveal the target or
announce ball/strike while the ball is in flight.

The version 0.3 park adds dugout benches, rails and coolers, brickwork, a backstop,
grandstand entrances, a batter's eye, lit skyline windows, flags and stadium-light
glow. Architecture is batched and repeated seats, crowd heads and windows are
instanced. Player silhouettes and shading are more rounded, with uniform detail,
glove lacing, lead-off stances, receiving poses and eased animation recovery.
Small slide/run dust effects use fixed presentation-only pools. Both renderers
share the same motion sampler and preserve the pitch sightline.

When hardware graphics are unavailable, the client replaces the drawing canvas
and uses `fallback-renderer.mjs`: a perspective Canvas renderer of the same world
coordinates. It keeps the game playable with simpler geometry and shading.
`?software=1` selects this path explicitly. The condensed display font is a local
Latin subset of Open Sans Condensed Bold; its Apache 2.0 license is included.

### Rendering stability and build identification (0.6.1)

The home-screen footer shows the loaded build. Pause shows the build, **3D** or
**Compatibility picture**, and the drawing resolution. The optional **Show frame
rate during play** checkbox adds a small readout; it is off by default. The pause
report measures actual animation-frame intervals over the most recent 180 active
frames, including the longest interval and frames over 50 ms. Measurements stay
in the browser; no performance telemetry is transmitted. New matches reset the
window, and time spent hidden or paused is excluded.

Player geometry, jersey textures and shader programs are prepared while the
loading screen is present. At-bat handedness changes, new runners and defensive
club changes reuse that prepared geometry. Static park transforms are frozen.
Neither renderer reads layout dimensions on every paint; resize events and
ResizeObserver cover actual viewport changes. Automatic 3D quality limits the
total drawing pixels as well as pixel ratio, and waits until a dead ball or pause
to apply adaptive resolution changes. Sharp remains available in Picture.

The compatibility renderer reuses the stadium background when the camera and
scoreboard are unchanged, invalidates it when the camera/park/score/size changes,
and culls off-screen scoreboard textures. Players, the ball and live camera
tracking continue updating each frame. Score/roster HUD labels refresh at 15 Hz
or immediately on a phase/input change; pitch timing, swing availability, aim and
fight defense cues retain the display update rate. Crowd gain automation updates
at 10 Hz with immediate phase/mute/pause changes.

The build check runs at startup and on return/pause, at most once per minute. A
newer release exposes a manual reload link on the home screen; it never reloads
an active game automatically. Versioned modules avoid reusing the previous
release's application files. Startup module errors expose a reload prompt instead
of leaving the field-loading screen indefinitely.

Phone input follows the corrected DFE touch behavior: distinct pointer ownership
for aiming/actions, swing registration on pointerdown, independent cancellation,
safe-area layout, and no pause from ordinary foreground Safari focus churn.
Actual visibility loss pauses play. Audio starts only after user interaction.

Local solo play accepts at most 100 ms of input delay and rejects out-of-window
timestamps. Input timestamps account for the rendered interpolation delay.
Online uses the separately bounded server-measured connection budget described
above. High latency still matters; compensation does not make a slow connection
equivalent to a local game.

## Online architecture

The headless engine, command entry point, stable pitch identity, seeded pitch
parameters, event stream and serializable snapshots form the reusable boundary.
`multiplayer.mjs` provides the in-memory room authority. `server.mjs` serves the
API and static files using Node's built-in HTTP server. `public/online.mjs`
provides a browser session with authenticated fetch/SSE and one stable game view.
There are no package dependencies. Seat credentials use Authorization headers
and never appear in room URLs. Active state packets are sent at most 20 times a
second; inactive rooms receive one per second plus immediate changes. SSE is
gzip-compressed with synchronous flushing; recent events are sent incrementally.
There is an eight-room capacity limit, bounded requests and stream buffering,
and automatic expiry of abandoned seats.

Cancellation generation checks prevent a late create/join response reopening a
hidden game after the user leaves. `leave()` ends the room and clears the saved
seat; `disconnect()` / `dispose()` preserve the seat for recovery after temporary
connection failure. Prediction cannot publish a speculative score or called pitch.

## Verification

```sh
node --test games/pocket-baseball/tests/*.test.mjs
node games/pocket-baseball/scripts/verify-full-games.mjs
```

The 0.9 checks add post-fence velocity continuity, swept roof/sign/tree/fence
collisions, roof support, bounded settlement, single scoring and walkoffs,
practice celebration exclusion, carry distance, deterministic restores, and
online prediction/event deduplication. Replay checks cover bounded recording,
data isolation, interpolation, backward authority corrections, camera/seek
controls, wall-clock automatic playback limits, and clearing on the next play.
Model checks cover body proportions, mesh batching, cached identity, strides,
recovery, slides, seated celebrations, and both pictures' shared exterior sizes.

`public/check-highlights.html` provides explicit developer buttons for an actual
home-run flight, a practice homer, a fielding play, a replay, and a paused
celebration. The fixtures use the real engine, recorder, and normal game controls.
It is separate from the player menus. The responsive preview also includes
375 × 667, 430 × 932, 932 × 430, and 1280 × 720 viewports.

The tests cover deterministic 30/60/120 Hz frame partitioning, snapshot replay,
count rules, forced walks, two-strike fouls, inning endings, walkoffs, home runs,
fence rebounds, swept collision, rolling friction, physical base arrival,
repertoires, knuckleball replay, force/tag plays, runner decisions, throw relays,
third-out scoring, and bounded swing input. Added tests cover leads, steals,
pickoff races, tag-up retouching, sacrifice flies, third-out combinations, both
human sides, room lifecycle, sequence/role/pitch validation, delayed swings,
prediction boundaries, compressed HTTP/SSE convergence and cancellation races.
Tactical checks cover bunt contact and foul strikeouts, pitchouts, physical
defensive positioning, snapshot recovery and authoritative online inputs.
Roster checks cover substitution ownership and reentry, fatigue and practice
stamina, both pitching hands, switch hitters, the 104 mph ceiling, body sweeps,
forced HBP awards, dead-ball swinging strikes, delayed inputs and contact behind
the plate. Online tests also change pitchers across two real HTTP/SSE clients.
Rendering contracts check every delivery's release alignment in both hands, hidden endpoint markers, visible
lead runners and finite, non-mutating pose samples. The first-pass batting
contract is also checked against recorded contact results. A browser check is needed for rendering, input,
sound unlock and responsive layout; headless simulation tests do not measure
real iPhone GPU performance or real network multiplayer behavior.

The 0.9 release passed **316 automated checks** and an independent **96-game
CPU sweep** across all six parks, four seeds, and four club pairings. That sweep
covered 4,714 pitches, 140 bunt contacts, and 131 successful intermediate relay
catches from 133 cutoff attempts. Every game finished, including extra innings;
the longest live play lasted 12.433 simulated seconds. Checks cover runner
spacing and base occupancy, inning transitions, finite positions, and agreement
between score and line score. The reproducible sweep is included in `scripts/`.

The retained gameplay regressions check actual pitch projection through both rendering paths,
both throwing hands and all delivery slots; visible-only CPU bunt decisions;
physical bunt hits and sacrifices; outfield interception and distinct roles;
weak-arm cutoff legs, redirects and snapshot recovery; and direct runner
destinations for either batting side.

Browser review covered 375 × 667 and 430 × 932 portrait layouts and 932 × 430
landscape. It exercised named runner selection, HOME, RETURN, and HOLD through
the actual controls. The small-phone panel measured 218 pixels tall with two
runners, and its live destination and action targets were at least 44 pixels
high. Layout checks used the compatibility renderer; projection, mesh, pose,
and cache checks also cover the 3D renderer. Physical iPhones and their GPU
performance were not measured by these checks.

For 0.9, browser review also covered 1280 × 720 desktop framing, the tracked
rooftop landing, separated celebration actors, a defensive groundout replay,
camera changes, seeking, speed selection, returning to the unchanged result,
and skipping a practice homer directly to the next hitter. The replay panel was
175 pixels tall at 375 × 667 and 106 pixels tall at 932 × 430; its controls were
at least 44 pixels high. The cloud browser used the compatibility picture, so
visual QA does not establish WebGL or physical iPhone performance. Automated
3D mesh, pose, hand-placement, cache, and geometry checks passed separately.

`?debug=1` enables the explicit developer inspection hook. It is absent from
ordinary sessions and is not an authorization boundary. Online commands are
validated at the match server regardless of the local view.

## Hosting and data

Deploy branch `feat/pocket-baseball` from `shnider42/daily_flyer` as a Render Static
Site, publishing `games/pocket-baseball/public`. Build command:

```sh
node --test games/pocket-baseball/tests/*.test.mjs
```

Set `SKIP_INSTALL_DEPS=true`: there is no install or external asset step. Solo
gameplay remains local and works without the match server. All runtime assets
are included. The optional web service uses the same branch and build command,
with start command `node games/pocket-baseball/server.mjs`. It listens on `PORT`
at `0.0.0.0`. `BASEBALL_ALLOWED_ORIGINS` lists trusted frontend origins. Health
endpoints are `/api/health` and `/health`.

The existing static game remains at `https://dfe-pocket-baseball.onrender.com/`.
Its public match endpoint is configured in `public/online-config.mjs` as
`https://dfe-baseball-matches.onrender.com`. Local previews use their own origin.
The match server uses Render's Free compute plan in Virginia; an initial online
connection may take about a minute after it has spun down. The solo game does
not have that startup dependency. A match server restart ends in-memory rooms.

Preferences are saved in browser localStorage. Online stores a random room/seat
credential in sessionStorage for same-tab recovery. Solo matches stay in the
browser; online matches stay in server memory and expire. There is no game
analytics, account data, persistent match database, telemetry API, cookie
identifier or third-party font/asset request. Online play sends game inputs,
state and connection checks to the dedicated match server. Hosting infrastructure
can still process normal request metadata.

## DFE provenance

The new isolated branch starts from Pocket Sports commit
`b2067c82307f01fcb4d4331b443e3d3a617a95fc`; existing theme files are untouched.
Three.js and its MIT license come from Skyward commit
`419bb35ec855714e0d1289ade2f5a4ff8f2c10e6`. Rendering/timing patterns were checked
against `games/skyward/public/presentation.mjs` and `renderer.mjs`; touch pause
behavior was checked against current Further In `further_in/dist/app.mjs`.
The game has original procedural visuals and synthesized audio.
