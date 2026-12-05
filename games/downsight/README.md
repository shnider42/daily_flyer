# DownSight

A first-person target range for Daily Flyer, with desktop and mobile controls. Blackpine Range has timber shooting bays, wooded terrain, neighboring shooters, nine material-specific target sets, from paper and steel to clay, concrete and water jugs. The player controls each firearm action independently; the interface reports state instead of prescribing the next action.

## Play

Choose a session, distance, target, and firearm at the range desk, then select **Step to the line**. **Start prepared** begins with a loaded firearm; turn it off for an empty start. Aiming, inspection, cycling, loading, unloading, and clearing remain independent in either case. Actions can be attempted out of order, with their result determined by the current state.

Removing a magazine does not remove a chambered round. Cycling early can eject a live round. Manual actions need cycling between shots. Firearm states remain intact when switching within the current page session; settings, control bindings, and personal bests use browser-local storage. Physical actions take time: their hand movements, contact sounds, extraction, and ammunition changes share one operation clock. A progress strip names the current stage. Starting another physical operation or firing is blocked until the current one finishes; pausing freezes it.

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
| Hold freelook / hold breath | Left Alt / Left Shift |
| Put on / remove hearing protection | H |
| Raise / lower binoculars | Z |
| Scope or binocular magnification | Mouse wheel |
| Scorecard / fresh target | G / N |
| Range desk / pause | Tab or Escape |

Bindings are editable under **Controls**. Reusing an assigned control swaps its existing assignment to preserve distinct bindings. WASD, the arrow keys, Tab, and Escape remain reserved. Existing custom bindings are retained when new equipment controls are introduced; occupied H/Z keys receive unused alternatives. The action dock also exposes firearm controls as buttons.

### Mobile controls

**iPhone rack scrolling (0.7.0):** The open mobile desk uses the browser’s document scroll; the firearm collection is no longer a separate capped scroller inside a fixed panel. Swipe through the full collection, use the sticky tabs, or select any firearm with **Choose directly**. Search does not limit that native picker. Choosing a firearm preserves your place in the list, and returning to play resets the document offset. Sound previews expand from a compact disclosure.

**Mobile precision update (0.6.0):** Touch look starts at **0.30×**, with its own **30% aimed sensitivity** for sights and binoculars. These are independent of mouse sensitivity. The unchanged joystick curve still gives finer motion near its center; higher magnification slows aiming further. **Settings → Touch controls → Slower aiming** reapplies just the two sensitivity defaults without changing opacity, control geometry, sound, or other preferences. Existing custom sensitivity and layout choices are retained; an untouched legacy 0.85× touch default migrates once.

**Page zoom:** Pinch to enlarge and scroll the range desk, Settings, Actions, and scorecard. On the active range, the canvas and gameplay controls own their gestures. If a menu is still magnified, it stays open with a reminder to pinch inward to normal size before returning, so enlarged controls cannot become trapped offscreen. Browser zoom is not scope or binocular magnification. Mobile fields and controls use readable text and at least 44px touch targets, and Touch controls appear first in Settings.

**Optics:** When using a scope or binoculars, a separate **− / + / Lower** bar stays available in the range. It shows the actual optical power and fits around the primary controls. Changing power does not interrupt the other thumb's movement or aim. Lowering optics clears old held gestures; begin a fresh deliberate gesture afterward. The Actions sheet retains its separate magnification controls.

Switching away from the game or hiding the page pauses play and clears held input. Returning leaves the range desk open until you choose to resume. Settings and rotation also clear stale touch gestures.

The mobile layout follows CHALK's two-stick organization. The lower-left stick moves; the lower-right stick turns the camera with a neutral dead zone. Its logical origin starts at touchdown, so pressing the stick does not jump the view. Let go to stop turning.

**Fire** sits beside the look stick and also accepts aim dragging while held, enabling movement, aiming, and intentional firing with two thumbs. Ordinary look-stick movement does not fire. **Sights** toggles aiming; **Cycle** remains independent. A small ordered row opens **Actions**, cycles the action, or toggles sights.

**Actions** opens a separate, scrollable sheet above all gameplay touch surfaces. Every loading, unloading, inspection, opening, closing, clearing, and firearm-specific operation remains independently selectable. Freelook and Hold breath are explicit toggles that survive closing this sheet, with a visible control to clear them. Hearing protection and binoculars are also available here. Choosing a physical action or equipment gesture closes the sheet so the movement is visible. Pause, backgrounding, or rotation clears transient input and modes. Magnification buttons control the scope or the raised binoculars.

**Actions → Adjust touch controls**, or **Range desk → Settings → Touch controls**, provides a passive right-thumb preview and saved control opacity, separate stick and button sizes, right edge distance and height, separate stick dead zones, and touch look sensitivity. The existing aimed-sensitivity multiplier also applies. Size outputs report the fitted on-screen size when space is limited while retaining the preferred size for larger viewports. **Use these controls** returns directly to play; **Restore touch defaults** resets this section only. Existing valid saved preferences are preserved.

Shared input, geometry, and visual primitives live in `shared/mobile-controls/`; the published game contains a verified copy in `public/dfe-controls/`. Run `node scripts/sync-mobile-controls.mjs games/downsight` after editing shared files. The game's build tests check these copies and run the shared behavioral contract. See the [DFE mobile controls standard](../../docs/mobile-game-controls.md).

## The twenty-five-firearm collection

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
| AKM | 7.62 × 39 mm | Automatic | Curved magazine |
| Heckler & Koch MP5A3 | 9 × 19 mm | Automatic, closed bolt | Magazine |
| FN FAL | 7.62 × 51 mm NATO | Semiautomatic range configuration | Magazine |
| Sako TRG-42 | .338 Lapua Magnum | Bolt, 10× optic | Magazine |
| Marlin 1895 SBL | .45-70 Govt | Lever | Tube |
| Lahti L-39 | 20 mm game practice load | Semiautomatic | Top magazine |
| Barrett XM109 | 25 mm game practice load | Semiautomatic, scoped | Magazine |
| Kestrel K-9 | Fictional induction slug cell | Bolt / charging sled | Magazine |
| Helios P-12 | Fictional thermal capsule | Semiautomatic | Magazine |
| Vesper R-6 | Fictional resonance cell | Pump / resonator reset | Magazine |

The AKM and FAL visibly rock their magazines into place. The MP5 and FAL have separate left charging handles that move during manual handling and remain forward while the bolt cycles during firing. The TRG has a longer bolt stroke and large optic; the Marlin has stainless metal, gray laminate furniture and a broad loop lever. All use the same independent action controls.

The models are original procedural geometry with distinct proportions, materials, fittings, and moving mechanisms. Hands follow bolt, slide, pump, lever, magazine, clip, belt, and loose-cartridge gestures. The musket has separate powder, ball, ramrod, and priming movements; loading raises its muzzle into a working pose. Audio combines credited field recordings with original procedural handling, effects, and acoustic responses. Manufacturer and museum identification references are recorded in `public/content.mjs`.

### Expanded effects (0.7.0)

All 25 firearms have individual authored flash, plume, gas vent, casing scale, scatter and settling profiles. Braked heavy guns have lateral jets and broader gas clouds; the musket retains its lingering powder cloud. Material fragments now have different geometry and motion: flat paper flakes, long wood splinters, thin glass and metal shards, heavy concrete chips, and stretched water droplets. Entry and exit plumes, branched cracks, torn paper edges and persistent discoloration add detail at the target. The existing hole collision rules remain exact.

The five additions have bespoke models and manual handling. Lahti and XM109 use nonexplosive game practice loads. Their 20 mm and 25 mm bores exceed the existing .75-inch musket bore. The three original fictional weapons are labeled as fiction in the rack and on the bench: Kestrel launches a narrow cyan induction trace; Helios launches an amber plasma pulse that scorches wood and steel or produces steam at water; Vesper launches violet expanding rings that shake plates and fracture brittle materials without rifle-like penetration. Plasma and resonance pulses use level flight; ordinary projectiles retain gravity. Fictional cells have matching ejection materials.

Smoke, sparks, casings, flashes, rings and trails use fixed reusable pools (128 / 64 / 16 / 8 / 10 / 24). Material debris uses 140 reused instances. Reset clears both impact marks and old debris. These are authored entertainment effects, not measured material or ammunition predictions.

## Sessions and targets

- **Open practice:** no clock or shot limit; choose targets and distances freely.
- **Five-shot group:** five shots on paper, with impact plotting and group measurement.
- **Distance ladder:** three hits advance each stage, from 25 through 50, 100, 200, and 300 meters.
- **Steel gallery:** hit all five plates.
- **Against the clock:** a 60-second scoring session, starting with the first shot.

Selectable practice distances are 10, 25, 50, 100, 200, 300, and 500 meters. Shots have flight time, gravity, drag, dispersion, and adjustable sight zero. Shotgun pellets create individual impacts while counting as one scored shot. The scorecard shows hit locations, points, hits versus shots, and group size. **Fresh target** clears impact marks while retaining session totals; **New scorecard** starts a new session.

### Material response and persistent damage

Open practice and Against the clock offer **nine target sets**. Paper and cardboard puncture or tear; steel scuffs, dents or perforates; cans dent, puncture or collapse; glass and clay crack and shatter; wood splinters or splits; concrete chips, craters and breaks; water jugs leak or burst. The response follows the individual projectile’s retained speed, incidence, authored projectile family and the target material. A heavy round ball can transfer a strong impact without inheriting a fast rifle’s puncturing behavior. Each shotgun pellet is resolved separately.

Steel has saved **3, 8 and 16 mm** settings and **mild / hardened** grades. In Open practice, changing firearms keeps the existing target damage so different projectiles can be compared on the same plate; the firearm’s scorecard restarts. Changing the plate specification supplies fresh plates and a new scorecard. Weak scuffs cannot accumulate into a fictitious penetration. Surviving holes, dents, cracks and leaks persist until Fresh target or a new target setup; the binocular readout reports visible damage. Sheet and plate perforations cut through the artwork, and future shots through an existing opening continue past that target without adding another contact or score. Broken targets stop accepting hits. A new puncturing shot still resolves at its first contact; residual exit-projectile flight, secondary impacts behind a newly perforated target and ricochet trajectories are not simulated.

| Set | Targets on the stand | Character of impact |
| --- | ---: | --- |
| Paper bullseye | 1 | Small puncture to broad tear |
| Steel plates | 5 | Light plink, dented clang or tearing perforation |
| Glass bottles | 7 | Crack, break and scattered fragments |
| Cardboard silhouette | 1 | Puncture, torn fibers and accumulating damage |
| Tin cans | 5 | Hollow plink, crumple, hole or split can |
| Clay discs | 5 | Chip, crack or brittle shatter |
| Wooden boards | 3 | Shallow mark, splintered hole or broken board |
| Concrete blocks | 3 | Dust, chip, crater and fracture |
| Water jugs | 3 | Leaking puncture or broad rupture and spray |

The hanging steel now moves around its suspension, with separate swing, off-center twist and rapid plate chatter. Thickness and plate size affect the movement; BBs barely disturb it, and heavy strikes move it visibly. Suspension cables follow the moving eyelets, and collision planes and existing holes follow the actual plate pose. Brief spatial suspension rattles accompany substantial motion. Pause freezes the motion and clears transient sound; fresh targets reset it. The Boys has a larger clear opening and a broader ragged tear than the Barrett on thin mild steel, while the existing penetration thresholds and thick-plate stopping behavior remain unchanged. Nominal bore diameter alone is not treated as a direct real-world hole-size rule.

Damage thresholds, nominal thickness choices, hole dimensions and material sounds are authored game approximations. They are not measured ammunition performance, armor certification or a penetration calculator. The response model is separate from flight and visual construction, so future calibration or new target families can change without duplicating the firearm state machine.

## Hearing, breath, and spotting

Hearing protection starts **off** when the page session begins. **H**, or **Actions → Hearing protection**, starts a visible 0.85-second reach. The filtered mix changes when the cups reach the ears, not when the button is pressed. Worn protection strongly attenuates world reports and reflections and rolls off their high frequencies while retaining close handling detail. Removing it restores the open-ear mix. The equipment state persists through pausing, changing firearms, and starting another scorecard; it is not a saved sound preference. Master volume and category sliders remain under player control.

Hold **Left Shift**, or toggle **Actions → Hold breath**, to reduce aim sway after a short settling period. The on-screen reserve lasts up to 5.5 seconds, drains faster while moving, and takes time to recover. Movement still leaves sway. Exhaustion releases the breath, adds a temporary recovery penalty, and requires releasing the input before another hold. A held key cannot maintain indefinite steady aim. These durations and effects are authored game behavior.

**Z**, or **Actions → Binoculars**, visibly raises binoculars. Their 6–48× magnification changes the actual world camera, so the target, shot holes, and surroundings stay in the same scene. Pan to inspect the target; the wheel or touch magnification buttons change power. Firing and firearm manipulation are blocked while the binoculars are raised. Press Z, Escape, or Sights to lower them. **G** remains the separate plotted scorecard.

## Rendering and simulation

Three.js WebGL is the primary renderer. A CPU Canvas compatibility renderer keeps controls, target scoring, and basic 3D presentation available when WebGL cannot start; its appearance and performance are reduced. World rendering and the firearm view use separate scenes. The HTML interface remains at screen resolution while the 3D drawing buffer follows a pixel budget; **Auto** adapts that budget after sustained slow frames. **Performance** and **High detail** are explicit alternatives. Particle pools, shell cases, muzzle lights, and audio sources are bounded. Smoke uses expanding, drifting billows with separate rimfire, pistol, rifle, heavy-rifle, and black-powder profiles; the Canvas fallback now draws these particles too. Live rounds, spent cases, and the Garand’s empty clip are visibly distinct. Paper and steel faces have explicit depth separation and stable fallback ordering to remove competing target surfaces.

The simulation advances on a fixed step independently of display resolution. Graphics reporting includes backend, viewport, internal buffer, frame times, and browser information. See the repository's [3D game performance requirements](../../docs/3d-game-performance.md) and [current verification record](QA.md).

Handling, ballistics, ammunition capacities in selected configurations, wear, timing, and malfunction behavior are simplified for play. The universal safety control is explicitly a **virtual safety**. DownSight is an entertainment simulation, not real-world firearm instruction or a verified ballistics tool.

## Sound design

**0.7.0:** All 25 guns now carry a separate structural body and gas/energy-decay signature under the report, including guns that use existing recordings. Each projectile also changes the material contact pitch, body weight, fragment texture and settling time. Paper flutter, hollow-metal settling, glass fragments, wood splinters, concrete grit, droplets and earth scatter remain material-specific. New cannon profiles emphasize brake slap, low body, gas decay and heavy mechanical contacts. Fictional reports combine broadband ignition/pressure, inharmonic body layers and textured tails; their impacts add induction contact, thermal sizzle/steam or resonant fracture as appropriate. The five new reports are authored synthesis, with no recording claim. The global audio limit remains 64 sources and 16 voices, with master volume, mute, hearing protection, distance and pause behavior preserved.

Version 0.5.0 adds five distinct firearm profiles, stronger rifle echoes, longer landscape returns and spatial hanging-plate rattles to the material-aware impact, timed handling and hearing systems. It builds on the locally bundled recordings and Blackpine’s timber-canopy/open-apron responses with firmer rimfire reports, a deeper body for the Boys, Barrett, and musket, and hearing protection integrated into the world-audio graph. Granular hand contacts, fabric and gear movement, breath transitions, and binocular handling are distinct cues, synchronized to the corresponding visible actions. The browser loads the small recording bank from the same site and caches decoded buffers for the session. Live play always has an immediate authored fallback if a file is still loading or fails. Rack previews briefly wait for their selected recording, with cancellation preventing delayed playback after leaving the rack.

| Firearm | Recorded report / handling source |
| --- | --- |
| Daisy Red Ryder | Authored spring, wood and air sound; no recording claim |
| Ruger 10/22 | Recorded 10/22 report and mechanisms |
| CZ 457 | Disclosed .22 recording and small bolt-action handling stand-ins |
| Glock 17 | Recorded Glock 17 report; Walther PPQ handling stand-in |
| Colt M1911A1 | Recorded .45 1911 report, slide and magazine movements |
| Glock 22 | Disclosed processed PPQ 9mm report and handling stand-in |
| Remington 700 | Disclosed Tikka T3 .30-06 report and bolt handling stand-in |
| Winchester 1894 | Marlin 336 .30-30 report; Model 1894 mechanisms from a .32 Special variant |
| M1 Garand | Springfield 1917 .30-06 report stand-in; recorded M1 clip ejection |
| Mosin-Nagant M91/30 | Recorded Mosin report, bolt and cartridge gestures |
| Barrett M82A1 | Recorded M82A1 report and charging handle |
| Boys Mk I | Authored heavy report and bolt mechanism; no recording claim |
| FN M249 | Three recorded M249 single shots; authored belt and handling details |
| Brown Bess | Authored flintlock report and separate charge/ram/prime gestures |
| Remington 870 | Recorded 870 report and pump; Nova shell-loading/trigger stand-ins |
| AKM | Authored report, reciprocating action and rocking-magazine contacts |
| Heckler & Koch MP5A3 | Authored compact report, roller-action character and left-handle contacts |
| FN FAL | Authored full-power report and separate handle/magazine contacts |
| Sako TRG-42 | Authored magnum report and long bolt action |
| Marlin 1895 SBL | Authored big-bore report and lever/tube-feed handling |

The rack shows source information for the selected firearm. Full authors, licenses, source URLs, edits, and hashes are in [`public/audio/CREDITS.txt`](public/audio/CREDITS.txt) and [`public/audio/provenance.json`](public/audio/provenance.json). Recordings are edited for play and are not measured acoustic replicas; substitutions are explicitly identified. `public/audio-samples.mjs` owns the source manifest and mappings, while `public/audio-profiles.mjs` retains a distinct authored fallback for every roster entry.

Opening, closing and a complete cycle remain separate events. A manual firearm does not cycle or drop a case just because it fired. Case landing follows an actual spent/live ejection; BBs and muskets never produce cartridge-case sounds. The Garand's final report is ordered before its clip ping. Trigger reasons distinguish a blocked or uncocked action from an empty cocked action, so a prevented action cannot invent a full striker drop. Quiet sight raising/lowering, inspection, scope adjustment, breath transitions, hearing-protection movement, binocular handling and distance-driven footsteps fill out close handling. A timed action emits each contact once; completion does not replay the whole mechanism or create a second ejected case.

The covered firing line combines a 1.12-second canopy response with distinct delayed landscape returns and a 2.65-second rolling outdoor decay. Moving beyond the roof reduces its close reflections while retaining the outdoor response; the landscape still contributes 72% of its environmental mix under the roof. Each firearm has its own canopy and landscape send weights: heavy and magnum rifles excite stronger returns, while compact reports and BB handling retain their own scale. The existing saved Echo & reverberation slider controls both paths, and heavy-report presence comes from transient/body/space balance without changing the saved master setting. Rack report previews remain active through the complete outdoor decay. These are reusable authored response kernels, not sound-wave tracing or measured impulse responses. Neighboring reports and target impacts use listener-relative direction, 3D distance, high-frequency loss and propagation time. Steel contact and resonance now follow plink, dent and perforation outcomes: a light strike rings differently from a deep dent or a tearing punch-through, and damaged plates sustain less clean resonance. Paper, cardboard, hollow tin, brittle glass/clay, wood, concrete and water have separate transient and debris layers. These new impact sounds are authored, with distance, hearing protection, muting and voice limits preserved.

**Settings → Sound & space** separates Master, Your shots, Handling & footsteps, Target impacts, Other shooters, Wind & range ambience, and Echo & reverberation. Standard, Wide and Night modes adjust dynamics without changing the saved master slider. Existing preferences are retained as new defaults are added. A muted category gates both the direct sound and its reverberation, including tails already playing.

**The rack → select a firearm → Hear shot / choose a handling sound → Hear action** auditions the actual engine without changing ammunition or scoring. Stop, changing firearm/action, leaving the rack, returning to play, pause and backgrounding cancel pending playback appropriately.

The engine reuses decoded samples and stereo response buffers, caps one-shots at 64 sources and 16 complete voices, prioritizes player reports over nearby NPCs and quiet foley, and clears voices and reflection history on pause or background. A final compressor and soft output ceiling contain overlapping reports. No third-party audio request is made at runtime. The sample loader has bounded concurrency, timeout and failure fallback.

Meaningful engine, simulation-event, source and acoustic tests run with the game test command. Browser PCM and UI checks are maintained under `tests/`, with release evidence and remaining hardware listening checks recorded in [QA.md](QA.md).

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

Source modules separate target response and bounded damage history (`target-response.mjs`), impact sound plans (`impact-audio.mjs`), firearm state (`sim.mjs`), handling timelines (`handling.mjs`), breath (`breath.mjs`), equipment (`equipment.mjs`), binding migration (`bindings.mjs`), content, ballistic flight, range construction, firearm models, graphics policy, audio, effects, and the application controller. Keep future feature work aligned with the shared performance guide.
