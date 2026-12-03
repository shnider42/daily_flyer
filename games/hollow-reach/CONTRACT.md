# HOLLOW REACH module contract

Standalone browser ES modules, no external runtime dependencies. Source of truth lives in dist. Main owns DOM, input, audio and the main loop. Simulation owns world, collision, combat and progression. Renderer owns Canvas only.

## world.js
Export Game, WEAPONS (array {name,short,capacity}), getLimbPoints(enemy) => [{id,x,y,r,hp}], and MAP_BOUNDS.
`new Game({difficulty:'standard'|'story'|'nightmare', saved:null|object})`.
`game.update(dt,input)` with dt <= .033, input {moveX,moveY,aimAngle,fire,sprint,actions:Set<string>}. One-shot actions: reload,stomp,stasis,kinesis,interact,heal,rotate,weapon1,weapon2. Aim angle is radians world-facing; x right, y down. Fire and sprint are held.
`game.events` is an array main drains each frame; events {type,name?,text?,speaker?,duration?,x?,y?,value?}. Types: sound (name), message (text,speaker), checkpoint, death, complete. `game.save()` serializable checkpoint. `game.load(saved)` optional. `game.objective` => {title,detail,x,y}; `game.nearby` => {text,action:'interact'|...} or null. `game.progress` integer; `game.chapter` string. `game.stats` {kills,shots,severed,time}.

State accessible on Game:
- time, phase ('playing'|'dead'|'complete'), difficulty, power(bool), player
- player {x,y,a,hp,maxHp,stasis,maxStasis,stamina,maxStamina,weapon,ammo:[n,n],reserve:[n,n],medkits,reloading,flash,stomp,hit,move,rotate:bool,heldProp:null|object}
- rooms [{id,name,x,y,w,h,kind}], floors [rects], walls [{x,y,w,h}], doors [{id,x,y,w,h,open,locked}], props [{id,x,y,w,h,kind,hp,explosive,removed,angle}], pickups [{id,x,y,kind,amount,collected}], enemies [{id,type,x,y,a,hp,dead,limbs:{armL:n,armR:n,legL:n,legR:n},stasis,attack,hit,seed}], effects [{type,x,y,life,maxLife,a?,color?,radius?}], projectiles [{x,y,px,py,life,color?}], decals [{x,y,kind,angle,scale}], terminals [{id,x,y,kind,label,used}], logs [{id,title,text,found}], mapVisited set or array optional.
- renderer must tolerate missing optional fields and zero enemies. simulation uses explicit nonempty limb geometry for hit tests; render uses getLimbPoints.

## render.js
Export `Renderer` constructor(canvas, game, settings). `resize(width,height,dpr=1)`, `render(game,dt,{menu:false,map:false,aim:{x:screenX,y:screenY},pointerLocked:false})`, `screenToWorld(x,y)`, `worldToScreen(x,y)`. `settings` object mutable {brightness:1,shake:0.45,particles:1,zoom:1,reducedMotion:false,highContrast:false}; prefer internally capped backing resolution. Renderer public `camera:{x,y,zoom}`. Canvas uses CSS pixel coordinates. Menu may position camera above starting room; do not depend on main DOM. Can render map overlay from world properties.

## audio.js
Export Soundscape class. `start()` called by user gesture, `setVolume(n)`, `setEnabled(bool)`, `play(name,x=0,y=0)`, `update(dt,{danger,health,power,paused,player})`, `stop()`. Entirely original WebAudio, rich filtered layered sounds; no external resources; no chirpy chiptune. Robust if AudioContext unavailable.

## Experience
Working title HOLLOW REACH. Original world LACUNA station, player salvage technician Mara Venn, radio dispatcher ORA. Chapter 01 / THE WAKE. Initial task restore auxiliary power, recover transit key in records, reach tram in transit, with checkpoint at safe terminals. At least three distinct enemy behaviors, detachable limbs affecting function, cutter rotated alternate firing geometry, second weapon, stasis, kinesis explosive canisters, stomp, ammo/medical pickups, branching room exploration and finite ending.
Draw detailed industrial top-down spaces with walls, grates, shadows, colored practical lighting, windows and debris. Player readable cyan spine/light; enemies ivory/red silhouettes. Minimal serious typography/UI. Mobile two sticks with aiming independent of firing, separate deliberate fire button. Settings/action registry kept in main. No multiplayer claimed.


## v0.2.0 extensions

`visibility.js` owns pure `canSeePoint`, `getSightOccluders`, `isSightBlockingProp`, `hasSightLine`, and endpoint-aware ray polygons. All live visual information uses current geometry AND the view field. Remembered architecture cannot include props, enemies, corpses, loot, projectiles or effects. Brightness/contrast never expand visibility.

Game exposes `sideObjective` ({title, detail, x, y, complete}), `commsLog` (bounded 40 {text, speaker, time}), `blackout` (seconds), and persistent `pendingBreaches`. `message` events may include `priority:'urgent'`. `danger` is smoothed confirmed perception/recent harm, not a count of hidden alerted enemies. Saves retain `version:1` and add `contentVersion:2`; legacy migration merges only new authored content and retains existing state.

Soundscape `play(name,x,y,{occluded,diffuse,intensity}={})` applies occlusion before both direct and reverberated paths. `update` optionally accepts blackout. Main synchronizes pause/player state before draining audio events.
