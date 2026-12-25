# DFE Pocket Racing

Race solo or with 2–4 drivers in a private room. Pick Formula, Stock, Le Mans Prototypes, ATVs, Rally, Tuners, Bikes, Pods or circuit Chariots on any of 17 circuits. Mix the nine classes in **Total Chaos**. The separate Circus Aurelia arena supports solo play and private races for 2–8 players.

| Start a race | Circuit | Driving tip |
| --- | --- | --- |
| [Tuners](https://dfe-pocket-formula.onrender.com/?series=tuner&track=suzuka) | Suzuka · 5.81 km of asphalt | Unwind the steering as boost builds on the way out of the Esses. |
| [Le Mans Prototypes](https://dfe-pocket-formula.onrender.com/?series=prototype&track=endurance) | Port Lumière · 7.61 km of harbor asphalt | Carry speed through the sweepers and straighten the car before braking under the quay lights. |
| [Pocket ATVs](https://dfe-pocket-formula.onrender.com/?series=atv&track=mesa) | Red Mesa · 3.12 km of desert dirt and sand | Line up straight for both jumps and let the wheels settle before turning. |
| [Rally](https://dfe-pocket-formula.onrender.com/?series=rally&track=forest) | Pine Ridge · 4.68 km of asphalt, gravel and dirt | Brake on the pavement before the gravel starts. Feed power back in as the forest switchbacks open up. |

Tuners, Prototypes, ATVs and Rally start with 12 vehicles and also offer grids of 6 or 22 in **Race setup**. Formula offers the same sizes and defaults to 22. Stock defaults to 33 cars. Hosts can switch off AI for a private field of two to four drivers in each circuit series. Timed sessions put one vehicle on track. Solo driving runs in the browser, with optional online timing records.

Serve `public/` at the web root. Install the race server dependencies with `npm ci --prefix games/pocket-formula/server`, then test from the repository root with `node --test games/pocket-formula/test/*.cjs games/pocket-formula/server/*.test.cjs`. See the [Spruce Run stage measurements](test/stage-performance.md), [Pine Ridge rally measurements](test/motors-performance.md), [four-player pod measurements](test/worlds-performance.md), [four-player Chaos AI check](test/chaos-ai-performance.md), [performance measurements](PERFORMANCE.md), [four-player recovery tests](test/trackside-performance.md) and [DFE game performance guide](../../docs/3d-game-performance.md). The Render service uses `feat/pocket-formula` and only publishes `games/pocket-formula/public`.

## Tuners

Select **Tuners → Choose car**. Start with the Supra Mk4 Turbo at Suzuka, then try the same corner in the Viper. For the mixed grid, use [Total Chaos → Vehicle → Tuners](https://dfe-pocket-formula.onrender.com/?series=chaos&vehicle=tuner). Your model follows you between the two garages. Choose a different car in the lobby before the host launches. Each player can pick the same car. AI drivers use the other models before repeating one. A chevron marks your car in traffic.

| US car and reference | Power | Torque | Drive | Gears | Driving tip |
| --- | ---: | ---: | --- | ---: | --- |
| [1993 Toyota Supra Mk4 Turbo](https://www.caranddriver.com/reviews/a15142755/toyota-supra-turbo-instrumented-test/) | 320 hp | 315 lb-ft | RWD | 6 | Squeeze the throttle as the second turbo comes in. |
| [1997 Dodge Viper GTS](https://www.motortrend.com/reviews/1997-dodge-viper-gts) | 450 hp | 490 lb-ft | RWD | 6 | Straighten up first. A sudden burst of torque can spin the car. |
| [2004 Subaru Impreza WRX STi](https://www.edmunds.com/subaru/impreza/2004/wrx-sti/st-100281017/features-specs/) | 300 hp | 300 lb-ft | AWD | 6 | Get on the gas early, then ease off if the front runs wide. |
| [2006 Mitsubishi Lancer Evolution IX](https://www.edmunds.com/mitsubishi/lancer-evolution/2006/sedan/st-100530521/features-specs/) | 286 hp | 289 lb-ft | AWD | 5 | Try a late braking point and a tight apex. |
| [1993 Mazda RX-7 FD](https://grassrootsmotorsports.com/articles/buyer-guide-third-generation-fd-chassis-mazda-rx-7/) | 255 hp | 217 lb-ft | RWD | 5 | Catch slides early in the light rotary coupe. |
| [1996 Nissan 300ZX Twin Turbo](https://consumerguide.com/used/1990-96-nissan-300zx/) | 300 hp | 283 lb-ft | RWD | 5 | Give the heaviest car in this field room to slow down. |
| [2000 Honda S2000](https://www.caranddriver.com/reviews/a15142081/2000-honda-s2000-archived-test-review/) | 240 hp | 153 lb-ft | RWD | 6 | Downshift before the corner to keep the revs up. |
| [2001 Acura Integra Type R](https://www.edmunds.com/acura/integra/2001/type-r/features-specs/) | 195 hp | 130 lb-ft | FWD | 5 | Ease off the gas to recover steering grip. |

The car data starts from stock US manual models. Weight and wheel power affect acceleration, and mass and dimensions affect contact. Shift speeds, drivetrain losses, boost response, grip, brake force and speed caps are approximations for this game. The mixer uses the existing engine profiles with model-specific gearing and redlines. No automatic stability correction is applied to the Viper. The simulation keeps the series' normal tire choices and damage levels.

AI racers brake for road-car speeds. Rear-drive rivals back off during a slide, with more aggressive drivers waiting longer. Other drivers leave extra space for a sliding car. The shared grid reserves room near on-foot starters for smaller vehicles. Theft in Chaos transfers the actual car, including boost pressure, damage and tire wear. Weapons, police and theft stay in Chaos.

The nine racing classes have separate boards. All eight Tuners compete together with no performance handicap. Each verified ghost records the model for server replay. A solo championship resumes with the same model. For a direct start, append `&tuner=viper` to `?series=tuner` or `?series=chaos&vehicle=tuner`. Available values are `supra`, `viper`, `sti`, `evo`, `rx7`, `z32`, `s2000` and `integra`.

See the [driving tests](test/tuners.cjs), [room tests](server/tuners.test.cjs), [rendering and server measurements](test/tuners-performance.md) and [performance guide](../../docs/3d-game-performance.md).

## Point-to-point rally

Pick **Rally → Rally stages** or choose a road under **Stages & circuits**. Start from rest and race to the checkered banner. Two timing gates mark cumulative splits. Compare them against your fastest completed run on this device or a rival who has crossed the same gate. Stage times stay separate from the circuit leaderboards.

| Stage | Terrain | What to listen for |
| --- | --- | --- |
| [Spruce Run](https://dfe-pocket-formula.onrender.com/?series=rally&track=spruce) · 3.54 km | Forest gravel and dirt | Two jumps and a tight pair of hairpins after the first crest |
| [Copper Wash](https://dfe-pocket-formula.onrender.com/?series=rally&track=arroyo) · 4.20 km | Desert dirt and sand | Three jumps with the biggest launch in the middle |
| [North Sound](https://dfe-pocket-formula.onrender.com/?series=rally&track=fjord) · 4.86 km | Coastal asphalt and gravel | A jump on the loose middle section and a fast paved finish |

The co-driver calls upcoming turns, jumps and changes of surface. **Left one** is a very tight left, **right six** is a fast right, and **into** links turns with little recovery space. The faster you travel, the earlier the warning. Distances are in meters. In **Race setup** choose **Voice + notes**, **Notes only** or **Off**. The volume control is independent of the Stock spotter. Rally crews also get calls at Pine Ridge and Red Mesa. The [voice bank](test/codriver-audio.md) plays locally with browser speech as a fallback.

Solo and two-to-four-driver runs use medium damage and a single pass without pits. Everyone starts on the same signal. Rivals appear as non-contact cars, so a crashed car cannot block the stage. Each driver picks tires, transmission and co-driver settings independently. Room timing and results come from the server. AI grids, pit strategy and on-foot activities stay on the circuits.

## Race menu

Pick a series across the top. The illustrated circuit button opens all 17 tracks. **Race setup** opens the other tab for laps, grid, driver, transmission, starting tires and damage when those choices apply. **Vehicle** changes your ride in Total Chaos and **Chassis** opens the pod lineup. Start a race directly or choose Multiplayer to host or join a room.

The main menu and pause screen both have **Controls** for zoom, touch layouts and HUD visibility, and **Settings** for camera, graphics, sound and steering or controller tuning. Use the arrows or D-pad to move between buttons. Escape or B / Circle goes back one level. On a paused solo run, **Resume** continues driving, **Restart** resets the run and **Exit race** returns to the grid.

Display preferences are personal and leave AI behavior and leaderboard eligibility unchanged. See the [browser checks](test/navigation-browser.js) and [four-player display measurements](test/navigation-performance.md).

## Race formats

Select **Event** below the circuit to pick a mode, rules and race event. All ten circuit series share the same track list. The Circus Aurelia arena keeps its own rules. Race format and private room settings are player choices. AI drivers follow the selected conditions.

- **Competitive** fixes damage at Medium and disables trackside interference. Retired players can still spectate. Pick Hot Lap, Sprint or Time Trial for a verified leaderboard attempt.
- **Casual** allows adjustable damage and a Trackside switch. Selecting **On foot** starts an ordinary race with activities enabled.
- **Total Chaos** mixes the classes, opens all activities and has [separate per-circuit records](test/feats.md) for escapes, flight distance, wrecks, rescues, active pursuit time and vehicle thefts. These are player-reported scores. The sharing setting also applies here. AI never posts a result.

Choose [Endurance](https://dfe-pocket-formula.onrender.com/?series=pod&event=endurance) for changing weather, night racing and refueling over 3, 5 or 10 laps. [Junkyard Grand Prix](https://dfe-pocket-formula.onrender.com/?series=stock&event=junkyard) starts the grid with random damage. [The Great Escape](https://dfe-pocket-formula.onrender.com/?series=chaos&event=escape) is one lap with an escalating police pursuit. See the [event and strategy guide](test/events.md).

### Championship

Choose **Championship** to start a competitive three-round cup. The opening circuit is yours. The remaining rounds use the first two different circuits from Mugello, Suzuka and Spa. The first ten classified places earn 25, 18, 15, 12, 10, 8, 6, 4, 2 and 1 point. A DNF scores zero. A solo round classifies the remaining field by running order when you finish or accept retirement. The result screen shows the leaders and your score. To resume on the same browser, choose Championship with the same opening track, class, driver, pod or tuner model, grid size and lap count.

In a multiplayer cup the server scores human finishers by overall place when the heat ends. The room keeps its code, advances to the next track and shows each seat's total in the lobby. Reconnecting to a reserved seat preserves points. Replacement drivers start at zero. Ending a heat early cancels that round. Applying new race settings or starting another cup after the final clears the previous standings.

### Trackside

Use **Actions → Trackside**, the **/** shortcut or the Trackside button after retirement. In a solo game the picker pauses the action. An online race continues while the picker is open. To get a ride, stop and step out first or wait for the wreck to settle.

- [Drive a service vehicle or single-rider bicycle](test/fleet.md). The safety car, tow truck, fire engine, ambulance and bicycle are available in Casual and Total Chaos. The police cruiser and helicopter join the fleet in Total Chaos. Tap the action beside **Hop out** or press **E**.
- [Take a job after retirement](test/roles.md). Marshal, help a pit crew or follow the race as a commentator. Use **[** and **]** to change drivers, **C** to switch cameras and **Y** to send a report or prepare a stop. AI can volunteer to marshal or assist a stop. Choosing cameras and broadcasting commentary are human spectator controls.
- [Launch a parachute or invade the track](test/stunts.md). Deploy from an airborne Comet or launch on foot. Steer toward a clear landing and flare close to the ground. In Total Chaos try to reach the orange target before security catches you. AI uses the same landing and crossing rules.

Run `node test/meeting-browser.js` with Playwright installed for mobile and desktop navigation checks. See the [release performance checks](test/meeting-performance.md).

## Controls and view

Open **Controls** in the setup or pause menu, press **I**, or choose it in **Actions** on the track. Chariots offers Controls from the arena HUD and Options. Your browser remembers these settings across the circuit series and the arena. A solo race pauses while you adjust the panel. Online, the race keeps moving and your controls go neutral.

- **Side by side** puts the steering pad on the left. **Left pedals** swaps the thumb groups without reversing steering. **Stacked** puts the accelerator above the brake. You can slide between pedals while steering. On foot the movement pad follows the steering side.
- **Wide steering** gives both thumbs proportional control. Start in the middle of the bottom slider to go straight. The further you slide toward either end, the harder you turn. Slide up on the right for more power or down to brake. In the arena, slide up to surge and down to rein in. Release either slider to center it without letting go of the other. On foot, the usual running stick takes over.
- **Steering width** appears in Controls when you choose Wide steering. It defaults to 100% and shrinks toward the left down to 60% for shorter reaches. The endpoints always give full lock. Switching back to a compact layout restores your previous steering sensitivity and centering mode. Width and layout are saved in this browser and shared with the arena.
- Change button size and opacity, display opacity, map size and map opacity independently. The **Track map** and **Extra details** switches are independent. Restore defaults resets this panel and leaves steering, bindings and audio alone.
- The camera starts at **100%**, the former 75% view. Choose **75–190%** on the slider. A saved old default of 100% gets the new default. Other saved zoom levels use the nearest five-point equivalent. The widest views can limit zoom-out to keep the visible road within the renderer. Use **+**, **−** or the mouse wheel in play. **Backspace** restores 100%. In the arena use D-pad up/down for zoom, left to reset and right for Controls.
- On the circuit, the lime arrow follows you on foot, in a ride or as a passenger. Stunt Park switches to its own map with the next hoop in gold. In the arena, the map distinguishes your runner from your cart.

### Actions on the circuit

Tap **Actions**, then tap a choice. You can also drag from the button to a choice and release. The controls for steering, pedals, movement and time-sensitive actions remain on the track. On foot, **Gear** opens the rescue, Comet and music controls. **Activities** includes the flag, helmet, ride, camera, beach ball and scooter, plus football in Total Chaos. In a Comet, **Stunts** includes the park and eject. Camera and zoom stay on the top arc of the main wheel.

Tap **Tab** to browse, use arrows or scroll, and press Enter to choose. You can also hold **Tab**, aim with the mouse and release. Desktop driving keeps position, lap, speed, camera, ignition and available pit actions in view. On foot, open **Gear** for rescue equipment, stunts or music. **Escape** cancels. On a controller, hold **View** on Xbox or **Share** on PlayStation and aim with the look stick or step with the D-pad. Release to choose, or press B / Circle to cancel. The Actions button shows the available binding after a remap. Quick taps still toggle Gear on foot. Existing keyboard shortcuts work without the wheel. These interface changes are player preferences. They add no simulated action for AI drivers.

Use `node test/controls-browser.js` with Playwright installed for a local integration check. Set `CHROMIUM_PATH` to use an existing Chromium binary. The test reports cover [wide steering](test/wide-performance.md), [circuit controls](test/controls-performance.md) and [arena controls](test/arena-controls-performance.md).

## Transmissions

Choose **Race setup → Transmission** before a race or timed session. In a private room, each driver can choose in the lobby. The browser remembers your choice per vehicle class and locks it for the run. Add `&transmission=auto`, `&transmission=sequential` or `&transmission=clutch` to a race link to try a mode without saving it. Changing the selector saves your preference.

Formula has eight gears, prototypes seven, Rally and Bikes six, and Stock and ATVs five. Tuners use five or six gears depending on the model. Pods and chariots have no selectable gearbox. **Automatic** is the default. AI drivers use automatic shifts and receive no manual shift or launch bonuses.

| Manual controls | Down one gear | Up one gear | Hold clutch |
| --- | --- | --- | --- |
| Keyboard | Comma `,` | Period `.` | Shift |
| Touch | − | + | Clutch |
| Xbox | X | B | LB |
| PlayStation | Square | Circle | L1 |

On touch, hold **Clutch** and tap a paddle, or slide one thumb from **Clutch** toward **−** or **+** and release. On a controller, **D-pad down** controls ignition in every transmission by default. **D-pad up** opens pit strategy in either manual mode. Check the gear display for your saved shift and clutch buttons. A missed shift may cut power briefly. The ignition stays on.

- **Sequential** handles the clutch and matches revs on downshifts. Tap up when **Shift now** appears at 88–98% RPM. A clean change cuts power for less time and helps you accelerate in the next gear.
- **Manual + clutch** rewards a clean start. Hold the clutch, pulse the accelerator to **50–82% RPM** and release the clutch at lights out when the HUD says **Launch ready**. Low revs bog the engine. High revs spin the wheels. You can also start on the accelerator alone at a slower pace.
- Hold the clutch for each manual change. Lift briefly as you shift up at **88–98% RPM**. On downshifts, blip the accelerator to raise the revs. Watch for **Release** before letting the clutch out. A good match gives the strongest acceleration. Skipping the clutch interrupts power and leaves you in the old gear. A poor match jolts the vehicle and costs speed.

A clean shift into top gear raises the top-gear speed limit by **1.8%** in Sequential and **5%** in Manual + clutch. Drag, hills, grip and damage still determine how fast you can go.

Shift too early and the engine struggles to pull. Stay in a low gear too long and you hit the limiter. Lifting brings engine braking. Brake before downshifting or the gearbox can reject the change to prevent overrevving. After about 0.8 seconds stopped in a high gear with the clutch out, anti-stall selects first. Rolling starts and pit exits select a gear for your speed.

## Surfaces and jumps

A change in surface affects how well each vehicle turns, accelerates and brakes, how far it slides and how quickly it loses speed when coasting. AI drivers look ahead to surface changes and adjust their pace and braking. Everyone uses the same grip rules.

- **Asphalt** suits Formula cars and prototypes. The prototype gains downforce as speed builds on pavement. All-wheel-drive rally cars still handle well here.
- **Dirt and gravel** let rally cars put power down much earlier than Formula cars or prototypes. Stock cars cope better than those two, but still need extra braking distance. Motorcycles lose grip too. Chariots handle packed dirt well.
- **Sand** rewards the knobby tires on the quads from [Pocket ATV](../pocket-atv/README.md). Their lower top speed matters less in tight, loose corners. Trackside gravel traps are deeper than a graded gravel road. Both quads and rally cars can recover more easily than road racers.
- **Jumps** at Red Mesa take the tires off the ground. While airborne, you cannot steer, brake or accelerate. Hard landings scrub speed, especially in road cars. ATVs lose less speed on touchdown.
- **Pods** hover over surface changes, grades, jump lips, oil slicks and gravel traps. They still have to dodge barriers and traffic, and leaving the course still invalidates a timed lap.

### Handbrake and drifting

In a Formula car, Stock car, prototype, tuner or rally car, turn into a tight corner and give the handbrake a short tug. Press **Space**, use **A / Cross** on the controller or hold **Handbrake** on screen. Choose **Handbrake / boost** in the driving layout to change the controller button. On touch you can slide from Accelerate to Handbrake and back with one thumb.

Release the handbrake before the nose reaches your exit line. The rear keeps swinging even after the wheels unlock. Steer briefly against the slide and ease back onto the accelerator. A quick lift or a dab of brake puts weight on the nose and helps the car rotate. Power can sustain a slide, but with the clutch down it cannot drive the wheels. Hold too long at speed and the car carries its rotation into a spin. Holding the handbrake costs speed and wears the rear tires. A straight pull slows the car to a stop without selecting reverse. Karts and grounded bonus cars can also slide on loose surfaces and keep their normal action buttons.

Try [Pine Ridge](https://dfe-pocket-formula.onrender.com/?series=rally&track=forest). Turn sharply under power on dirt or gravel and the rear will step out even without a handbrake. The car can point into the corner while momentum carries it wide. Watch the rear tracks and the angle of the body against the road.

**Rally** tires give rally cars more bite under power, better braking and faster recovery on dirt, gravel and sand. They give up 4% of baseline grip on asphalt compared with Medium. Choose a set in Race setup or at the pit box. The first Rally setup uses this compound, and the garage keeps any saved road-tire choice. Total Chaos remembers separate settings for rally cars and other vehicles.

Bolder AI drivers use short handbrake taps on clear loose switchbacks. They skip them near traffic, runners or incidents, under yellow and with damaged tires. Approach speed, driving style and cooldown vary between drivers. Following cars allow extra room for a swinging tail. AI rally crews fit Rally tires for Red Mesa and Pine Ridge.

## Bikes and Pods

[Pocket Bikes](https://dfe-pocket-formula.onrender.com/?series=bike) and [Pocket Pods](https://dfe-pocket-formula.onrender.com/?series=pod) each support all 17 circuits, 6, 12 or 22 starters, on-foot starts, three timed formats and 2–4-player rooms. The default field is 12. On straights, hold **Space**, the controller jump button or **Wheelie** / **Boost**. Ease off before turning. AI drivers use the same energy limits and account for traffic.

Regular circuit rules apply. Stop and turn off the ignition to dismount. Riders can be thrown by impacts, and pod turbines can fail. Both classes can drive into the [pits](#pit-stops) during a race. Bike kicks, police, vehicle theft, firearms, oil and traps stay in Total Chaos. Existing Formula and Stock trackside activities remain available.

### Riding at the limit

Try [Mugello](https://dfe-pocket-formula.onrender.com/?series=bike&track=mugello) for a fast braking zone or [Pine Ridge](https://dfe-pocket-formula.onrender.com/?series=bike&track=forest) for a change of grip. The bar above the speedometer shows which way the bike leans. Amber means the tires are getting loaded and red signals a risk of falling. Tire sounds, handlebar movement and vibration on supported controllers give you other cues.

| What you feel | What to do |
| --- | --- |
| The front starts slipping as you brake into a turn | Ease the brake and reduce lean. If the front folds, the bike slides out underneath you in a **lowside**. |
| The rear steps out under power | Let the bike stand up and roll off the throttle gradually. If the rear suddenly catches during a big slide, a **highside** can pitch the rider over the bike. |
| The bars start shaking after a rough landing or fast changes of direction | Keep the steering steady. Rapid corrections at high speed can feed the wobble. Set the front down straight after a wheelie. |
| You run onto loose dirt or gravel | Reduce lean and give the tires room to slow you down before turning back. A gravel trap is more punishing than a dirt track. |

A fall separates the rider and bike. They coast, tumble and slow down independently. The bike remains a collision hazard and triggers local yellow flags. If the machine survives, the rider automatically picks it up where it stopped. The race clock keeps running. A fall invalidates a timed lap. Heavy impacts still use the existing damage, ejection and medical systems.

Solo riders and multiplayer rooms use the same handling. The server sends the fall, rider pose and recovery to each seat, including anyone reconnecting. AI riders budget grip for bends, ease their controls when unsettled and hold off on a wheelie or a Chaos kick until the bike is stable. Their reaction thresholds vary with aggression. No extra control bindings are needed.

### Choosing a pod

Pick a chassis under **Chassis** on the starting screen, in Race setup or in a multiplayer lobby. In Chaos, select Pod first. Each driver controls their own selection. Changing tracks, rematching or reconnecting keeps your choice. A stolen pod keeps its chassis, damage and energy. AI pilots use the same turbines, choose different opportunities to boost and hold back in traffic.

| Chassis | Speed cap | Full boost | Best use |
|---|---:|---:|---|
| Vector | 450 km/h | 3.6 s | Forgiving balance through a mix of bends and straights |
| Dart | 410 km/h | 2.9 s | Late braking, quick direction changes and fast recharge |
| Hammer | 425 km/h | 5.0 s | Reinforced turbines and sustained boost, with longer braking distances |
| Tempest | 497 km/h | 2.5 s | Maximum straight-line speed with a long wait for a full recharge |

The garage shows rounded caps and recharge time from empty, including the 0.7 s delay after boosting. Braking speeds up recharge. All four compete on the same pod leaderboard. Add `&pod=vector`, `&pod=dart`, `&pod=hammer` or `&pod=tempest` to a pod race link to suggest a starting model.

### Backing out of trouble

In any circuit class, brake to a stop and keep holding for just over half a second. The gear indicator changes to **R**. Steer while backing out. Release the brake to slow down or press the accelerator to stop and drive forward. Use **S** or **↓**, the mapped brake trigger, or **Brake** on touch. A kart uses the same hold. A motorcycle paddles back slowly, and a horse team on a mixed grid takes short steps back. The standalone arena keeps its rein and dismount controls.

Drivers check for gaps on both sides of stopped traffic. If a car is too close to turn away, its driver checks behind, backs up a few metres when clear and tries again. An approaching car, someone on foot or a trap can interrupt that move. A blocked road can still force a wait.

## Total Chaos

[Total Chaos](https://dfe-pocket-formula.onrender.com/?series=chaos) lets all nine classes share a starting grid. Choose any of the 17 circuits, a race or on-foot start, and 6, 12 or 22 starters. The default field has 12. There are no class handicaps or separate podiums. All drivers use the same lights, lap counter, barriers and local yellow flags. Mixed times stay off the single-class leaderboards.

| Ride | How to play |
| --- | --- |
| Formula | Carry speed through turns. Protect the wings in traffic. |
| Stock | Draft behind any class. Two stock cars can bump-draft together. |
| Le Mans prototype | Use the long gearing on paved straights. Leave extra room to slow down on dirt. |
| ATV | Hold a tight line through sand and straighten up before a jump. |
| Tuners | Pick one of eight road cars. Ease into the throttle in the Viper. |
| Rally | Use all-wheel drive to accelerate out of gravel bends. |
| Chariot | Hold Space for a surge. Steer and press it at speed to bash sideways. Release to recover stamina. |
| Motorcycle | Lean into turns. Hold Space on the straight to wheelie. Steer and press Space to kick a rival alongside you. A badly timed wheelie can throw you off. |
| Pod | Hold Space for extra thrust. Brake to recharge faster and anticipate drift from the turbines. |

On a gamepad use the mapped jump button. On touch, hold **Surge / Bash** or **Boost** to accelerate and use the ability with one thumb. Every class can drive into the [pits](#pit-stops). Chariots, pods and motorcycles use their own energy reserves. Stop and get out with **F**. Use **E** first to leave a locked ride. The full trackside controls below work with all nine rides, including the kart, Comet, rockets, rescue and medic. Only the assigned racing machine advances laps.

Choose **Multiplayer** and share the private link. Two to four players can pick rides independently before the host starts, including duplicates. AI fills the remaining places unless the host selects **Players only**. All arena-specific objectives, including the laurel competition and the spare team lane, remain at Circus Aurelia.

### Football in Total Chaos

Start [on foot](https://dfe-pocket-formula.onrender.com/?series=chaos&mode=foot) or stop and step out. Leave your hands free. Choose **Actions → Activities → Football** to throw a pass, or choose **Start 5v5**. Both choices also appear in **Actions → Trackside**.

- **Play catch** with another runner anywhere on the live circuit. Face them and throw. The pass leads moving receivers. Stand under the landing ring for an automatic catch, or run over a loose ball. An available driver on foot can throw it back after a short reaction delay. Someone giving aid or carrying supplies will keep working. If nobody is in range, a practice partner joins in.
- **Start or join 5v5** near the middle of a clear stretch. Cyan attacks up the track and Orange attacks down. Friends fill alternating teams. Up to four human racers can play together. Football players fill the remaining spots even in a players-only race. Only a person can start a match.
- **Line up.** Look for **YOU** and the numbered receiver in lime. The teams line up automatically and wait for the quarterback. When you have the ball, take your time and press **Snap** once. A computer quarterback counts down for two to three seconds. Cars keep racing the entire time.
- **Run or throw.** Pick a receiver before or after the snap. Moving doesn't change your target. Press **Throw** to pass to the highlighted player. If that player goes down, select another. As a receiver, get open and press **Call** to request the ball. The quarterback decides whether to throw. On defense, tag the runner or intercept and run it back.
- **Regroup.** A tag, incomplete pass, out-of-bounds run or expired clock ends the down. The scoreboard shows the result and who has the next snap. You have four downs to reach the end zone, with 14 seconds and one pass per play. A touchdown adds one point. First to two wins. The final score stays up for six seconds. Football has its own score and leaves racing times and standings alone.
- **Leave 5v5** from Actions or get back in your car. A substitute takes your spot. The last player out closes the field. Serious injuries can still require a rescue after the game ends.

| Action | Keyboard | Xbox | PlayStation | Touch |
|---|---|---|---|---|
| Start, join or leave | X | Actions | Actions | Actions |
| Snap, then throw on a separate press, or call as a receiver | B | LB | L1 | Snap, Throw or Call |
| Cycle eligible receivers | V | X | Square | Next WR |

The table uses default controls. Controller remaps follow the activity and pit buttons. AI players wait for the snap and react at different times. The AI quarterback checks for separation, shows a target before releasing, and can run if everyone is covered. A call gives an open teammate priority. Defenders cover routes, rush, intercept or chase a fumble. Racing drivers keep their cars and try to avoid runners.

### Stretcher calls

For a serious hit in Total Chaos, use **Call AI medic** (**R** or the mapped jump button) while down. A runner within 30 m can also use **Call medics** (**Shift+R**) for a nearby casualty. The room selects the nearest serious injury still awaiting a crew. A second call for the same incident won't create a second car. A nearby AI volunteer may radio ahead on the way to assist. Fallen NPCs, including football players, stagger their own calls to avoid flooding the track with vehicles.

A hit at 22 m/s or more, a full knockdown, or a second impact sends two paramedics with a stretcher. They wait for the tumble to stop, lift the patient, carry them to the shoulder and set them down with three seconds of protection. A collision can interrupt the carry and trigger a replacement crew. A teammate can still revive the patient before the lift. Ordinary falls retain the single-medic response.

See the [football and multiplayer performance checks](test/football-performance.md).

### Other drivers

Drivers with a clear line can take a shot or fire a short burst. There is time to dodge after they take aim. Some prefer to drop a hazard in front of a pursuer. Roughly one in five focuses on the race unless provoked. Drivers can call a patrol, attract police attention and resist a theft. They avoid firing into rescue scenes. A driver on a damaged bike or with a weakened horse team is less likely to risk a kick or bash.

The first few seconds are clear of AI gunfire and traps. AI drivers give a recent target time to recover, leave room between traps and share a limit of one active mine and three additional police units across the field. Player police levels and loadout limits are unchanged.

A driver stranded near a wreck may wave a flag, fetch a repair kit, put out a fire, drag someone to safety, revive them or call a medic. Some try for an unattended ride, take a kart or Comet for a run, or head for the rail. A driver may join in with a ball or instrument during an on-foot start. A stranded driver at the rail can flag you down for a short lift. You choose whether to accept. Healthy drivers keep racing. Only racing vehicles earn laps. The separate Stunt Park remains player-controlled.

A motorcycle leaves one narrow tread. A pod under boost or hard braking leaves heat scars below the working turbines. Small hoofprints fade behind the remaining horses on both circuits and arena sand.

### Chariot and pod damage

A chariot gallops at about 18 m/s and sprints at 26 m/s on flat ground. It absorbs most of a collision with a car or a pod. A front hit can release one or more horses. A side hit can cost a single wheel. Either loss slows the team and pulls it off course. Losing the whole team or both wheels ends the run.

A rider can go flying while the team runs on for up to 3.75 seconds. It can still collide with traffic but cannot earn an unattended lap. Get revived, then return to the stopped cart or find another ride. In the standalone chariot arena, harness and wheel damage also affect racing and remounting.

The balanced Vector can reach 125 m/s under boost. Each turbine has its own health. Lose one and the pod pulls to that side and loses boost. Lose both and the pod is out. Chariots and hovering pods leave no tire marks.

### Weapons and road hazards

**N** selects a tool. **U** fires or drops it. The default gamepad controls are left and right stick clicks. On touch, tap the tool name to cycle and use its action button. Tools work on foot and in a ride, including a kart or grounded Comet on the circuit.

* The pistol fires slowly and hits harder per shot. Hold fire for a machine-gun burst. Face the target on foot, or point your ride down the firing lane.
* Tap once for a mine, an oil slick or a spike strip. Traps arm in 0.8 seconds and disappear after 24 seconds. You can leave up to three at once. Watch out on your next lap. They can catch you too.
* Mines explode once. Oil can send several drivers sliding, and spikes damage tires or drain a hovering vehicle's boost.
* The medic can take a hit on foot or in the response car, even after a successful revival. If a crew goes down with the patient still waiting, a replacement dispatches after five seconds. Firing after a revival ends your protective shield.

These tools, motorcycle combat, mixed fields and vulnerable rescue crews are exclusive to Total Chaos. Formula and Stock share the new medical vehicle braking check when another wreck blocks its approach.

### Calling Don Ritmo

After lights out in Total Chaos, open **Actions → Trackside → Call Don Ritmo** while driving or on foot. Press **/** to open Trackside directly. With the default Xbox layout, hold **View**, select **Trackside**, release, then use the D-pad and **A** to call.

Don Ritmo follows the caller for eight seconds. Keep the throttle open inside his 20 m circle to catch power pulses at 1, 3, 5 and 7 seconds. Nearby rivals get the same chance. Stop on foot with your hands free to dance. Move again to break out immediately.

The entire field shares a 24-second cooldown from the call. Bolder AI drivers can start a set in a pack. Less aggressive drivers can pause gunfire when they hear the music, unless someone provokes them. The **Music** slider controls the band. The Spanish shout uses browser speech synthesis when available.

### Calling the police

Press **O**, choose **Call police** in Actions (under More on foot or Stunts in the Comet) or hold D-pad Left for 0.45 seconds. Even a downed player can call. The patrol drives to the place you called from and an officer steps out. The patrol stays at that scene for up to 60 seconds from dispatch, even if you drive away. After 30 seconds you can call again to renew or move that patrol. Repeating a call keeps one response per caller.

The driver who provokes the police gets the stars. Hitting the patrol or officer, running them down or attacking others in sight of police raises your own level. Weapons, dropped traps and kart impacts all keep track of who caused them. Stay out of sight for 18 seconds to lose a star. Even in view, 30 seconds without another offence starts the same 18-second countdown. Changing vehicles keeps the pursuit going. Once the last star clears, the remaining cruiser watches the area for 15 seconds. It stops chasing you but can still witness a new offence. The Great Escape keeps its mandatory pursuit.

| Stars | Response |
| --- | --- |
| 1 | Patrol pursues on wheels or on foot |
| 2 | Faster interceptor joins |
| 3 | Aggressive contact and gunfire |
| 4 | Helicopter provides air support |
| 5 | Armored tank fires heavy shots |
| 6 | Roadblocks appear ahead and relocate after you pass |

### Flying the helicopter

In [Total Chaos on foot](https://dfe-pocket-formula.onrender.com/?series=chaos&mode=foot), choose **Actions → Trackside → Helicopter**. From the grid, stop and step out first. The helicopter needs a clear spot inside the barriers. Each player can fly their own aircraft. Police air support stays under dispatch control.

| Action | Touch | Keyboard | Default Xbox |
| --- | --- | --- | --- |
| Open Trackside | Actions → Trackside | / | Hold Actions and select Trackside |
| Lift to an 8 m hover | Take off | E | B |
| Follow the circuit forward or backward | Accelerate or brake | W / S | RT / LT |
| Bank left or right | Steering pad | A / D | Left stick |
| Climb up to 16 m | Hold Climb | Hold Space | Hold A |
| Land or interrupt descent | Land / Hover | E | B |
| Land and step out | Land & exit | F or K | Y or D-pad down |

Release the controls to slow to a hover. Height is relative to the road. The helicopter can cross barriers in flight. A blocked landing brings it back to a low hover so you can move to clear pavement. Keep an eye on cars entering your landing spot. A disabled helicopter loses lift. A parked one can be stolen. The original car stays on the circuit and flying earns no laps or kart times.

A stranded AI driver occasionally volunteers after the first seven seconds. An urgent rescue, nearby wanted driver, approaching traffic or another volunteer can rule out a flight. The pilot makes a short pass, checks the shoulder and moves on if traffic blocks the landing. Drivers give low and descending helicopters room and pass underneath at cruising height.

### Stealing a ride

After five seconds of racing, stand within 3.6 metres of a stopped ride. Hold **F**, the mapped car button (Xbox **Y** by default), or the theft button on touch. Tap to enter your own car. A running, empty vehicle takes 0.6 seconds. If occupied, it takes 2.5 seconds to eject the driver. Drive away or hold the same control for 0.9 seconds to resist. A stopped engine adds 4 seconds for a kart, 6 for a Comet, motorcycle or chariot, 7 for Stock, 8 for Formula, prototypes, ATVs, tuners or rally cars and 9 for a pod. Moving, letting go, getting hit or having the owner reclaim the seat interrupts the attempt.

The previous machine stays on the circuit. Its new owner can return to it, take another ride or call a kart. Completed laps, crew scores and control slots stay with drivers. Damage, wear and boost stay with the machines. A stolen vehicle gets three seconds of protection against another theft.

### Keeping the classes together

All ten circuit series run the same race, camera, audio, on-foot and multiplayer code. See [gearbox tests](test/gearbox.cjs) for shift timing and [vehicle tests](test/motors.cjs) for grip, jumps and field sizes. The shared simulation block in `public/index.html` also supplies the room server's module list. Add shared simulation scripts to that block once and keep browser-only rendering and controls after it. Keep changes to the horse team in the common harness in `public/chariot/race.js`, the renderer in `public/chariot/teams.js` and sounds in `public/chariot/audio.js`. Both games load those sources. The circuit adapter in `public/chaos-drive.js` scales the gallop for longer tracks and adds the pod and motorcycle drivetrains. New rules tied to a particular venue, new controls or a new vehicle class still need an explicit circuit integration. Review [the Pocket Racing development notes](AGENTS.md) for AI behavior, mode boundaries and regression coverage. The integration checks in `test/chaos.cjs` and `server/server.test.cjs` cover the shared scripts and private rooms.

## Pocket Chariots

Select [Chariots](https://dfe-pocket-formula.onrender.com/?series=chariot&track=mugello) to race the arena stables on the full circuit calendar. Choose 6, 12 or 22 starters, or a players-only room. Surge to accelerate and steer into an opponent to bash. Rest your team between surges. Timed runs disable bashing.

For the original eight-team venue, choose **Circus Aurelia** from the Chariots menu or open [the arena](https://dfe-pocket-formula.onrender.com/chariot.html). Choose one of eight drivers, 1, 3 or 7 laps, and Novice, Fierce or Ruthless opponents. **Mounted** starts on the chariot. **Foot start** sends all eight drivers running for their teams at the horn. Run forward until the gold wheel turns green, then board. Best solo times are saved in this browser separately for each start, length and difficulty. The arena keeps its own local records.

**Multiplayer** opens a private room for 2–8 players. Set the rules on the title screen, then choose **Create room** and **Copy invite**. Friends can follow the link and press **Join room**, or enter the six-character code. If two players select the same driver, the later arrival gets the next available team. The host can start as soon as a second player joins. AI drives the remaining teams.

Online menus release your controls while the race continues. Finish, wreck twice or choose **Retire & watch** to spectate. Choose **Return to room** to retire from this race and keep your seat. The race ends when all human drivers finish or retire, at 60 seconds after the first human finish, or after 120 seconds plus 80 seconds per lap, whichever comes first. The same room and invite are ready for the next race. See [Multiplayer](#multiplayer) for reconnects and host changes.

The team gallops automatically. Steer toward the left wall for a shorter line on either turn. Rein in before entry to manage outward drift. Surge on the straights and release to restore stamina. Running out of stamina locks surge until the gauge recovers to 25%. Bash sideways when an opponent is alongside. Both teams take the consequences of an impact. Heavy collisions can break wheels, eject drivers and leave wrecks on the course for the rest of the race. Blood and screen shake can be switched off independently in Options.

Get out to rein the team to a stop. Press again during braking to cancel. A parked team stays on the track. Run in any direction, sprint and roll past oncoming horses. You can return to an intact cart by standing still for 1.25 seconds after selecting **Return**. Only your chariot earns lap progress. After a first wreck, head right to the marked lane and claim a spare at the lost team's race distance. The original wreck stays on the course. A second wreck ends your race.

**Laurel chase** starts once you have boarded your cart for the first time. Dismount and follow the marker to one of 28 wreaths along the rails. Grab one or steal it from a nearby runner. Roll to dodge a theft. You get a short grace period after a pickup or steal. Get trampled or call for a return and you drop the wreath. Bring one to your cart and select **Bank** to stay on foot, or board to bank it automatically. Each delivery repairs up to 30 health and refills stamina. The results track laurels separately from finishing order.

| Action | Keyboard | Standard controller | Touch |
| --- | --- | --- | --- |
| Steer | A/D or left/right arrows | Left stick | Hold left or right |
| Surge | W or up arrow | RT / R2 | Surge |
| Rein in | S or down arrow | LT / L2 | Rein in |
| Bash | Q / E | LB / RB | Bash left or right |
| Stop and get out, board or claim spare | F | X / Square | Get out, Get in or Claim spare |
| Run | WASD or arrows | Left stick | Drag stick |
| Sprint | Shift | RT / R2 | Sprint |
| Roll | Space | A / Cross | Roll |
| Grab, steal or bank a laurel | E | RB / R1 | Grab, Steal or Bank |
| Return to parked team | R | B / Circle | Return |
| Next spectator target | Tab | A / Cross | Next |
| Chase, Close, High | C | Y / Triangle | Camera icon |
| Pause | Esc or P | Menu | Pause icon |

Solo uses the browser's 90 Hz simulation. Online races run the same simulation on the existing race server at `/chariot`. Only the server assigns teams and calculates contacts, spares, elapsed time and race order. The browser sends control changes and numbered presses, and interpolates between snapshots. Rooms share capacity with the car games. No additional service or database is needed. Each rival chooses a line, anticipates traffic, remembers recent hits and can retaliate. Teams and physical debris share the same lap wrap and turning radius. The Canvas 2D scene projects horse anatomy, wheels, wrecks, spectators and the arena from track coordinates. Auto adapts the scene pixel budget while keeping controls and timing independent. See the [DFE performance guide](../../docs/3d-game-performance.md). To reproduce a race, use `CircusRace.create({seed:73, team:1, laps:7, foot:true, footStart:true, difficulty:'normal'})` and call `CircusRace.step(state,null,1/90)` for an automated driver. Drain `state.events` after each step.

## Solo timing and leaderboard

All nine single-class series can run any circuit in three timed modes. **Hot Lap** gives you a 150 m rolling approach and unlimited flying laps. The first crossing starts the clock. Pause and choose **End session** when you are done. **Time Trial** measures three clean laps together from a standing start. **Sprint** measures one standing lap. Links can include `?series=stock&track=sonoma&mode=hotlap` or use `trial`, `sprint` or `race`.

All nine timed series use medium damage. Rally cars receive fresh Rally tires each lap. Other cars receive fresh mediums. Damage resets at the start of a flying lap. Wall contact, leaving the track or using the apron invalidates that attempt. Timing splits are taken at thirds of each lap, with the gap to your best clean run on this browser. A negative gap means you are ahead.

Open **Leaderboard** to browse any of the 459 boards (17 tracks × 9 classes × 3 formats), set your public driver name, or disable sharing for future runs. Each browser gets a random driver ID and alias. All drivers shows the fastest ten drivers plus your own rank. My runs stores the ten fastest clean attempts locally. Clearing browser storage gives you a new ID and removes local history. Previously posted times remain on the board. Public boards refresh every minute while open. If the server is asleep, the best pending time retries when you revisit its board with sharing enabled.

Choose **My best**, **Leader** or a linked rival to race a ghost. See [ghost racing and verification](test/ghosts.md). The verified board replays submitted control inputs at 90 Hz and compares the clean time and splits. Verification includes the gearbox mode, shifts and clutch inputs. All transmissions share the same board for each track, class and format. A replay verifies a drive under the game's rules. It cannot prove who supplied the inputs. Verified racing lines are public. The Classic tab keeps older client-reported times separate.

The race service hosts GET and POST on `/records`, `/records?verified=1` and `/feats`.

- **Upgrade an existing installation.** With `pf_private.best`, `pf_private.verified` and `pf_private.feats` in place, apply [server/records-motors.sql](server/records-motors.sql) if needed, followed by [server/records-tuners.sql](server/records-tuners.sql) once. If either optional table is missing, install its script below first. The upgrade adds the new track and class keys and allows up to five hours for the three-lap Mountain Course ATV trial. It preserves existing rows, grants and row-level security.
- **New installation.** Apply [server/records.sql](server/records.sql) once to a Supabase database with the SHA-256 digest of a new random server secret substituted. Add [server/records-ghost.sql](server/records-ghost.sql) for verified times and [server/records-feats.sql](server/records-feats.sql) for Chaos records. These scripts already include the new tracks and classes.

Configure `PF_SUPABASE_URL`, `PF_SUPABASE_KEY` (publishable key) and `PF_RECORDS_SECRET` on the race server only. The private schema stores hashed driver IDs and best times separately from other apps. Absent configuration returns 503 and local times remain available.

## Circuits

Select **Change circuit** in any circuit series. All 17 tracks work in all nine single-class series and Total Chaos, solo or online. Tuners, Prototypes, ATVs and Rally each remember their own circuit, initially Suzuka, Port Lumière, Red Mesa and Pine Ridge respectively. Chaos remembers its own setup too. Include both `series` and `track` in a shared link.

The [three original circuits above](#dfe-pocket-racing) join the following calendar. The harbor course `track=endurance` and the long-distance event `event=endurance` are independent choices.

- [Shard Canyon](https://dfe-pocket-formula.onrender.com/?series=pod&track=canyon&pod=tempest) winds through sandstone gates and fast open stretches under twin suns. Save a charge for the flats.
- [Ion Foundry](https://dfe-pocket-formula.onrender.com/?series=pod&track=foundry&pod=dart) threads steel gantries and lava fields. Brake before the switchbacks. Both science fiction courses are original layouts.
- [Isle of Man TT](https://dfe-pocket-formula.onrender.com/?series=bike&track=isleman) follows the [Mountain Course](https://www.iomttraces.com/visit/spectating/the-mountain-course-spectator-guide/) from Douglas through villages, over the mountain and back to town. At 60.725 km, even one lap is a long ride.
- [Mugello](https://dfe-pocket-formula.onrender.com/?series=bike&track=mugello) brings the [Italian MotoGP circuit](https://www.mugellocircuit.it/en/the-track) to the shared calendar. Look for the tricolour bridge and the braking zone into San Donato. Turn directions were checked against the same Bacinger reference as Spa.
- [Le Mans](https://dfe-pocket-formula.onrender.com/?series=prototype&track=lemans) uses the long [Circuit de la Sarthe](https://www.24h-lemans.com/en/news/explore-the-24-hours-of-le-mans-circuit-turn-by-turn-60679) layout. Watch for the tire bridge, two chicanes on the Mulsanne Straight and the Porsche Curves.

- [Suzuka](https://dfe-pocket-formula.onrender.com/?series=formula&track=suzuka) has a moving Ferris wheel, blossom-lined Esses and a figure eight. Cars, drivers and debris on the bridge stay separate from the traffic below. On the return leg, carry speed toward 130R and brake for the final chicane.
- [Imola](https://dfe-pocket-formula.onrender.com/?series=formula&track=imola) runs past the red timing tower, riverside stands and hillside villas. Follow the tricolor kerbs at Tamburello, climb through Acque Minerali and watch for the downhill braking zone at Rivazza. The pits are on the left.
- [Monaco](https://dfe-pocket-formula.onrender.com/?series=formula&track=monaco) climbs away from the harbor and winds back down through the hairpin. Listen for the engine echo under the amber tunnel lights. Brake for the chicane as the daylight returns, then follow the yachts and pool around the waterfront.
- [Sonoma Raceway](https://dfe-pocket-formula.onrender.com/?series=stock&track=sonoma) runs a 1.99-mile arcade version of the NASCAR Chute layout. The scoring tower near Turn 1 shows the first six cars. Crest Turn 3a, follow the Chute downhill and brake early for Turn 7. The Esses lead to the tight right at Calamity Corner.
- Spa, Laguna Seca, the Nürburgring Nordschleife, Indianapolis Oval and Talladega complete the calendar.

These tracks use hand-shaped arcade layouts. Corner radii, barriers and pit approaches allow room for all nine classes, including a wider turn at Monaco’s hairpin. The angled camera shows the trackside landmarks. The flat camera keeps the same elevation and grip model.

## Stock cars (experimental)

Select **Stock cars** or [open Talladega directly](https://dfe-pocket-formula.onrender.com/?series=stock&track=talladega). The original roster uses fictional teams, drivers and liveries. Pick [a historic car](#historic-liveries) to race against a mix of classic and original cars. The banked tri-oval approximates Talladega with a 2.66-mile lap, 33° turns and three racing lanes. The first race defaults to three laps on medium tires.

The field rolls two abreast for four seconds at a lower speed on road circuits than on the ovals. Hold **Accelerate** to launch as soon as the green flag appears. You take over steering at green. Tuck in behind a car to reduce drag. The draft percentage describes the strength of the tow. An aligned bumper push at low closing speed can help both cars. Pull alongside a rear quarter to slow the leading car slightly through side drafting. In Hardcore, an off-center hit at speed can spin either car. Damage can tear the bumper, hood, doors and spoiler away, and a crushed front end can take the V8 out.

The speedometer reads mph. A five-speed V8 and the surrounding pack replace the Formula engine mix. Look for **Inside**, **Outside**, **Three wide** and **Clear** beside the draft indicator. On road circuits the spotter calls **Car left** or **Car right** for a car alongside. The spotter distinguishes the middle of a three-wide pack from two lanes running high or low on the oval. Listen for “You’re three wide” and “Hold your line”. **Race setup → Spotter voice** toggles calls. **Sound → Preview** lets you hear them before driving. The spotter slider controls voice volume independently, and calls remain visible when muted.

The 23 original calls in `public/spotter.mp3` use a locally synthesized voice with custom Southern pronunciation, radio compression, filtered hiss and key clicks. The game loads a single audio file for the V8. If it cannot play the file it tries the device’s US English voice, whose accent may vary. Urgent warnings interrupt older calls.

A scrape may leave only paint and a dent. Harder impacts fold the hood, bend the wheels and damage the axle. In Medium or Hardcore an extreme strike can end a race. Either can produce a roll, a roof slide or a fire after an extreme angled impact. Hardcore raises the risk. The front and rear assemblies, wheels and body panels can separate until only the cage remains. The wreck stays on track and can take further hits. Wait for it to settle before getting out.

Major incidents bring a nine-second full-course caution with an automatic 100 mph limit. Keep steering and watch for stopped cars. A three-second countdown precedes the restart. Local flags continue to mark remaining hazards. This simplified rule set has no physical pace car or enforced running order. For a [pit stop](#pit-stops), leave space to reach the marked entry, even on the last lap. Stock cars have a 55 mph pit speed limit. The ovals have 33 stalls. On road circuits, teammates share 17 stalls.

### Historic liveries

Choose **Stock cars → Liveries**. Jarrett, Gordon, Earnhardt and Petty each have two cars. Select one of them and use **Switch to** under the preview for the second year. **Original roster** restores the previous driver and field. You can also choose a livery in **Race setup**, the private lobby or [Total Chaos → Vehicle → Stock](https://dfe-pocket-formula.onrender.com/?series=chaos&vehicle=stock). Your selection follows you between garages on this device.

| Driver | First car | Second car |
| --- | --- | --- |
| #88 Dale Jarrett | [1999 Quality Care Ford Taurus](https://dfe-pocket-formula.onrender.com/?series=stock&legend=jarrett) | [2001 UPS Ford Taurus](https://dfe-pocket-formula.onrender.com/?series=stock&legend=ups) |
| #24 Jeff Gordon | [1997 DuPont rainbow Chevrolet Monte Carlo](https://dfe-pocket-formula.onrender.com/?series=stock&legend=gordon) | [2001 DuPont flames Chevrolet Monte Carlo](https://dfe-pocket-formula.onrender.com/?series=stock&legend=flames) |
| #3 Dale Earnhardt | [1998 GM Goodwrench Chevrolet Monte Carlo](https://dfe-pocket-formula.onrender.com/?series=stock&legend=earnhardt) | [1987 Wrangler Chevrolet Monte Carlo SS Aerocoupe](https://dfe-pocket-formula.onrender.com/?series=stock&legend=wrangler) |
| #43 Richard Petty | [1970 Petty Blue Plymouth Superbird](https://dfe-pocket-formula.onrender.com/?series=stock&legend=petty) | [1974 STP Dodge Charger](https://dfe-pocket-formula.onrender.com/?series=stock&legend=stp) |
| #11 Darrell Waltrip | [1981 Mountain Dew Buick Regal](https://dfe-pocket-formula.onrender.com/?series=stock&legend=waltrip) | |
| #22 Bobby Allison | [1983 Miller High Life Buick Regal](https://dfe-pocket-formula.onrender.com/?series=stock&legend=allison) | |
| #9 Bill Elliott | [1985 Coors Ford Thunderbird](https://dfe-pocket-formula.onrender.com/?series=stock&legend=elliott) | |
| #7 Alan Kulwicki | [1992 Hooters Ford Thunderbird](https://dfe-pocket-formula.onrender.com/?series=stock&legend=kulwicki) | |
| #6 Mark Martin | [1998 Valvoline Ford Taurus](https://dfe-pocket-formula.onrender.com/?series=stock&legend=martin) | |
| #20 Tony Stewart | [2002 Home Depot Pontiac Grand Prix](https://dfe-pocket-formula.onrender.com/?series=stock&legend=stewart) | |

One historic pick brings classic rivals into available Stock slots. The solo 33-car field includes all ten drivers. In rooms the first driver to join with a given number keeps it. A second driver using that number gets a spare number on the same paint. In Chaos the paint and body follow the vehicle when someone steals it.

The artwork uses stylized period body shapes, lettering and colors. Camera angle and damage change the appearance of the body panels. Every car retains the Stock drivetrain, handling, collision dimensions and timing board. Draft partners, pit crews and AI racing styles come from the original slots. The names identify liveries and do not imply driver endorsements or historical driving statistics.

See [Stock rendering tests](test/stock-art.cjs), [garage tests](test/stock-garage.cjs), [room tests](server/historic.test.cjs) and [performance measurements](test/historic-performance.md).

## Desktop controller

Connect a controller by USB or Bluetooth. Focus the game and press a button to wake it. Open **Settings → Controller** from the grid or pause menu. The steering and pedal bars show the actual commands after dead zones. Check that a resting stick reads zero and the triggers ramp up smoothly. If you start with the pad and the browser keeps audio suspended, click the game or press a key once.

| Xbox | PlayStation | Driving | On foot |
| --- | --- | --- | --- |
| Left stick | Left stick | Steer | Run |
| Right stick | Right stick | Look around, pull down for rear view | Fixed track view |
| RT / LT | R2 / L2 | Accelerate / brake | Dash or boost / return to car |
| RB | R1 | Cycle camera | Wave yellow |
| B | Circle | Upshift in manual modes | Supplies, horn or put camera away |
| X | Square | Pit strategy · Downshift in manual modes | Throw or retrieve helmet |
| Y | Triangle | Get out once stopped with engine off | Get in near the car |
| A | Cross | Handbrake in cars, select in menus | Jump the wall or call a medic when down |
| D-pad up | D-pad up | Pit strategy in manual modes, sound mixer in Automatic | Ride or dismount stool or cooler |
| D-pad left | D-pad left | Hold to call police in Chaos | Tap for photo, hold for police in Chaos |
| D-pad right | D-pad right | Accept pickup | Revive nearby or cancel aid. Otherwise request, cancel or leave a ride |
| D-pad down | D-pad down | Ignition or nearby idling sounds | Call, board or park a kart |
| LB | L1 | Hold for clutch in Manual + clutch | Toss a beach ball or return a pass |
| View | Share | Hold for Actions | Tap for Gear, hold for Actions |
| Menu | Options | Pause, resume or acknowledge retirement | Pause or acknowledge retirement |

Use the D-pad to move through controls. Left and right adjust sliders and the driver selector. A selects and B goes back. On track, release both triggers to coast. Brake takes priority when both triggers are held. The bars beneath the tachometer show brake pressure on the left and throttle on the right. The right stick recenters on release and works even after retirement.

The controller page saves steering, trigger and vibration settings separately for each series in this browser. Formula responds more quickly near center. Stock cars have a gentler curve with more damping at speed. Both retain full lock and soften damping during slides. For a linear steering demand, set sensitivity to 100% and curve and damping to zero. Raise the stick dead zone just enough to remove drift. **Reset tuning** restores this series. **Reset layout** restores just the selected activity.

Under **Settings → Controller**, use **Edit controls for** to choose Automatic, Manual & sequential, On foot, Gear & music, Kart, Comet & fleet, or Crew & commentary. Your current activity opens first. Selecting a layout here only edits the bindings. Choose the actual transmission in Race setup or your room. To move a control, select its row and press a new button or D-pad direction. If that button is taken, the two actions swap and the panel shows both changes. Press Escape or click the row again to cancel. Menu navigation stays fixed.

The old shared layout seeds the separate layouts on this device. An old B / Circle ignition assignment moves to D-pad down. Custom paddle choices carry over to the manual layout. Edits are local to the controller type and activity. Room members and AI drivers keep their own controls.

This uses the browser [standard gamepad mapping](https://www.w3.org/TR/gamepad/#remapping). Input quality and vibration depend on the device and browser. A driver that only supplies pressed or released values cannot supply partial pressure. The game can also learn extra full-range trigger axes on some nonstandard layouts. Use **Test vibration** if available. An active pad disconnect pauses a solo drive. Online races continue with neutral controller input. After switching windows, return the sticks and triggers to neutral before driving again.

## Driving

In the default layout use the left pad to steer. Adaptive mode centers under a thumb that lands near the middle. Slide sideways to turn, or tap the left or right arrow for a sharp turn. Release for straight wheels. On touchscreens, open **Settings → Steering** on the grid or in the pause menu to try the pad, tune sensitivity, or choose a fixed center. Slide your right thumb between Brake on the left and Accelerate on the right. Release both to coast. Brake takes priority if both are held. Arrow keys or WASD work on desktop. In Formula, five pairs of red lights illuminate one second apart, then go out together after a variable hold. You can rev on the grid. The car moves and the clock starts at lights out.

Tap the engine label or press **E** to switch the engine off and coast. Steering and braking still work. Tap again to restart. The crew controls ignition during automated pit stops. Each new race starts with the engine on. Switching off also quiets nearby idling cars while keeping pass-bys audible. After retirement the engine shuts down automatically and the button becomes **IDLE** for nearby engine noise. **SFX** controls all audio.

Press **C**, use **RB** on Xbox or **R1** on PlayStation, or tap the camera icon to cycle **Angled → Chase → Onboard → Flat**. You can also cycle cameras under **Settings** on the grid and pause screens. Angled is the default, Chase moves in behind the car, Onboard looks over the hood or Formula nose, and Flat shows a top-down view. The view is local and saved in this browser. The close views pull back after retirement. Use **Controller** to reassign the camera button.

Pause with P, Escape or the pause button for a close-up of the car, current damage, camera and quality controls. Camera smoothing defaults to 35%. Increase it for a more gradual turn or choose 0% for instant tracking. Restart to clear the car. Setup returns to the grid to change damage level. Preferences are local to the browser.

## Sound

Open **Settings → Sound** on the grid or pause menu. On track use **M**. **D-pad up** also opens the mixer when driving in Automatic. Left and right on the D-pad change a slider by five percentage points. Choose **Mute** or **Sound on** in Actions to switch audio.

**Master** and mute apply across the circuit games. This browser saves the other levels separately for each of the nine vehicle classes. **Driver** emphasizes your car and tires. **Trackside** brings out passing and distant engines. **Night** softens loud effects, especially impacts. Adjust a channel to save a **Custom** mix. **Reset** restores the original channel levels for the current series and keeps your master and voice switches.

Use **Track ambience** to adjust grandstands, trees, river water and harbor sounds. The engine reflections follow your position in the tunnel or under the bridge.

Select **Preview** for a 24-second loop of shifts, tire squeal, contact, pit service, passing cars and a trackside duet. Adjust **Guitar & drums** during the preview to jump straight to the band. Listen for the guitar on the left and drums on the right as each takes a solo. Both fade into the distance at the end of the loop.

The music level is independent of **Track ambience**. In a race, distance uses the actual positions of the listener and musician, including elevation and corners. Each musician pans in stereo. The highs soften with distance and a bridge deck or tunnel entrance can muffle the music. Beyond 60 metres the band is silent. Get closer to join the current beat.

Stock Cars also has a **Spotter voice** slider. On supported browsers, volume changes apply to the next call and mute cuts the current call. Opening Sound directly on track pauses a solo drive. In multiplayer or after retirement, the race continues and you can adjust the live sound.

## On foot

Choose **On foot** before starting solo or creating a room in any circuit series, including [Formula](https://dfe-pocket-formula.onrender.com/?series=formula&mode=foot) or [Stock](https://dfe-pocket-formula.onrender.com/?series=stock&mode=foot). The human drivers start beside their parked cars. Any AI drivers take off. In a room, the host selects the start for everyone. Only your car can earn laps. Crew points and personal bests last for this race and stay off the public timing boards.

| Key | What to try |
| --- | --- |
| K | Call a go-kart to clear pavement or climb into yours. Use your driving controls. Honk with **E**, hold the brake from a stop to reverse and press **K** or **F** to park and hop out. |
| T | Toss a beach ball, automatically aiming at a nearby friend. Run under it for a header or tap as it drops to volley. A rally of three returns earns a duck parade. |
| G | Ride the Formula pit stool or Stock cooler. Go forward 60 m in the Stool GP or Cooler Cup. Timing starts on your first movement. Compare best times with a friend or beat the skateboarding cat's five seconds. Use **E** to honk. Colliding with a friend or a wall can spin you around. Dismount and mount again to retry. |
| Shift | Dash on foot or boost on wheels for 1.25 seconds. Recharges in four seconds. |
| E | Take supplies from any shoulder post. Bring them to a parked car, tap again and stay still for 1.8 seconds. A trip earns two points for your car or three for helping someone else. Moving interrupts work and keeps the supplies. Formula prioritizes damaged panels and Stock prioritizes tires. You can also put out a fire or inspect a wreck. Retired cars stay retired. |
| H | Face a bullseye on any post from 4–11 m away and throw your helmet. A hit earns three points, or five from at least 8 m. Retrieve it to try again. |
| Q | Wave yellow for five seconds to warn drivers and slow nearby AI traffic. Earn a point for the first car through. Traffic can still hit you. |
| V | Vault the barrier with **Space**, equip the camera and press **V** again to photograph passing cars. Catch new cars, packs, centered shots and friends for points. **E** puts the camera away. Photos are scored in the race and do not save image files. |
| J | Request a ride. A friend can drive within 12 m, slow to 6 m/s or less and press **J** to pick you up. Each car takes one passenger, and the nearest request has priority. If no other human driver is active, catch a passing AI or join the nearest moving one after 2.5 seconds. Press again to hop off behind the barrier. |
| R | Call an AI medic when down. While standing, stay still for 2.25 seconds to return to your car. Moving cancels the return. Use **F** beside the car to get in immediately. |

### Gear

Choose **Actions → Gear** while on foot or press **Z**, Xbox **View** or PlayStation **Share**. Press again for the normal tools. Number keys also work with Gear closed. The controller hints reflect your current layout.

| Action | Keyboard | Xbox / PlayStation with Gear open |
| --- | --- | --- |
| Call a Comet | 1 | D-pad up |
| Spray extinguisher | 2 | D-pad left |
| Revive a player, pull a driver or release them | 3 | D-pad right |
| Rocket launcher | L | RT / R2 |
| Play or stop guitar | 4 | A / Cross |
| Play or stop drums | 5 | B / Circle |
| Guitar solo or drum fill | E | LB / L1 |
| Pick a style while playing | 7, 8, 9, 0 | D-pad up, right, down, left |
| Start a solo rescue drill | 6 | D-pad down |

### Comet and Stunt Park

Start **On foot**, then select **Actions → Gear → Comet** on clear pavement. The Comet reaches 209 km/h (130 mph), between a kart and a race car. It can fly over the guardrails for up to another 15 m on open stretches. Return above the rail before landing. For free driving choose **Actions → Stunts → Stunt Park**. Everyone in the same room can go there together or stay on the circuit independently.

| Action | Keyboard | Xbox / PlayStation |
| --- | --- | --- |
| Jump, hold for assisted flight | Space | A / Cross |
| Boost on the ground or in flight | Hold Shift | Hold B / Circle (mapped engine) |
| Raise or lower the nose under boost | S / W or Down / Up | Pull back / push forward on the steering stick |
| Double jump | Tap Space again with no direction | Tap A / Cross again with the stick centered |
| Directional flip or dodge | X or jump again while aiming | X / Square or jump again while aiming |
| Eject, even in flight | Q | D-pad right |
| Stunt Park or return to circuit | G | D-pad up |
| Serve a beach ball | T | LB / L1 |
| Brake and exit on the circuit | K or F | Y / Triangle |

Boost accelerates from rest. Jump and pull back while boosting to climb. Tilt forward to trade height for speed. On touch, hold **Boost** and slide up to climb or down to dive. The two buttons work together. Lift off Boost to conserve fuel. The tank refills on the ground. If it runs dry, release the button before boosting again. Honk with **E** or **Actions → Stunts → Honk**.

A tap jumps even with an empty tank. For the next 1.25 seconds you can double jump or dodge once. Rolling off a ramp saves that move until landing. The dedicated **Flip** button defaults to forward. Aim with the steering stick, WASD or arrows, or swipe **Flip** on touch. Aim diagonally to combine roll and pitch. Quickly reverse the direction to cancel the spin and keep the impulse. Landing restores the jump. Serve a ball and boost after it, or use a dodge to hit it harder. A ground volley earns one crew point and an aerial earns three. You can hit another pilot's ball. Both players must be in the same area.

The 480 × 330 m park has eight jumps and eight numbered hoops. Drive over the 12 small amber pads for a quarter tank or the four double-ring corner pads for a full tank. Each pad relights six seconds after pickup for that pilot. Other players have their own refills. Follow the arrow and fly through the highlighted hoop in the direction of its ramp to refill boost. Start by driving straight from the launch bays. Your hoop progress survives a crash. Driving in the park never earns race laps. **To circuit** returns you in the Comet. Brake and exit there to walk again.

On the circuit, a stranded AI pilot can boost once on a clear straight, save fuel for a jump over a wreck or flip with extra space. More cautious drivers wait longer. They cut thrust and slow for runners. Other racers avoid occupied low Comets as traffic. AI pilots stick to obstacle jumps and quick flips while they have a clear route. Pilots choose the timing of manual double jumps, flip cancels and precise pitch adjustments themselves. The Stunt Park is a player practice area.

Repeated knocks can set the Comet on fire. A hard impact can break it apart immediately. **Eject** launches the pilot out of the cabin. After a loss a fresh Comet appears automatically about 1.65 seconds after the breakup, with full boost and a brief period of protection. Existing race retirements, damage to the parked race car, kart wear and kart replacement timers are independent of this reset. A parked, empty Comet can also blow up without moving its former pilot.

### Rockets, impacts and rescue

**Rocket launcher** appears in Gear on the live side of the barrier. The yellow chevrons show where your driver is facing. The arcade rocket recharges in four seconds. Its starburst can send nearby runners tumbling, including you. Race cars and karts use the room's existing damage settings. Your own parked vehicles stay clear of your blast.

**Driver down** gives you a choice. Select **Call AI medic** with **R** or **A / Cross**. A service car drives up the shoulder, brakes, and parks. The medic walks over, kneels for 2.25 seconds, then heads back to the car and drives away. This works in solo races and players-only rooms. AI racers give the crew room. In other series the medical team stays outside the physical collision field. Total Chaos adds [vulnerable stretcher crews](#stretcher-calls) for serious hits.

**Revive** replaces **Rescue** within 2.35 m of a downed driver or football player. Use **Gear → Revive**, **3** (including the number pad) or **D-pad right**. The controller shortcut also works with Gear closed. Stay still for 1.5 seconds after the fall settles to earn six crew points. A driver who has already been lifted onto a stretcher stays with that crew. AI volunteers can help injured runners, skip people already receiving aid and use the same reach and timing. Gear selection and button shortcuts are player controls. Move or tap again to cancel. The green cross shows progress. A player can help before the medic arrives.

After either revive, you have three seconds of protection to get clear. The rocket is unavailable during that time. A driveable car can rejoin from where you parked it. Damage, mechanical retirements and lap progress carry over. You can still run around after a mechanical retirement.

A moving car can knock a runner down even on Basic. The speed and direction of the impact move the driver's limbs, with separate reactions to the ground, rails and subsequent contacts. Equipment scatters independently. A guitar can slide out of reach and a drum kit can split into a kick drum, two toms, two sticks and a cymbal. A passing vehicle can send a settled piece moving again. Equipment impacts follow the **Crashes & debris** volume control.

**Rescue.** Look for an orange exclamation mark over a stopped wreck. From within 7 m, tap **Extinguisher** and keep the fire in range for the burst. You get three bursts and can refill at a supply post. Get within 3.6 m of a trapped driver, select **Rescue** and follow the arrow toward a rail. Keep pulling along the rail if the driver is still within 4 m of the wreck. A successful rescue gets them over the barrier. Tap **Release** to let go early. A human being rescued can move to stand up at any time. An extinguished fire earns three points and a rescue earns six. The wreck remains retired.

To practice, choose **On foot → Start on foot → Gear → Rescue drill** in solo play. The drill stages an incident with one of the existing AI drivers. It is unavailable in multiplayer and timed sessions.

### Guitar solos and drum fills

Choose **Guitar** or **Drums** under **Gear** to start playing. Friends in the same room share a 120 BPM beat and take different parts. Tap **Guitar solo** or **Drum fill** to play a two-second bar. Hold to cycle through styles. Release to finish the bar and return to backing.

Tap a style pad to switch on the next sixteenth note. Hold that pad to vary the same style. Each has four takes. The strip shows the 16 steps in the bar.

| Key | D-pad in Gear | Guitar | Drums |
| --- | --- | --- | --- |
| 7 | Up | Bends with vibrato | Toms around the kit |
| 8 | Right | Slide | Building snare roll |
| 9 | Down | Shred with hammer-ons and pull-offs | Double kick |
| 0 | Left | Two-part harmony | Cymbal crashes and chokes |

Use **Back** to close the pads and keep playing. Select the same instrument again to stop or pick the other one to switch. On a controller, the D-pad returns to vehicle and rescue shortcuts after you stop.

### Kart dash

Up to four players can call a kart in the same room. Each has a 2.26 × 1.52 m chassis, a rear engine, its own tires and independent damage. Use the usual throttle, brake and steering controls. The first movement starts a personal 200 m clock. A finish scores three crew points, or five for finishing without a hit. The HUD compares your best time with the fastest rival. The arrow by your speed points to the nearest occupied kart. The [Indianapolis straight](https://dfe-pocket-formula.onrender.com/?series=formula&track=indy&mode=foot) is a good place to learn the controls.

**Brake & exit** brings a moving kart to a stop before you step off. Press again to cancel. Park near a supply post for repairs or call the kart over later. It keeps its damage. A wreck stays solid, and you can call a spare nine seconds after the wreck. Wait for the vehicle to come to rest before getting out. You can still use your race car if it is driveable.

### Beach-ball rallies

Tap **Beach ball** for a solo toss or stand 2–14 m from a friend on the same side of the barrier to pass. A return earns one point, or two for exchanging with a friend. A car or kart can bat the ball away. Three consecutive returns or a helmet bullseye earn a 12-second duck parade. The lead duck can bring your settled helmet back from up to 14 m away if the path is clear.

### Getting out during a race

Once the race starts, stop clear of the pit lane and turn off the engine. Tap **Get out** or press **F**. This also works once a retired car stops. The race continues and the car stays in place. Run with the left thumbstick or WASD / arrow keys. The camera and sound follow the driver. Track direction stays up the screen. The arrow and distance lead back to the car.

Use **Jump wall** or **Space** near a barrier to watch from behind it. **Jump back** brings you onto the live track. Try the outside wall in Formula or Stock and keep running away from the track for about 1½ seconds. A gust will send you tumbling back over the fence. You bounce twice, stand up and have two seconds of protection from traffic. Infield walls, pit ledges and the Suzuka crossing are safe. Running along the wall or staying put to take photos is safe too.

A moving car can knock you down. A glancing hit tips you over, and a faster impact can throw you into a short slide, roll and bounce. The barrier limits the slide. Ask another player to revive you, call the medic, or choose **End race**. Your driver stays solid through the tumble and after coming to rest. Another car can push or roll the driver again, even on a later lap or after a disconnect in multiplayer. The parked car stays solid separately. If you are still on your feet and your car is driveable, return to it, select **Get in** or press **F**, then restart with the engine button or **E**.

Face the intended direction and tap **Throw helmet** or press **H**. The button changes to **Pick up** and points toward your helmet. Follow the distance indicator and cross the wall if needed. Once the helmet has landed and slowed, approach within two metres on the same side of the barrier. The marker turns green. Tap **Pick up** or press **H** to put it on. You can throw it again immediately. Each driver has one helmet, and it stays on the course until recovered, even if you get back in the car. Cars can kick it up and take a small scuff at the front. The helmet alone cannot take a car out of the race. Everyone in the room sees the same trackside action.

## Pit stops

You can drive into the pits in every circuit class and in Total Chaos. The lane stays open on the final lap, even in a one-lap race. Hot Lap, Time Trial and Sprint have no pit stops.

**Drive in without a booking.** Follow the HUD arrow through the marked opening. Use the pedals to approach your box and brake as the distance counts down. The lane guide handles the final turn, queue and safe release. Once parked, choose the work and select **Start service** or **Use defaults**. Solo play pauses while you choose. Online, the race continues and the crew starts the default work after 15 seconds if you have not confirmed a choice.

**Book a guided stop.** Cars and ATVs can book ahead in any circuit race. Bikes, pods and chariots can book ahead in Endurance and Junkyard Grand Prix. Tap **Pit** or press **B** on the keyboard to plan service. **Stay out** cancels your call. For standard service and repairs, hold **Pit** for 0.4 seconds and release, press **Shift+B**, or select **Quick pit** from Actions. The crew guides you in at the next safe entry. Traffic or a late call can delay your stop until the next lap if one remains. Calls close after the last entrance.

**Edit a guided stop.** While the crew works, open **Edit stop**. You can confirm one revision with **Update service**. Changing the work restarts the service timer. **Keep plan** leaves the original job running. The clock keeps ticking online.

For cars, bikes and ATVs, choose a tire compound and optional bodywork and minor alignment repairs. Quick pit keeps your current compound. Pods recharge and can have their turbines and bodywork repaired. Chariots rest their team and can replace missing horses and repair the cart. The lane limiter is 55 mph for Stock and 80 km/h for the other classes.

A final-lap stop counts toward your race time even if your box is beyond the finish line. AI drivers plan guided stops based on wear, damage and event needs. They skip the final entry because there is no further lap to run. Driving into the lane without a booking and editing a work order at the box are player choices.

## Formula setup and strategy

Select **Race setup** beside the circuit name. Choose a circuit, 1/3/5/10 laps, grid size, starting compound and either DFE car 42 or a driver from the [2026 season-opening line-up](https://www.formula1.com/en/latest/article/who-are-the-2026-formula-1-drivers.3mVj9UTWK7Puz2QuScnzuz). Cars have original team-inspired colors and equal performance. Car 42 takes one regular seat. Pick a roster driver to race with all 11 team pairs on the full grid. Teammates share a pit box and queue if they arrive together.

**Driver styles** lists the 22 simulated personalities. These are gameplay choices. They vary how drivers approach a corner, defend, commit to a pass, conserve tires and choose a stop. The drivers take more risks late in a race. Before changing lanes they check for closing traffic, lateral movement and turn-in. They plan a path around stopped cars and anticipate where a runner is going. Each driver needs time to react, so stepping out in front of a car can still end your race.

The tire readout shows remaining life on the weakest tire. Soft has the most grip, medium is balanced and hard lasts longest. Wear depends on distance, corner loads, braking, sliding and damage.

Hard impacts fold the nose, sidepods and tail independently on each side. Head-on damage depends on how fast the cars close and how much of the two noses meet. A square impact can buckle both sides of the chassis, push the suspension inward and tear away the floor. Repeated hits can tear off panels and push wheels out of position. Crushed structure affects grip, drag, steering pull and braking, and stays damaged after panel repairs. An impact can also bend suspension and damage the floor. In Hardcore, a cooling leak can cause rising heat, power loss and eventual retirement. Lift off to cool down. Major suspension damage, the floor and mechanical faults persist after service. After a retirement, you can keep watching from the wreck while opponents race past. Select **End race** to dismiss the scene.

In Hardcore, heavy impacts can tear away the nose, an individual sidepod, the outer floor, or the rear assembly. Each detached end takes its wheels and wing with it. A severe head-on collision can leave just the cockpit. The remaining structure slides, spins and stays solid. Its collision box shortens to match each missing end, including when the driver is walking. Flying parts bounce off barriers and settle on the track. These parts are visual and do not cause secondary damage. Large parts last 90 seconds. Small fragments clear sooner. Secondary collisions with the wreck can remove more parts. Fire and explosion rolls stay independent of breakup.

An off-center hit at speed can kick the rear out. The car keeps traveling on its original momentum as it rotates. Steer into the slide, then straighten the wheel as the rear catches up. Braking hard transfers load to the front and can make the slide worse. Hardcore has the strongest response, Medium reduces it and Basic keeps the simpler handling.

Choose **Crash replays** beside Damage for eight Indianapolis examples using the race physics. Try the [Formula barrel roll](public/crash-test.html#rollover), [Stock roof slide](public/crash-test.html#roof-slide) or [kart fireball](public/crash-test.html#kart-fireball). [Head-on](public/crash-test.html#head-on) puts two cars on the same line at 160 mph each. [Fishtail](public/crash-test.html#fishtail) demonstrates a rear-quarter hit at 152 mph with a live rotation readout. Tap a preset to replay, drag the timeline for individual frames, or switch between quarter speed and full speed. The scenarios use repeatable impact angles and random draws so you can compare outcomes. They do not change race settings or join multiplayer rooms.

Local yellow flags show the distance to an incident. The minimap highlights the approach and the hazard. Slow for a yellow and be prepared to stop for a double yellow. A short green signal clears the warning. AI drivers slow in the affected area and look for space around a blocked lane. Local flags are advisory. In Casual with trackside activities enabled and in Total Chaos, a driver in a safety car can also call a full-course yellow for up to 12 seconds. The field slows to the safety car’s pace. A shared cooldown prevents back-to-back calls.

Open **Actions → Trackside** or press `/` on foot or after a wreck stops. Drive a safety car, tow truck, ambulance, fire engine or single-rider bicycle. Total Chaos also includes a police cruiser and helicopter. Use the vehicle action or press `E`, then tap **Hop out** or press `K` to get out. See the [fleet guide](test/fleet.md) for dispatch ranges, crew points and AI decisions.

## Racing the field

**Race setup → Driver styles** describes the field. Each opponent has a persistent style and a little variation in race form, reaction timing and preferred line. These are fictional tendencies. The simulation does not adjust performance to the player’s position.

On road courses, watch for a driver setting up wide, clipping the inside and opening the exit. Formula cars lose some corner pace in dirty air. Stock cars use the draft on straights. A car following for several corners may build a run, pull out to pass, then fall back in line when the gap closes. Drivers check the closing speed behind them, defend once on an approach and give room to faster cars putting them a lap down. A long chase on worn tires can lead to a missed apex. On longer runs a driver stuck in traffic can pit early for fresh tires if the team has a free bay and a gap for the rejoin.

On the Stock ovals, drivers may stay with a teammate, back off to build a run, or switch lines for help from a faster group. Indianapolis puts more emphasis on tire wear and clear air through the corners. Talladega favors sustained drafts and late challenges. Cars move toward pit road in stages and wait for space to merge.

When a wreck blocks the racing line, drivers judge the gaps around the remaining bodywork. They can queue at a narrow opening, change sides between pileups or stop until a blocked lane reopens. A sudden obstruction can still catch a driver by surprise.

A hard collision can prompt a driver to climb out after the car stops. Given the same impact and style, Stock drivers are four times as likely as Formula drivers to get out of a retired car. Some just throw their hands up. Others chase the driver involved and may shove them twice. When **Shove back** appears, use **E** or the controller's engine button to send them away. Running off also works. An AI with a working car can leave it once after repeated hard contact or a direct rocket hit, then return and resume racing. At most two drivers can pick a fight at once.

The server runs the same decision code as solo races. Tactical state stays in the simulation. To compare two builds, run `node test/ai-benchmark.js --tracks=spa,monaco,sonoma,indy,talladega,laguna,imola,suzuka,nord --laps=3 --seed=42` in this directory. It replaces the player seat with an AI driver and prints a JSON line per race. Compare finishers, contacts, stalls, lead changes, time alongside and time spent following. The benchmark is separate from the standard test suite.

## Multiplayer

Choose **Multiplayer → Create room** and share the six-character code or use **Copy link**. Up to three friends can join. Each friend opens the invite and selects **Join**, or enters the code in Multiplayer. The host can start with two, three or four drivers. The host chooses the series, track, laps, grid size, start mode and damage. Each player picks a driver in **Race setup**. Drivers can also choose their own transmission and starting tires where available. A duplicate choice gets a free teammate when possible, then another available car. The lobby shows each assigned number and applicable tires.

For a private race without AI, select **Multiplayer → Players only · No AI → Create room**. The host can also change this between races. The field contains just the two, three or four players who joined. This also works with **On foot**. If all remaining drivers wreck, they have 30 seconds to get out. The usual two-hour circuit race limit extends for long events based on race distance, with extra time for chariots and mixed grids. The room stays open afterward.

By default AI fills the rest of the grid. Four people on a six-car Formula grid race two AI drivers. The same room on a 22-car grid has 18 AI drivers. Stock has 33 cars in total. Online menus release your controls while the clock keeps running.

### Staying in a room

The same six-character code works across all circuit series and the Chariots arena. Tap the code during a race to share it. New arrivals during a race can wait for a place in the next lobby. They cannot take over a live driver. The host can change the setup between races within the current series. At least two connected drivers are needed to start.

- **Return to room** keeps your seat for the next race. Returning early retires your driver for this race. The host can end a race for everyone. **Leave room** gives up your seat.
- If the host leaves or drops, another connected driver becomes host. Reconnecting preserves your seat and the new host keeps control.
- If your connection drops, go back to the same tab. The game retries automatically. Refreshing that tab also works when browser session storage is enabled. A private seat key stays in that tab, separate from the invite.
- The server holds a disconnected seat for two minutes. Your controls go neutral and the others keep racing. If every racer drops, the race pauses until someone reconnects. Starting the next race with someone still away frees their seat.
- If you lose your tab or your reservation expires, join with the same code for the next available place. Occupied lobbies have no timer. A room closes once everyone has left or their reservations have expired and nobody is waiting.

### Race server

The Render service runs one in-memory Node process on the same branch. It simulates each room independently at 90 Hz and publishes 22.5 updates per second. The browser requests compact changes between full snapshots. Structural breaks carry the time, impact pose and missing parts once in the compact stream. Each client reconstructs the trajectories at 90 Hz. A slow connection resumes with a fresh full snapshot. The server supports up to 88 cars across active rooms. Use Node 20 or newer. In `server/`, run `npm ci --omit=dev --ignore-scripts`, `npm test` and `npm start`. The default port is 10000 and the readiness endpoint is `/health`. For local clients, set the endpoint in `public/online.js` to your local server and use a localhost static preview. The public server can take time to wake after inactivity. An instance restart clears rooms.

## Design

- Spa coordinates are adapted from Tomislav Bacinger's [F1 circuits](https://github.com/bacinger/f1-circuits) under the included MIT license. Laguna Seca is an original approximation based on its [circuit description](https://weathertechraceway.com/pages/track-information), including the Corkscrew turns. The turns are smoothed. Gravel beds and barrier positions are approximations for gameplay. See `track.js` for the shared road and runoff geometry.
- The Indianapolis oval uses [INDYCAR’s published dimensions](https://www.indycar.com/news/2023/05/05-19-setup-indy). The 4,023 m approximation has an inside pit lane, two long straights, two short chutes and four left turns. Banking rises smoothly to 9.2° and affects tire load and the angled view. The display below the map shows the turn and banking. Indy uses the regular race settings, cars and grid.
- **Nürburgring** runs the 20.832 km Nordschleife. This original arcade layout draws on the [sequence of bends](https://cuoresportivo.com/en/place/nurburgring/nordschleife/) and [elevation by section](https://www.nordschleife-btg.net/nordschleife/sections/). The game rounds the bends, widens the road and makes room for a full grid and pit lane at T13. Both Karussells have concrete banking that affects corner speed, grip and camera roll. Check the name under the elevation profile to learn each section. Endurance tires give roughly one lap on softs, two on mediums and three on hards here.
- The elevation curves connect selected reference points from [Laguna Seca](https://weathertechraceway.com/pages/track-information), [IMSA](https://www.imsa.com/events/2026-weathertech-raceway-laguna-seca/?tab=circuit) and [Spa’s map](https://www.spa-francorchamps.be/assets/e70cff50-ae5d-4aaa-896b-54c8a953a357/all-plan-acces.pdf). These are approximations with a smooth transition through the lap seam. Gravity changes speed and braking distance, while compressions and crests change tire load. The profile below the minimap shows track progress and signed grade. The angled view follows elevation in the camera’s direction. The flat view keeps the same physics.
- `race.js` steps at 90 Hz. The stick changes the player’s heading in world space. Neutral input holds that heading unless damage or contact intervenes. AI drivers choose a lateral line and speed within the track model. The stock car rolling start and the requested pit sequence follow a predefined route. Speed and tire grip limit the achievable rate of turn. Braking early helps the front tires hold a line. Gravel traps slow grounded vehicles more than graded gravel. The effect varies by class, and hovering pods are unaffected. Steer back toward the road at low speed to recover.
- Intact cars use oriented rectangles in world space, 5.76 × 2.86 m in Formula and 5.2 × 2.34 m in Stock cars. Wing loss, crumpling and missing sections shorten the collision box around what remains. After contact, the game rechecks nearby cars so a pileup against a wall can separate. Collision severity comes from closing speed, contact angle and barrier shape. Continuous contact rolls damage only once.
- Basic limits damage. Medium permits wing loss and punctures. Extreme head-on crashes can tear away the nose, both front wheels, a sidepod and the floor, ending the race for both drivers. Hardcore adds wheel loss, cooling, electrical and powertrain faults and race-ending crashes. A damaged engine can overheat under sustained load. Ease off below three-quarter throttle to manage it.
- Probabilities in `damage.js` are gameplay tuning choices. For a pristine car at maximum load, the per-distance hazard gives about 0.25% unscheduled fault probability over 7.004 km. Load and existing damage affect the risk. Impact fires require at least 0.83 severity. Speed and the exposed side of the engine bay affect the risk. Some fires start with a brief explosion. Exceptional hits can cause fires in Medium, while Hardcore allows them over a wider range. A broadside or an angled strike that trips a wheel can launch a vehicle. A hard landing damages the floor and an inverted vehicle scrubs off speed on its roof.
- In Formula, a synthesized V10 plays through Web Audio with a 19,000 rpm redline, a ten-pulse exhaust cycle, intake harmonics and overrun crackles. An original 173-cycle pressure sample adds small variations in combustion and header resonance. Filtered reflections and pass-by air noise complement the direct engine sound. The five strongest opponents share a bounded stereo mix based on physical distance, heading, relative velocity and the travel time of sound. Distant engines lose high frequencies first and fade out across 2.3–3.2 km. The field comes forward in the mix when the player switches off or retires. The eight-speed gearbox feeds the engine pitch and rev display, including upshift cuts and downshift blips. Nearby opponents pan with position. Muting audio keeps the gear display active.
- Hard braking, sliding, high-speed steering overload and punctures feed a shared tire noise and skid mark signal. Marks stick to the road and fade after 32 seconds. Each wheel leaves its own trail while in contact with asphalt.
- The renderer uses projected body panels and cylindrical tires with layered damage effects, a cached track plane, and multiple camera projections. All driving views follow the player’s heading. Smoothing only changes the camera rotation. Auto can lower the scene resolution or switch to a smaller Canvas 2D projection on slow devices. Low and High override it. The HUD uses CSS coordinates independently. Safari gesture handling and visual viewport compensation keep the controls in view when the browser zooms. See [DFE rendering and performance checks](../../docs/3d-game-performance.md).
