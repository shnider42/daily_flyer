# Skyward 0.12.0 · theaters and heavy contacts

Release scope: the agreed expansion sections **1–7**. The additional flyable roster and campaign/squadron continuity are explicitly deferred in [NEXT_PUSH.md](NEXT_PUSH.md).

## Player-facing changes

- Three reactive theater operations: **Breakwater**, **Broken Signal** and **Long Way Home**. Ground factions fight, routes matter, radar installations support dependent defenses, reinforcements change priorities, and surviving objectives determine recovery options.
- Three airborne boss operations: **Iron Anvil**, **Undertow** and **Dead Air**. Independent components change weapon coverage, speed, fighter reserves, interference and the final mission outcome. Undertow's descent introduces diversion and evacuation choices.
- Supported role loadouts, engine/control/radar/gear damage, emergency gear extension, afterburner fuel cost, and component/defense servicing at eligible solo airfields.
- Separate finite flares and chaff, ECM windows/cooldowns, heat/radar seekers and readable threat bearings. Decoyed missiles continue moving and can still hit.
- Five regional surfaces and matching scenery: coastal, alpine, industrial, desert and arctic. Free flight exposes all five; authored missions carry them into mission-squadron rooms.
- Shared ground-unit/boss geometry, roads, installations, regional water/lighting and animated control surfaces on the F-16, F/A-18 and A-10. Both renderers use the same terrain and component positions.
- Phone DEFEND access, explicit defense controls in SYSTEMS, revised operation briefings/maps and component status. Solo phase checkpoints restore the current sortie; checkpoint runs are excluded from medal records.

All six new missions are available immediately on the Operations board and through Multiplayer's Mission squadron mode. The existing 20-aircraft hangar, 18-sortie campaign, passenger flights, challenges and multiplayer room modes remain available.

## Validation · December 3, 2026

The full Node test suite passes: **447 tests, zero failures**. The release run includes simulation, actual weapon hits and physical landings, guest authority, loadout/defense inventory, all boss outcome branches, terrain/geometry, app interaction, logbook migration, checkpoint restoration and existing campaign/arena/crew regressions.

Real four-socket tests relay busy new-mission worlds to all three guests. Saturation checks include four damaged aircraft, populated remote stores, receipts, 180 missiles and 60 effects. Encoded messages measured roughly **61.2–61.5 KB**, below the existing **64 KiB** relay cap; structural counts remained below **6,000 nodes**, depth 8 and 80 keys. Host simulation entities remain intact when cosmetic snapshot samples are reduced.

Long runs checked all six authored outcomes and finite forces. Long Way Home and Dead Air were each advanced through 900 simulated seconds with four simulations. Untouched, untimed objectives stay actionable. Removing terrain rays for targets beyond the useful sensor envelope reduced the same Long Way Home workload from approximately 171 seconds to 14 seconds of CPU wall time in this environment. The regression asserts bounded terrain work rather than a machine-dependent timing threshold.

### Browser checks

The actual browser interface was exercised through boss launch, flare/chaff/ECM activation, checkpoint recovery and the coastal battlefield. Portrait **390 × 844** and landscape **844 × 390** layouts expose the quick defense button and explicit systems controls. The landscape integrity panel ends above the FIRE touch target; orientation changes clear held controls.

This cloud browser cannot create a WebGL context, so these checks use the **Canvas compatibility renderer**. Two 30-second foreground embedded-viewport runs recorded the following actual buffers with Automatic quality:

| Game viewport | Actual Canvas buffer | Observed scheduling |
| --- | --- | --- |
| 1280 × 720 | 1185 × 674 | About 1.033 seconds between browser animation callbacks |
| 2560 × 1440 | 933 × 525 | About 1.033 seconds between browser animation callbacks |

The page reported itself visible, but callback pacing was heavily restricted in this environment. Those numbers cannot establish playable hardware FPS. The measurements also preceded the final decorative-occlusion optimization; subsequent visual checks used the updated renderer and confirmed the fixes. Automatic scaling kept buffers bounded rather than allocating a full-resolution 3D surface at the larger viewport.

### Final CPU diagnosis

A moving-scene Node profile compared both desktop sizes using the final Canvas geometry and aircraft depth-raster code. Automatic quality selected **1192 × 670** internal buffers for both sizes.

| Scene | Median CPU ms, 1280 × 720 | Median CPU ms, 2560 × 1440 |
| --- | ---: | ---: |
| Ridge Runner, existing baseline | 7.92 | 8.03 |
| Breakwater | 20.02 | 20.23 |
| Broken Signal | 4.55 | 4.21 |
| Long Way Home | 4.97 | 4.51 |
| Iron Anvil | 15.03 | 12.92 |
| Undertow | 11.79 | 21.06 |
| Dead Air | 10.57 | 11.50 |

This is CPU diagnosis, not a frame-rate benchmark: it includes projection, sorting, terrain rays and JavaScript aircraft rasterization, but excludes platform Canvas painting/compositing, browser scheduling, the terrain Worker and WebGL. Shared-runtime variability makes individual ratios, especially Undertow, unreliable. Decorative scenery is culled before occlusion work and cached within a bounded ray budget; moving combat contacts retain current terrain masking.

Sustained desktop GPU output, physical iPhone/Safari controls and multiplayer across independent internet connections remain device checks for the next hands-on session. No fixed FPS claim is made from these results.

## Deployment

The release belongs only to `feat/skyward-flight` in `shnider42/daily_flyer`. The existing `dfe-skyward` Render service automatically builds this branch with the complete test suite, then starts `games/skyward/server.mjs`. `/health` now reports `version: "0.12.0"` so live verification can distinguish the new release.
