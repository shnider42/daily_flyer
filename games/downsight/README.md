# DownSight

A first-person target range for Daily Flyer, with desktop and mobile controls. Blackpine Range has timber shooting bays, wooded terrain, neighboring shooters, paper targets, steel plates, and bottles. The player controls each firearm action independently; the interface reports state instead of prescribing the next action.

## Play

Choose a session, distance, target, and firearm at the range desk, then select **Step to the line**. **Start prepared** begins with a loaded firearm; turn it off for an empty start. Aiming, inspection, cycling, loading, unloading, and clearing remain independent in either case. Actions can be attempted out of order, with their result determined by the current state.

Removing a magazine does not remove a chambered round. Cycling early can eject a live round. Manual actions need cycling between shots. Firearm states remain intact when switching within the current page session; settings, control bindings, and personal bests use browser-local storage.

### Default desktop controls

| Action | Control |
| --- | --- |
| Look / move around the bay | Mouse / WASD |
| Fire / toggle aim | Left / right mouse button |
| Cycle / open / close action | R / O / C |
| Load feed / unload feed | E / Q |
| Eject chamber contents / load one into an open action | X / F |
| Clear jam / inspect | J / I |
| Virtual safety | B |
| Musket charge / ram / prime | P / T / V |
| Hold freelook / steady aim | Left Alt / Left Shift |
| Scope magnification | Mouse wheel |
| Scorecard / fresh target | G / N |
| Range desk / pause | Tab or Escape |

Bindings are editable under **Controls**. Reusing an assigned control swaps its existing assignment to preserve distinct bindings. WASD and Tab remain reserved. The action dock also exposes firearm controls as buttons.

### Mobile controls

The mobile layout follows CHALK's two-stick organization. The lower-left stick moves; the lower-right stick turns the camera with a neutral dead zone. Its logical origin starts at touchdown, so pressing the stick does not jump the view. Let go to stop turning.

**Fire** sits beside the look stick and also accepts aim dragging while held, enabling movement, aiming, and intentional firing with two thumbs. Ordinary look-stick movement does not fire. **Sights** toggles aiming; **Cycle** remains independent. A small ordered row opens **Actions**, cycles the action, or toggles sights.

**Actions** opens a separate, scrollable sheet above all gameplay touch surfaces. Every loading, unloading, inspection, opening, closing, clearing, and firearm-specific operation remains independently selectable. Freelook and steady aim are explicit toggles that survive closing this sheet, with a visible control to clear them. Pause, backgrounding, or rotation clears transient input and modes. Scoped magnification stays in the sheet.

**Actions → Adjust touch controls**, or **Range desk → Settings → Touch controls**, provides a passive right-thumb preview and saved control opacity, separate stick and button sizes, right edge distance and height, separate stick dead zones, and touch look sensitivity. The existing aimed-sensitivity multiplier also applies. Size outputs report the fitted on-screen size when space is limited while retaining the preferred size for larger viewports. **Use these controls** returns directly to play; **Restore touch defaults** resets this section only. Existing valid saved preferences are preserved.

Shared input, geometry, and visual primitives live in `shared/mobile-controls/`; the published game contains a verified copy in `public/dfe-controls/`. Run `node scripts/sync-mobile-controls.mjs games/downsight` after editing shared files. The game's build tests check these copies and run the shared behavioral contract. See the [DFE mobile controls standard](../../docs/mobile-game-controls.md).

## The initial collection

| Firearm | Chambering | Action | Feed represented |
| --- | --- | --- | --- |
| Daisy Red Ryder | .177 BB | Lever | BB reservoir |
| Ruger 10/22 | .22 LR | Semi-automatic | Rotary magazine |
| CZ 457 | .22 LR | Bolt | Magazine |
| Glock 17 | 9 × 19 mm | Semi-automatic | Magazine |
| Colt M1911A1 | .45 ACP | Semi-automatic | Magazine |
| Glock 22 | .40 S&W | Semi-automatic | Magazine |
| Remington 700 | .308 Winchester | Bolt | Magazine, target configuration |
| Winchester Model 1894 | .30-30 Winchester | Lever | Tube |
| M1 Garand | .30-06 Springfield | Semi-automatic | En-bloc clip |
| Mosin-Nagant M91/30 | 7.62 × 54R | Bolt | Fixed magazine, loading clip |
| Barrett M82A1 | .50 BMG | Semi-automatic | Magazine |
| Boys Mk I anti-tank rifle | .55 Boys | Bolt | Top magazine |
| FN M249 | 5.56 × 45 mm | Automatic | Belt |
| Brown Bess | .75 round ball | Flintlock muzzle-loader | Separate abstract charge states |
| Remington 870 | 12 gauge | Pump | Tube |

The models are original procedural geometry with distinct proportions, materials, fittings, and moving mechanisms. Audio is original procedural synthesis. Manufacturer and museum identification references are recorded in `public/content.mjs`.

## Sessions and targets

- **Open practice:** no clock or shot limit; choose targets and distances freely.
- **Five-shot group:** five shots on paper, with impact plotting and group measurement.
- **Distance ladder:** three hits advance each stage, from 25 through 50, 100, 200, and 300 meters.
- **Steel gallery:** hit all five plates.
- **Against the clock:** a 60-second scoring session, starting with the first shot.

Selectable practice distances are 10, 25, 50, 100, 200, 300, and 500 meters. Shots have flight time, gravity, drag, dispersion, and adjustable sight zero. Shotgun pellets create individual impacts while counting as one scored shot. The scorecard shows hit locations, points, hits versus shots, and group size. **Fresh target** clears impact marks while retaining session totals; **New scorecard** starts a new session.

## Rendering and simulation

Three.js WebGL is the primary renderer. A CPU Canvas compatibility renderer keeps controls, target scoring, and basic 3D presentation available when WebGL cannot start; its appearance and performance are reduced. World rendering and the firearm view use separate scenes. The HTML interface remains at screen resolution while the 3D drawing buffer follows a pixel budget; **Auto** adapts that budget after sustained slow frames. **Performance** and **High detail** are explicit alternatives. Particle pools, shell cases, muzzle lights, and audio sources are bounded.

The simulation advances on a fixed step independently of display resolution. Graphics reporting includes backend, viewport, internal buffer, frame times, and browser information. See the repository's [3D game performance requirements](../../docs/3d-game-performance.md) and [current verification record](QA.md).

Handling, ballistics, ammunition capacities in selected configurations, wear, timing, and malfunction behavior are simplified for play. The universal safety control is explicitly a **virtual safety**. DownSight is an entertainment simulation, not real-world firearm instruction or a verified ballistics tool.

## Sound design

Version 0.1.2 gives all 15 firearms an explicit sound identity in `public/audio-profiles.mjs`. The runtime selects by weapon ID; it never substitutes a broad caliber preset. Each report layers an onset, body, decay and appropriate receiver detail, with four restrained variations. The designs are original procedural game impressions, not field recordings or acoustically verified replicas.

| Firearm | Authored character |
| --- | --- |
| Daisy Red Ryder | Spring snap, woody knock, brief air puff |
| Ruger 10/22 | Dry compact pop, two light receiver ticks |
| CZ 457 | Fine bright crack, clean airy decay |
| Glock 17 | Tight bright snap, compact body, quick slide tap |
| Colt M1911A1 | Warm low bark, rounded thump, weighty steel clack |
| Glock 22 | Abrasive crack, firm mid-low thump, brisk slide knock |
| Remington 700 | Cutting front crack, focused low punch, long clean tail |
| Winchester 1894 | Woody midrange bark, short rounded roll |
| M1 Garand | Broad chesty report, receiver chatter, separate clip ping |
| Mosin-Nagant M91/30 | Tearing crack, hollow low boom, coarse decay |
| Barrett M82A1 | Pressure slap, rolling concussion, heavy action clunk |
| Boys Mk I | Hard metallic onset, broad low bellow, slow decay |
| FN M249 | Clipped bright crack, dry bolt chatter, short burst tail |
| Brown Bess | Coarse blast, grainy rush, uneven crackling decay |
| Remington 870 | Wide chesty boom, ragged edge, quick bass roll-off |

Mechanical events use the same weapon's material, action and feed identity. Open and close remain separate gestures. Manual bolt, lever and pump cycles occur only on their game actions; they are not silently added to every shot. The Garand clip ping occurs on its separate clip event. Neighboring range shooters use the same sound identity with distance, attenuation and panning.

**The rack → select a firearm → Hear shot / Hear action** auditions the actual game sound without changing ammunition, score or the running session. Previews stop when switching firearms, leaving the rack or returning to play. The existing Master volume controls every path; Other shooters controls neighboring shots and range ambience. A master value of zero is silent.

The audio graph reuses one noise buffer, caps one-shots at 64 sources and 16 complete voices, gives player actions priority over neighboring shooters, and clears voices and echo when paused or hidden. A shared compressor and soft output ceiling contain overlapping reports. There are no network audio assets or additional dependencies.

The profile-coverage test requires every roster entry to have an explicit design. Adding a firearm therefore requires adding its sound plan as well. Browser render and integration checks live outside the published directory in `tests/audio-qa.html` and `tests/audio-qa.mjs`; see [QA.md](QA.md) for results and listening limits.

## Development and deployment

No frontend dependency install or build is needed; Three.js is vendored with its license header. From the repository root, use Node.js 20 or newer:

```sh
npm test --prefix games/downsight
npm run check --prefix games/downsight
```

Serve `games/downsight/public` with an HTTP static server. Opening `index.html` directly as a filesystem URL will not reliably load ES modules.

Render static deployment settings:

| Setting | Value |
| --- | --- |
| Repository | `shnider42/daily_flyer` |
| Branch | `feat/downsight` |
| Service type | Static site |
| Build/check command | `npm test --prefix games/downsight` |
| Publish directory | `games/downsight/public` |
| Runtime server / database | None |

Source modules separate firearm state (`sim.mjs`), content, ballistic flight, range construction, firearm models, graphics policy, audio, effects, and the application controller. Keep future feature work aligned with the shared performance guide.
