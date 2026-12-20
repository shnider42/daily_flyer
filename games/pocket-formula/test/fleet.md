# Trackside vehicles

Start on foot or stop, switch off the engine and step out. After a retirement, wait for the wreck to stop. Open **Actions → Trackside** or press `/` and choose a ride. Drive with the usual controls. Tap the vehicle action, press `E`, or use your mapped engine button (Xbox **B**, PlayStation **Circle** by default). Tap **Hop out** or press `K` to brake and get out. In multiplayer, an immediate exit after using a service tool waits for the reply and applies only to the same ride. The cyan ring on the map and the distance arrow point to the nearest job.

These rides are available in Casual with trackside activities enabled and in Total Chaos. The cruiser is exclusive to Total Chaos. Competitive racing and timed runs keep the fleet off the circuit. The driver's original car keeps its lap count. A support vehicle cannot earn a lap, a finish or a kart time.

| Ride | What to do |
| --- | --- |
| Safety car | Use **Yellow** to slow the field for up to 12 seconds. Drivers keep steering and braking. The pace follows the safety car between 65 and 101 km/h. Choose **Green** for an early release. The whole room shares a 50-second cooldown from activation. |
| Tow truck | Stop within 10 m of a stationary, retired wreck. A human driver must have exited. Extinguish any fire first. Once an extracted driver is safe at the rail, you can hook the empty wreck. The truck shows the target number when ready and explains blocked hooks. **Hook** the wreck and steer gently toward the shoulder. The cable pulls when taut and releases at the shoulder for four crew points. Use **Unhook** to drop it early. A blocked or overstretched cable can let go. Each wreck can move up to 45 m along the course. |
| Ambulance | Stop within 6 m of a downed driver or a football player after they land. **Revive** gets them on their feet with the usual protection and awards six crew points. An existing helper keeps the job. Damage to the car stays. |
| Fire engine | Press **Spray** within 15 m of a burning vehicle. The roof cannon extinguishes one fire and earns three crew points. |
| Police cruiser | In Total Chaos, **Radio** a sighting within 65 m of a wanted driver. Dispatch refreshes the pursuit without adding stars or duplicating patrols. |
| Bicycle | Pedal with the accelerator. **Sprint** gives a three-second burst. Tap the brake to stop or hold to walk the bike backward. This is a single-rider bicycle. |

## AI and multiplayer checks

Retired Total Chaos drivers can volunteer once after checking for nearby aid and racing opportunities. They skip busy approaches and existing responders. A nearby casualty, fire or wanted driver takes priority over a safety response to multiple wrecks. Otherwise some clear a wreck or ride a bicycle. They use the same steering, action checks and cooldowns as players. Drivers still racing give the service vehicles room and suspend passing attempts during a safety intervention.

Run `node --test test/fleet.cjs server/fleet.test.cjs` in the game directory. In a players-only room, use a safety car and bicycle simultaneously. Check the separate controls and the shared yellow, then switch vehicles while the cooldown runs. On a full grid, check that every dispatch starts clear of the parked cars. During a rescue, check that neither the wreck nor its driver gains a lap.
