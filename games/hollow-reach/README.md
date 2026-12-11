# HOLLOW REACH

A standalone Daily Flyer Engine top-down survival horror game. This is an original first chapter inspired by the tactical dismemberment, industrial spaces and survival pressure of Dead Space 2; it uses original characters, environment art and sound. **v0.3.1** expands the presentation, customization and rendering controls. Hollow Reach remains a working title.

## Chapter 01 — The Wake

Play Mara Venn, a salvage technician trapped aboard Lacuna Station. Restore auxiliary power, retrieve transit authorization, call the evacuation tram, survive its approach and depart. Eleven interconnected spaces include medical areas, Observation, the reactor, a workshop, Archive / Quarantine, Cargo and transit. Optional rooms contain a second weapon, supplies and suit reinforcement. The new Signal Relay and Coolant Works form The Roll Call: stabilize coolant for +20 stasis capacity, then transmit the crew archive for a 30-second rather than 42-second tram approach and a different closing transmission.

The arc cutter has wide and precision alignments. Enemy arms and legs have their own geometry and health: losing legs slows movement; losing arms weakens melee and can suppress ranged attacks. Slashers, skitters and spitters have different behaviors, and the tram encounter introduces a brute. Stasis slows groups, kinesis throws canisters or crates, and stomping rewards close-range timing. Corpses and severed limbs remain in the world.

## Sight, sound and uncertainty

Walls, closed doors, machinery and tall consoles block the current view. Close peripheral awareness and a forward field are clipped against the same geometry. Creatures, corpses, loot, projectiles, effects, emissive details and reticle recognition obey that clip at every brightness/contrast setting. Only fixed architecture is remembered after it leaves sight. The station map remains a suit floorplan, with no enemy tracking.

Creatures react to sight and localized sound, investigate the last known location, search and settle. Walking is quiet; sprinting and weapon fire attract attention. Vent encounters warn before emergence and occur a finite number of times. Bulkheads muffle sound and blur direction. Music follows perceived danger and recent harm, with gradual transitions.

The station journal contains mandatory/optional objectives, recovered logs and the 40 most recent radio transmissions. It opens with J, through Pause, from the map, or through mobile Actions. Normal subtitles queue in order; urgent suit warnings interrupt them.

## Bodies, impacts and sound

Nine authored crew bodies give the station a persistent aftermath. Fallen creatures retain attached and severed limbs, settle against collision geometry, and leave growing blood pools. Wounds, damaged-leg trails and limited corpse-stomp changes remain visible; repeated corpse stomps cannot produce additional kills or ammunition. Full, Reduced and Off gore settings and Detailed/Simple body art change presentation without changing combat or removing fallen bodies. Brief combat feedback explains visible limb damage, kills and stasis; hidden blast victims never produce hit confirmations.

Rubber, grating and metal footsteps have different responses. Weapon impacts, creature collapse, body landings, crate breaks and exertion breathing add separate layers. Reload readiness sounds when ammunition actually transfers. The four audio buses control weapons/creatures, station ambience, the tension score and suit/interface sounds independently, including their reverb sends. Full, Balanced and Night dynamic range and adjustable stereo width are available. Optional environmental captions describe nearby sound events without exact positions or enemy counts.

## Controls

| Action | Default |
| --- | --- |
| Move | W A S D / arrow keys |
| Aim / fire | Mouse / left mouse |
| Sprint | Shift |
| Reload | R |
| Interact | F |
| Rotate cutter | C |
| Stomp | Space |
| Stasis | Q / right mouse |
| Grab / throw | E |
| Medkit | H |
| Weapons | 1 / 2 |
| Map | Tab |
| Station journal | J |
| Objective locator | L |
| Equipment actions | X |
| Zoom | Mouse wheel / + / − |
| Fullscreen | G |
| Pause | Escape |

All actions have two rebindable slots; mouse and scroll bindings are supported where the action's input type permits. Browser shortcuts remain browser-owned. Pointer capture is enabled by default on desktop and falls back to ordinary aiming when unavailable.

Mobile uses DFE shared two-stick controls. The right stick only aims. Press FIRE and drag to aim while deliberately firing. Actions exposes utility equipment, weapon switching, interaction, healing, stomp, sprint toggle and map. Opacity, sizes, position, dead zones and sensitivity persist locally.

## Settings and saves

Settings use the shared DFE category order: **Display, Interface, Audio, Controls and Touch controls**, followed by this game's **Horror** section. Menu text, desktop HUD size, subtitle size and HUD background opacity are separate controls. The HUD offers standard/compact layouts; aim markers have selectable shape, size and color. Simple guidance includes training, Moderate retains control/combat hints, and Expert keeps essential suit information. Brightness, outlines, shake, particles, zoom and reduced motion remain adjustable. Sliders apply immediately, retain native drag behavior, and save locally; a section reset does not reset the checkpoint or other sections.

Story, Survival and Nightmare change incoming damage, enemy speed and ammunition availability. Major objectives, the safe medical terminal and Save & Quit save checkpoints. Existing v1 checkpoints gain the optional wing and new crew bodies additively; content version 3 retains defeated enemies, collected loot, equipment, corpse state and progression. Saved valid settings, explicitly unbound controls and touch preferences are retained. Saves and settings belong to the current browser and origin; there is no cloud account or synchronization.

## Desktop rendering

**Auto** starts with the Balanced budget and lowers the internal Canvas resolution after sustained rendering pressure, with a longer delay before recovering detail. Interface text remains at the browser's native resolution. The fixed profiles are useful when choosing a stable quality level:

| Graphics setting | Main Canvas pixel budget | Lighting pixel budget |
| --- | ---: | ---: |
| Auto | 1,440,000 → 1,100,000 → 820,000 | 420,000 → 320,000 → 240,000 |
| Balanced | 1,440,000 | 420,000 |
| Performance | 960,000 | 260,000 |
| High detail | 2,800,000 | 700,000 |

These are maximum buffer budgets, subject to viewport size and device scale. The renderer crops static artwork to the visible region, caches prop/body/decal artwork and soft lights, and retains current sight clipping at every quality level. The simulation uses bounded substeps through stalls; paused/title drawing is limited to 30 Hz. The performance readout reports Canvas 2D, actual buffer dimensions, frame cadence, draw time and a rolling frame-time percentile. Measurements and device limits are recorded separately in `QA.md`; a selected profile is not a frame-rate guarantee.

## Source

- `public/world.js`: simulation, collision, combat, AI, authored map and progression.
- `public/render.js`: cached procedural Canvas art, strict visibility clipping, exploration memory, light occlusion, effects and schematic.
- `public/render-budget.js`: fixed pixel budgets, automatic resolution hysteresis and bounded frame telemetry.
- `public/frame-timing.js`: bounded simulation substep planning.
- `public/remains.js`: pure body, detached-limb and wound drawing for all gore/detail settings.
- `public/visibility.js`: shared pure sight geometry used by rendering, AI, prompts and threat perception.
- `public/audio.js`: layered original WebAudio effects and adaptive ambience.
- `public/main.js`: browser integration, modal UI, settings, checkpoint lifecycle and input.
- `public/settings.js`: game-owned settings schema, normalization and section resets.
- `public/input.js`: central action bindings.
- `shared/game-ui/`: canonical reusable settings markup, navigation, normalization and visual tokens; packaged unchanged into `public/dfe-ui/`. Hollow Reach is the first adopter; Chalk and The Long Reckoning informed the pattern and are not automatically migrated.
- `shared/mobile-controls/`: canonical DFE touch primitives; identical copies are served in `public/dfe-controls/`.
- `tests/`: gameplay, persistence, binding, pointer and layout tests.

No external runtime dependency, image CDN or third-party audio download is required. All game assets are local; `public/` is the source and static publish directory. From the repository root, run `node scripts/sync-game-ui.mjs games/hollow-reach` after editing the canonical interface files, and verify both packages with `node scripts/sync-game-ui.mjs --check games/hollow-reach` and `node scripts/sync-mobile-controls.mjs --check games/hollow-reach`. Run `npm run check` and `npm test` from `games/hollow-reach/`. Keep the packaged shared files identical to their canonical sources.

This release is a single-player first chapter. It does not implement multiplayer, a full campaign, voice acting, or a general inventory/crafting system.
