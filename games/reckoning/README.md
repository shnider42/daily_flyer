# The Long Reckoning

A Daily Flyer historical-fiction campaign through 1918–1945. First playable release: 22 chapters, ten base field actions, fourteen mission variants, three optional activities, and an annotated source archive. Single-player, desktop and touch. Inspired by CHALK's top-down squad format; it uses an independent, modular Canvas 2D implementation.

## Run

Node 22 or newer, no third-party dependencies:

```sh
npm run dev --prefix games/reckoning
npm run build --prefix games/reckoning
npm test --prefix games/reckoning
```

The development server listens on `0.0.0.0:4178`, or the `PORT` environment variable. Render publishes `games/reckoning/public` as a static site with build command `node games/reckoning/build.mjs`. Use `SKIP_INSTALL_DEPS=true`; no database or runtime server is required for production.

## Files and responsibilities

- `public/campaign.mjs`: authored scenes, historical facts, institutional sources, choices and mission variants.
- `public/combat.mjs`: deterministic terrain, collision and sight, squad/enemy behavior, combat, field tasks, renderer.
- `public/squad.mjs`: travel-based companion spacing, compressed corridor formations, path recovery, personal space and independent observation/aiming.
- `public/input.mjs`: rebindable desktop input and simultaneous touch joysticks; release/cancel handling.
- `public/audio.mjs`: original synthesized field sounds and ambience, with volume, mute and pause.
- `public/state.mjs`: versioned save data, choice ledger, branch flags and settings normalization.
- `public/app.mjs`: campaign flow, journal, settings, optional activities, field HUD and pause/map UI.
- `public/style.css`: responsive reading, game and mobile layouts.
- `public/opening-scene.mjs`: composed 960×540 dugout artwork, with a separate portrait framing and restrained weather/light animation. Static detail is cached; animation is capped at 25 frames per second and stops when hidden or covered by a dialog. Reduced motion renders a still frame.
- `public/opening.css`: full-screen title menu, responsive title lettering, keyboard focus, touch targets and saved chapter display.
- `public/fonts/`: a small title-only subset of Open Sans Condensed Bold, distributed with its Apache 2.0 license and attribution.

The opening uses a fictional dugout in March 1918. Its timber walls, rain, field telephone, lamp, papers and personal equipment are illustrations, not archival material. The title menu supports Tab, arrow keys, Home/End and touch; New campaign retains the existing save-replacement confirmation.

## Campaign and history

Karl Adler and every named supporting character, letter, dialogue and local mission are invented. Documented historical context appears separately with links to the US Holocaust Memorial Museum, Australian War Memorial, UK National Archives, US National Archives and German Bundestag. Fictional broadcasts are never passed off as archival quotations.

Three 1918 encounters establish a recruit who witnesses military collapse. The interwar chapters distinguish Versailles, the 1923 inflation, recovery and the Depression, the Nazi appointment to power, repression, rearmament, racial legislation and the 1938 pogrom. The war chapters distinguish a tactical success from the legitimacy of the invasion it serves and explicitly address Wehrmacht complicity.

The character can leave military service in 1942 or 1944, or continue until defeat. Early departure keeps him in occupied eastern Europe, with appropriate later scenes and objectives, instead of teleporting him to Normandy. Later departure in France leads toward surrender and custody. None of these outcomes erases previous conduct. Personal choices are recorded without a morality score. Desertion, courier and surrender routes are solo operations; military squadmates do not accompany Karl into hiding.

The Armistice is an actual combat-state transition: weapons and artillery stop. Rescue objectives, withdrawal, communication work and escape are playable. There are no objectives to persecute civilians, no genocide-management mechanics, and no invented survivor testimony. The optional household-budget tokens are explicitly abstract; radio relay and source comparison are untimed and skippable.

## Controls and accessibility

Default desktop controls: WASD move, mouse aim/fire, R reload, hold E help/interact, G smoke, Q regroup, H hold squad, C crouch, Shift sprint, M field map, J journal, Escape pause. Every action can be rebound; Escape always remains a safe way to pause. Browser shortcuts and Tab navigation remain available.

Mobile uses a smaller movement stick and larger aim/fire stick with separate aiming and firing thresholds. Controls expose opacity, size, handedness and aim response. All actions also have touch buttons. Reading screens can scroll normally; gameplay owns touch gestures only while active. Story text size and motion reduction are configurable.

Companions follow the player's actual travel direction in staggered positions, using CHALK's formation behavior as the reference. Mouse or touch aim does not rotate their formation. They compress in narrow passages, follow recently traversed ground around corners, and spread out again in open ground. Each observes its own visible threats, turns before firing, and watches an independent sector when idle. Hold preserves position; Regroup resumes following. A shared visible threat can still draw both companions' fire.

Difficulty is independent of the education content. Every action has a story-only route. Progress and settings are stored in this browser's local storage, with no account or telemetry. Checkpoints are between chapters; an interrupted combat mission restarts from its briefing. A journal can be downloaded as plain text. Chapter exploration does not overwrite the main campaign save.

## Scope

This release has the complete narrative arc in compressed form. It is a first playable game, not a complete simulation or a historical reconstruction of specific unit movements. It has no multiplayer, recorded voice acting, full infantry equipment catalog, armored-vehicle simulation or cloud saves. Geometry, rendering, mobile handling and historical interpretation should continue to be reviewed as the campaign grows.

## Verification

The build syntax-checks every module and validates chapter IDs and source references. Focused tests cover map reachability, wall and smoke visibility, objective completion, revival, held actions, pause, ceasefire behavior and save/choice normalization. Render deployment is verified separately against the published commit and live screens.
