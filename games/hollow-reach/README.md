# HOLLOW REACH

A standalone Daily Flyer Engine top-down survival horror game. This is an original first chapter inspired by the tactical dismemberment, industrial spaces and survival pressure of Dead Space 2; it uses original characters, environment art and sound.

## Chapter 01 — The Wake

Play Mara Venn, a salvage technician trapped aboard Lacuna Station. Restore auxiliary power, retrieve transit authorization, call the evacuation tram, survive its approach and depart. Eleven interconnected spaces include medical areas, Observation, the reactor, a workshop, Archive / Quarantine, Cargo and transit. Optional rooms contain a second weapon, supplies and suit reinforcement. The new Signal Relay and Coolant Works form The Roll Call: stabilize coolant for +20 stasis capacity, then transmit the crew archive for a 30-second rather than 42-second tram approach and a different closing transmission.

The arc cutter has wide and precision alignments. Enemy arms and legs have their own geometry and health: losing legs slows movement; losing arms weakens melee and can suppress ranged attacks. Slashers, skitters and spitters have different behaviors, and the tram encounter introduces a brute. Stasis slows groups, kinesis throws canisters or crates, and stomping rewards close-range timing. Corpses and severed limbs remain in the world.

## Sight, sound and uncertainty

Walls, closed doors, machinery and tall consoles block the current view. Close peripheral awareness and a forward field are clipped against the same geometry. Creatures, corpses, loot, projectiles, effects, emissive details and reticle recognition obey that clip at every brightness/contrast setting. Only fixed architecture is remembered after it leaves sight. The station map remains a suit floorplan, with no enemy tracking.

Creatures react to sight and localized sound, investigate the last known location, search and settle. Walking is quiet; sprinting and weapon fire attract attention. Vent encounters warn before emergence and occur a finite number of times. Bulkheads muffle sound and blur direction. Music follows perceived danger and recent harm, with gradual transitions.

The station journal contains mandatory/optional objectives, recovered logs and the 40 most recent radio transmissions. It opens with J, through Pause, from the map, or through mobile Actions. Normal subtitles queue in order; urgent suit warnings interrupt them.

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

Story, Survival and Nightmare change incoming damage, enemy speed and ammunition availability. Brightness, contrast outlines, camera shake, effect density, zoom, reduced motion, volume and subtitles are adjustable. Major objectives save checkpoints; the safe medical terminal and Save & Quit also save. Existing v1 checkpoints gain the optional wing without resetting defeated enemies, loot, equipment or progression. Saves and settings belong to the current browser and origin; there is no cloud account or synchronization.

## Source

- `public/world.js`: simulation, collision, combat, AI, authored map and progression.
- `public/render.js`: cached procedural Canvas art, strict visibility clipping, exploration memory, light occlusion, effects and schematic.
- `public/visibility.js`: shared pure sight geometry used by rendering, AI, prompts and threat perception.
- `public/audio.js`: layered original WebAudio effects and adaptive ambience.
- `public/main.js`: browser integration, modal UI, settings, checkpoint lifecycle and input.
- `public/input.js`: central action bindings.
- `shared/mobile-controls/`: canonical DFE touch primitives; identical copies are served in `public/dfe-controls/`.
- `tests/`: gameplay, persistence, binding, pointer and layout tests.

No external runtime dependency, image CDN or third-party audio download is required. All game assets are local. Run `npm run check` and `npm test`; serve `public/` as static files. In DFE, assets live in `games/hollow-reach/public/`, with imports and scripts adjusted accordingly.

This release is a single-player first chapter. It does not implement multiplayer, a full campaign, voice acting, or a general inventory/crafting system.
