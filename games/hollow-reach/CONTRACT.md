# HOLLOW REACH module contract

Standalone browser ES modules, no external runtime dependencies. Source of truth and the Render static publish directory are `games/hollow-reach/public/`. Main owns DOM, input integration, audio coordination and the main loop. Simulation owns world, collision, combat and progression; `audio.js` owns synthesis; the renderer owns Canvas presentation. Canonical reusable files live in `shared/game-ui/` and `shared/mobile-controls/`, with identical packaged copies under the game's public directory.

## world.js
Export Game, WEAPONS (array {name,short,capacity}), getLimbPoints(enemy) => [{id,x,y,r,hp}], MAP_BOUNDS, and REMAINS_LIMITS.
`new Game({difficulty:'standard'|'story'|'nightmare', saved:null|object})`.
`game.update(dt,input)` with dt <= .033, input {moveX,moveY,aimAngle,fire,sprint,actions:Set<string>}. One-shot actions: reload,stomp,stasis,kinesis,interact,heal,rotate,weapon1,weapon2. Aim angle is radians world-facing; x right, y down. Fire and sprint are held.
`game.events` is an array main drains each frame; events {type,name?,text?,speaker?,duration?,x?,y?,value?}. Types include sound (name), message (text,speaker), checkpoint, pickup, room, log, arrival, death and complete. `game.save()` returns a serializable checkpoint; `game.load(saved)` returns success as a boolean. `game.objective` => {title,detail,x,y}; `game.nearby` => {text,action:'interact'|...} or null. `game.progress` integer; `game.chapter` string. `game.stats` {kills,shots,severed,time}.

State accessible on Game:
- time, phase ('playing'|'dead'|'complete'), difficulty, power(bool), player
- player {x,y,a,hp,maxHp,stasis,maxStasis,stamina,maxStamina,weapon,ammo:[n,n],reserve:[n,n],medkits,reloading,flash,stomp,hit,move,rotate:bool,heldProp:null|object}
- rooms [{id,name,x,y,w,h,kind}], floors [rects], walls [{x,y,w,h}], doors [{id,x,y,w,h,open,locked}], props [{id,x,y,w,h,kind,hp,explosive,removed,angle}], pickups [{id,x,y,kind,amount,collected}], enemies [{id,type,x,y,a,hp,dead,limbs:{armL:n,armR:n,legL:n,legR:n},stasis,attack,hit,seed}], effects [{type,x,y,life,maxLife,a?,color?,radius?}], projectiles [{x,y,px,py,life,color?}], decals [{x,y,kind,angle,scale}], terminals [{id,x,y,kind,label,used}], logs [{id,title,text,found}], mapVisited set or array optional.
- renderer must tolerate missing optional fields and zero enemies. simulation uses explicit nonempty limb geometry for hit tests; render uses getLimbPoints.

## render.js

Export `Renderer` constructor(canvas, game, settings). `resize(width,height,dpr=1)`, `render(game,dt,{menu:false,map:false,aim:{x:screenX,y:screenY},pointerLocked:false})`, `screenToWorld(x,y)`, `worldToScreen(x,y)`. Additional render options include `paused`, `locator`, `minimap` and `mapChrome`. `settings` is mutable and includes brightness, shake, particles, zoom, reducedMotion, highContrast, quality, gore, corpseDetail, crosshairStyle, crosshairScale and aimColor. Renderer public `camera:{x,y,zoom}`. Canvas uses CSS pixel coordinates with separately capped backing buffers. Menu may position the camera above the starting room; do not depend on main DOM. Map presentation reads world properties.

## audio.js

Export Soundscape, DEFAULT_MIX, normalizeMix and acousticProfile. `start()` is called by a user gesture and returns an asynchronous success boolean; `setVolume(n)`, `setEnabled(bool)`, `configure(settings)`, `play(name,x=0,y=0,options={})`, `update(dt,{danger,health,power,blackout,paused,player,environment})`, `stop()`. Entirely original layered WebAudio; no external resources. Robust if AudioContext is unavailable.

## Experience
Working title HOLLOW REACH. Original world LACUNA station, player salvage technician Mara Venn, radio dispatcher ORA. Chapter 01 / THE WAKE. Initial task restore auxiliary power, recover transit key in records, reach tram in transit, with checkpoint at safe terminals. At least three distinct enemy behaviors, detachable limbs affecting function, cutter rotated alternate firing geometry, second weapon, stasis, kinesis explosive canisters, stomp, ammo/medical pickups, branching room exploration and finite ending.
Draw detailed industrial top-down spaces with walls, grates, shadows, colored practical lighting, windows and debris. Player readable cyan spine/light; enemies ivory/red silhouettes. Minimal serious typography/UI. Mobile two sticks with aiming independent of firing, separate deliberate fire button. The action registry belongs to `input.js`; the settings schema and migration adapter belong to `settings.js`; main binds them to the DOM and persistence. No multiplayer claimed.


## v0.2.0 extensions

`visibility.js` owns pure `canSeePoint`, `getSightOccluders`, `isSightBlockingProp`, `hasSightLine`, and endpoint-aware ray polygons. All live visual information uses current geometry AND the view field. Remembered architecture cannot include props, enemies, corpses, loot, projectiles or effects. Brightness/contrast never expand visibility.

Game exposes `sideObjective` ({title, detail, x, y, complete}), `commsLog` (bounded 40 {text, speaker, time}), `blackout` (seconds), and persistent `pendingBreaches`. `message` events may include `priority:'urgent'`. `danger` is smoothed confirmed perception/recent harm, not a count of hidden alerted enemies. This version introduced `contentVersion:2` while retaining save `version:1`; its additive migration continues in v0.3.0 below.

Soundscape `play(name,x,y,{occluded,diffuse,intensity}={})` applies occlusion before both direct and reverberated paths. `update` optionally accepts blackout. Main synchronizes pause/player state before draining audio events.

## v0.3.0 interface and presentation

`settings.js` exports SETTINGS_TABS, SETTINGS_FIELDS, normalizeSettings and resetSettingsSection. The standard category order is Display, Interface, Audio, Controls and Touch controls, followed by Horror. Preserve valid old settings, two-slot bindings including explicit empty slots, touch preferences and browser-local checkpoint keys. A section reset only restores that section; it never clears progress. Main applies menu/HUD/subtitle sizes independently, HUD background opacity, standard/compact HUD, aim-marker choices, and Simple/Moderate/Expert guidance. Environmental sound captions contain no exact positions or enemy counts; Expert hides combat hints.

`shared/game-ui/preferences.mjs` owns schema-driven markup, value normalization and keyboard/click tab navigation. `shared/game-ui/game-ui.css` owns common layout and `--dfe-ui-*` visual tokens. The game retains its industrial horror skin, gameplay actions, persistence and preview callbacks. Native slider elements remain stable during dragging. Package canonical sources with `node scripts/sync-game-ui.mjs games/hollow-reach` and verify with `node scripts/sync-game-ui.mjs --check games/hollow-reach`, from the repository root. Served copies live in `public/dfe-ui/`; do not hand-edit them. Touch geometry and ownership remain in the separately packaged mobile-control primitives. This is Hollow Reach's adoption, not a migration of the reference games.

### Rendering and scheduling

`render-budget.js` exports renderBudget, AutoResolution and FrameTelemetry. Quality values are `auto` (default), `balanced`, `performance` and `high`. Balanced allows 1,440,000 main pixels / 420,000 light pixels; Performance 960,000 / 260,000; High 2,800,000 / 700,000. Auto starts at Balanced and can step down to 1,100,000 / 320,000 and 820,000 / 240,000. Viewport/device scale may produce smaller buffers. Automatic resolution uses sustained pressure and delayed recovery; it never changes sight, AI or damage. DOM text is independent of the scene buffer.

The renderer crops static/memory atlas draws, caches ordinary props, settled remains and decals, and reuses a bounded soft-light sprite cache. Every live layer still obeys current geometry and view; architecture-only exploration memory is unchanged. Stats expose backend, actual backing/light dimensions, quality/auto tier, draw phases, rolling cadence, frame-time p95 and long-frame count. They are measurements, not a frame-rate guarantee.

`frame-timing.js` exports frameStepPlan(seconds), which caps elapsed catch-up at .16 seconds and splits it into at most five updates of at most .032 seconds. One-shot actions run only on the first substep. Main limits passive drawing to 30 Hz and skips drawing while the document is hidden; input is cleared on the established lifecycle boundaries.

### Remains, combat feedback and saves

Enemy fields add `wounds`, `bleedCooldown`, `lastImpact` and optional `remains:{age,pose,crush,fall,settled,vx,vy,spin,source,landed}`. Dead enemies remain in `game.enemies`. Nonblocking crew remains are props with `kind:'body'`, pose, suit, seed and optional expansion version. Detached-limb decals can carry age, settled, vx, vy and spin; blood-pool decals carry age/growFor. Death and limb movement settles within .7 seconds; pools grow for up to six seconds. Corpse crushing is capped at two visual changes and gives no additional loot or kills.

REMAINS_LIMITS bounds decals at 192 and transient effects at 120. `addDecal` discards decorative spatters before detached parts. `remains.js` exports pure drawRemains, drawDebris and drawWoundOverlay functions. They accept `gore:'full'|'reduced'|'off'` and `corpseDetail:'detailed'|'simple'`; settings do not mutate world state or hide functional missing-limb silhouettes. Acid impact effects carry `material:'acid',gore:false` so reducing blood preserves projectile feedback.

`game.combatFeedback` is null or `{text,tone,remaining}` with a 1.5-second lifetime. Target-derived feedback uses current canSeePoint; hidden damage cannot create sever/kill confirmations or corresponding radio messages. Player-resource feedback needs no target. Feedback is transient and clears on load.

Current saves retain `version:1` and use `contentVersion:3`. Migration merges only newly authored expansion objects that are absent from older saves; existing enemy, loot, door, equipment and objective state survives. Restored corpses/limbs retain appearance and become settled without replaying impact sounds. There is no cloud synchronization.

### Audio extensions

`configure` accepts effectsVolume, ambienceVolume, musicVolume, suitVolume and stereoWidth in [0,1], dynamicRange (`full`, `balanced`, `night`), and optional gore. Both direct output and reverb sends follow their source bus. Stereo changes update current voices. `game.acousticEnvironment` returns the current room kind; sound events may include environment, material, intensity, weapon and bus. Main forwards those fields with occlusion. Material examples are rubber, grate, metal, composite and flesh.

New cues include impact, bodyfall, creature_death, body_crush, crate_break, reload_latch and suit_breath. The latch follows actual ammunition transfer; exertion breathing follows player stamina with gradual recovery. Slow bed automation is scheduled at 20 Hz; transient voices are capped at 40 and disposed after their finite lifetime. Pause gates the mix, mute preserves individual levels, and intentional settings previews can temporarily open the audio gate without advancing gameplay. Graph tests do not establish subjective listening quality.
