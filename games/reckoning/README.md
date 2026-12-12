# The Long Reckoning

A Daily Flyer historical-fiction campaign through 1918–1945. Version 1.7.0 includes 22 chapters, ten base field actions, fourteen mission variants, eight optional WWII operations, eleven isolated field tests, and a sourced historical archive. Solo campaign and one-to-three-player online battle co-op, on desktop and touch, built in Canvas 2D.

This release promotes the previously separate field and interwar preview into the production game, adds full or brief story presentation, and reuses actual CHALK settings, binding, squad-command and audio patterns. The 1926/1930 neighborhood visits and established choice-dependent departure routes remain intact. See [the 1.6 release guide](docs/battlefield-release-1.6.md), [map design](docs/map-design.md), and [operation history](docs/operation-history.md).

## Run

Node 22 or newer. The static frontend has no package runtime dependencies; the battle server uses the pinned `ws` dependency:

```sh
npm ci --prefix games/reckoning --ignore-scripts
npm run dev --prefix games/reckoning
npm run build --prefix games/reckoning
npm test --prefix games/reckoning
```

The development server listens on `0.0.0.0:4178`, or the `PORT` environment variable. Render publishes `games/reckoning/public` as a static site with build command `node games/reckoning/build.mjs`. Use `SKIP_INSTALL_DEPS=true` for the static site. Online co-op runs on a separate Node WebSocket service; no database is required for temporary battle rooms. See [battle co-op 1.7](docs/battle-coop-1.7.md) for hosting, joining, reconnects and deployment.

## Battle co-op

Choose **Co-op · host or join**, pick any battle or field test, and share its room code or invitation link. Up to three players control independent soldiers; AI fills empty positions. Each player readies before the host starts. Menus release your controls while the shared battle continues. The host can choose another battle after the result. Solo campaign progress stays separate.

## Files and responsibilities

- `public/campaign.mjs`: authored scenes, historical facts, institutional sources, choices and mission variants.
- `public/combat.mjs`: deterministic terrain, collision and sight, squad/enemy behavior, combat, field tasks, renderer.
- `public/ww1-operations.mjs`: occupied trench maps, independently tasked line infantry, NPC orders, attack waves, rendezvous and the village withdrawal.
- `public/ww1-bombardment.mjs`: intermittent rolling WWI bombardments, distant battlefield reports, and bounded nearby shell hazards.
- `public/blast-effects.mjs`: cached impact clouds, thrown soil, fragments, dust and crater artwork, with a cheaper phone rendering path.
- `public/squad.mjs`: travel-based companion spacing, compressed corridor formations, path recovery, personal space and independent observation/aiming.
- `public/field-tests.mjs`: isolated seeded scenarios and authored test yards, ranges, casualty samples and WWII contacts.
- `public/weapons.mjs`: explicit manual-bolt, self-loading and automatic profiles; mechanical types are sourced and timings are gameplay tuning.
- `public/casualties.mjs`: deterministic fallen-body art, bounded severe blast injuries and separate intact recoverable wounds.
- `public/combat-camera.mjs`: CHALK-derived usable-area touch framing and elapsed-time desktop follow.
- `public/input.mjs`: rebindable desktop input and simultaneous touch joysticks; release/cancel handling.
- `public/audio.mjs`: browser audio lifecycle, mix, ambience and interface sounds, with volume, mute and pause.
- `public/scene-sound.mjs`: authored scene ambience and event cues, including the attack whistle and the Armistice silence.
- `public/weapon-audio.mjs`: cached recorded rifle reports and mechanics, source-relative positioning, distance/cover filtering, terrain reflections and a synthesis fallback.
- `public/audio/`: five compact CC0 recording excerpts, with source credits, exact trims, hashes and processing notes.
- `public/settings-panel.mjs`, `public/control-bindings.mjs`: categorized functional preferences, two-slot input, migration, conflict handling and accessible tabs.
- `public/operation-catalog.mjs`, `public/theater-worlds.mjs`, `public/battlefield.mjs`: optional sourced operations, larger authored WWII layouts, destruction, rivers/crossings, civilians and aircraft.
- `public/visibility.mjs`: world-anchored explored ground and smoothed shading; combatant visibility still uses current LOS.
- `public/soldier-art.mjs`: shared living/fallen uniform materials and living equipment detail.
- `public/state.mjs`: versioned save data, choice ledger, branch flags and settings normalization.
- `server/`: CHALK-derived authoritative room service, reconnect, validation, fixed simulation clock and health endpoint.
- `public/coop-*.mjs`, `public/snapshot-delta.mjs`, `public/network-config.mjs`: battle catalog, protocol, client lifecycle, room UI, authoritative simulation and presentation adapters.
- `public/app.mjs`: campaign flow, journal, settings, optional activities, field HUD and pause/map UI.
- `public/battle-hud.mjs` and `public/battle-hud.css`: concise combat cues and the compact phone HUD; full orders open in the paused mission dialog.
- `public/interwar-model.mjs`: authored district geometry, collision and safe walking routes, the two visits, contact puzzle and normalized local episode checkpoints.
- `public/interwar-renderer.mjs`: cached timber/brick/cobble illustration, cutaway rooms and furniture, lamp state, civilian sprites and dated environmental changes.
- `public/interwar-scene.mjs` and `public/interwar.css`: civilian HUD, notes, dialogue, repair presentation, pause and campaign callbacks.
- `public/civilian-input.mjs`: walking stick, contextual action, keyboard bindings and click/tap destinations, with independent touch ownership and cancellation.
- `public/narrative-player.mjs`: manual scene navigation, dated aftermaths, transcripts, source access and saved reading positions.
- `public/story-stage.mjs` and `public/story.css`: nine composed Canvas 2D settings and the responsive scene presentation for 1918–1938.
- `public/style.css`: responsive reading, game and mobile layouts.
- `public/opening-scene.mjs`: composed 960×540 dugout artwork, with a separate portrait framing and restrained weather/light animation. Static detail is cached; animation is capped at 25 frames per second and stops when hidden or covered by a dialog. Reduced motion renders a still frame.
- `public/opening.css`: full-screen title menu, responsive title lettering, keyboard focus, touch targets and saved chapter display.
- `public/fonts/`: a small title-only subset of Open Sans Condensed Bold, distributed with its Apache 2.0 license and attribution.

The opening uses a fictional dugout in spring 1918. Its timber walls, rain, field telephone, lamp, papers and personal equipment are illustrations, not archival material. The title menu supports Tab, arrow keys, Home/End and touch; New campaign retains the existing save-replacement confirmation.

## Campaign and history

Karl Adler and every named supporting character, letter, dialogue and local mission are invented. Documented historical context appears separately with links to the US Holocaust Memorial Museum, Australian War Memorial, UK National Archives, US National Archives and German Bundestag. Fictional broadcasts are never passed off as archival quotations.

Three 1918 encounters establish a rifleman who gradually receives responsibility for two other men:

| Action | Responsibility | Field structure |
| --- | --- | --- |
| Under orders · April 1918 | Follow Feldwebel Weber; no squad commands | A long occupied trench, British/French attack waves, relief and a report to the NCO. |
| Across the wire · 27 May 1918 | Complete a separate assignment; no squad commands | Wait for the whistle, cross from the central lane, secure the opposing trench and meet Jakob and Ernst arriving from their own routes. |
| Three names · 26 September 1918 | Acting command of Jakob and Ernst | Hold a village square against American infantry, then recover and withdraw with both companions. |

The first two maps have 31 and 33 independent friendly soldiers respectively. The player rifle has a 1.35-second firing/bolt cycle and a 3.6-second reload. Low parapets protect crouched soldiers; the field HUD identifies the current order and the state of the action. Online co-op now uses all three separated start locations, with independent player controls and shared NPC orders.

Artillery no longer reveals landing positions before impact. A centered incoming rush and a general warning communicate danger without a ground circle or crosshair. WWI actions alternate rolling bursts with quieter gaps. Most reports are distant and nondamaging; nearby hazards are capped at two, separated from each other and recent strikes, and do not select the player's current position. The revised blast has a short local flash, thrown earth, debris, dust and lingering layered smoke. Visual effects are capped at ten, with nearby effects taking priority. Blast damage now also breaks eligible walls, fences, hedges and buildings. Destroyed geometry stops blocking movement and sight; rubble remains as terrain. Bridges have structural state and an alternate crossing.

The first eleven chapters use short scenes in nine distinct illustrated settings, with manual navigation, restrained animation and sounds tied to specific events. The interwar chapters distinguish Versailles, the 1923 inflation, recovery and the Depression, the Nazi appointment to power, repression, rearmament, racial legislation and the 1938 pogrom. The 1935 bookshop is intact; its November 1938 counterpart carries the damage. The later war chapters distinguish a tactical success from the legitimacy of the invasion it serves and explicitly address Wehrmacht complicity.

The character can leave military service in 1942 or 1944, or continue until defeat. Early departure keeps him in occupied eastern Europe, with appropriate later scenes and objectives, instead of teleporting him to Normandy. Later departure in France leads toward surrender and custody. None of these outcomes erases previous conduct. Personal choices are recorded without a morality score. Desertion, courier and surrender routes are solo operations; military squadmates do not accompany Karl into hiding.

The Armistice follows the September action in a separately dated aftermath. At eleven on 11 November, its battlefield ambience and transient sounds stop. Rescue objectives, withdrawal, communication work and escape are playable elsewhere in the campaign. There are no objectives to persecute civilians, no genocide-management mechanics, and no invented survivor testimony. The optional household-budget tokens are explicitly abstract; radio relay and source comparison are untimed and skippable.

The [campaign staging template](docs/campaign-staging.md) records the scene contract, the historical framing and the decisions to carry into later chapters.

## Controls and accessibility

Default desktop controls: WASD or arrows move, mouse aim/fire, R reload, hold E help/interact, G smoke, right-click send squad, T place a movement order, V squad menu, Q regroup, H hold, F assist, 1/2/3 select a soldier, B cycle soldiers, C toggle crouch, Shift sprint, M field map, J journal, Escape pause, F3 performance display. Every action has two rebindable slots; Escape always remains a safe way to pause. Browser shortcuts and Tab navigation remain available. Choose **Settings → Controls → Crouch behavior** for toggle (default) or hold, on keyboard, mouse and touch. The touch button reads **Stand** while crouched, and a small stance indicator appears above the lower HUD. Ordinary menus retain toggled crouch while releasing other controls, including in co-op. Explicit sprint stands up; pushing the movement stick farther does not. Changing soldiers, leaving the action, losing focus or changing crouch mode clears the stance.

Mobile uses floating movement and aim sticks that start at actual touchdown. A broad aiming band precedes firing; hysteresis prevents accidental repeated threshold changes. Outer movement runs until deliberate aiming takes priority. Pads fit their half of the available screen even at large control sizes. Controls expose opacity, size, handedness and aim response. All actions also have touch buttons. Reading screens can scroll normally; gameplay owns touch gestures only while active. Story text size and motion reduction are configurable.

On phone layouts, the battle header contains only the current objective/Orders button and Pause. A short contextual cue carries interaction, casualty and artillery information; condition, ammunition, squad count and smoke move to the bottom. The date, full NCO paragraph and duplicated order banner leave the live battlefield. Orders pauses the action and shows the complete instruction, current conditions and last field message, with map/journal access. Reading it preserves touch crouch while releasing held fire, movement and sprint. Safe-area padding, dynamic viewport height and canvas resize observation support Safari's changing browser chrome in portrait and landscape. A physical iPhone Safari review remains necessary for device-specific rendering and listening quality.

Companions follow the player's actual travel direction in staggered positions, using CHALK's formation behavior as the reference. Mouse or touch aim does not rotate their formation. They compress in narrow passages, follow recently traversed ground around corners, and spread out again in open ground. Each observes its own visible threats, turns before firing, and watches an independent sector when idle. Hold preserves position; Regroup resumes following. Move orders use reachable destinations, Assist assigns a helper, and switching control preserves each existing actor’s ammunition, reload, injury and equipment. A shared visible threat can still draw both companions' fire.

Difficulty is independent of the education content. Full story uses the staged scenes; Brief story presents concise context, field briefings and every consequential choice. Operations and Field tests open directly without earlier chapters. Every action also retains a story-only route. Progress and settings are stored in this browser's local storage, with no account or telemetry. Scene positions and successful aftermaths resume where the reader left them; an interrupted combat mission restarts from its briefing. A full scene transcript, documented context and downloadable journal remain available. Chapter exploration does not overwrite the main campaign save.

## Firearm audio

Three recorded rifle reports alternate without immediately repeating the same take. Reports are positioned relative to the player, attenuated and filtered with distance, muffled by solid cover, and given terrain-specific reflections. Smoke does not muffle a rifle. Close mechanical excerpts follow the firing/reload timing; a subtle near-miss snap requires a projectile to actually pass nearby. Each shooter has its own event throttle, so simultaneous squad fire remains audible. The audio layer caps concurrent voices and cancels scheduled reports and mechanics on pause, mute or disposal.

The report recordings are of a modern Sauer 404 by moosegravy; the reload/mechanical recording is AugustSandberg's WWII Mauser K98. They are a designed sound basis, not an exact historical weapon-model reconstruction. All five prepared WAVs total 701,980 bytes. They load and decode once after audio is unlocked; a broadband synthesis fallback keeps firing responsive while loading or offline. WWI bolt sounds follow the longer cycle without changing the recording's pitch. Ambience, whistles, paper, radio and other scene cues are original synthesized effects rather than archival recordings.

See [audio credits and processing](public/audio/SOURCES.md) for creator links, CC0 licenses and review limits. The reproducible preparation script is `tools/prepare-weapon-audio.py`; it is not needed to build or run the game.

## Scope

This release has the complete narrative arc in compressed form. It is a first playable game, not a complete simulation or a historical reconstruction of specific unit movements. Online battle co-op is implemented. Recorded narrative voice acting, driveable armor, full vehicle simulation and cloud campaign saves remain future work. The 23 weapons use gameplay-tuned handling and designed sounds; eight optional fronts are fictional local actions rather than literal maps or historical unit reconstructions. Human squad commands use CHALK’s CC0 English voice bank as translated presentation. Autonomous armored support, civilian shelter/evacuation, and structural destruction are implemented. Geometry, rendering, mobile handling and historical interpretation should continue to be reviewed as the campaign grows.

[A continuing squad campaign](docs/co-op-campaign.md) proposes a three-player co-op structure, including shared progress, reading readiness, character ownership and deliberately authored departure routes. Shared narrative progression remains a design proposal; standalone battle networking is implemented separately in [version 1.7](docs/battle-coop-1.7.md).

[Campaign direction](docs/campaign-direction.md) retains the WWI lessons and future WWII requirements. Its two-visit neighborhood slice and the first authored WWII expansion are implemented; the larger civilian district, additional assignments, networking and full vehicle simulation remain future work.

## Verification

The build syntax-checks every module, validates chapter IDs and source references, and verifies the shipped audio against its source manifest. Focused tests cover map reachability, wall and smoke visibility, objective completion, revival, held actions, pause, ceasefire behavior, save/choice normalization, squad movement, audio event context and the audio layer's lifecycle, spatial routing and resource limits. Render deployment is verified separately against the published commit and live screens.
