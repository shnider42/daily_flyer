# Trackside jobs

After a retirement, tap **Trackside** next to **End race**, press **/**, or use **Actions → Trackside**. On foot, use the wheel or **/**. You can switch jobs while the race continues. Leave a ride or land before switching. If thrown from your ride, you can spectate while waiting for help. **Off duty** returns to the fallen driver. Taking a job preserves the original DNF, damage and race number.

| Job | What to do |
| --- | --- |
| Marshal | Once the wreck stops, step out and vault behind the wall for cover. Watch the estimated arrival of approaching cars. Use **Wave flag** or **Q** for a five-second yellow. Drivers see the warning, AI slows on approach and a successful warning earns one crew point. The flag takes twelve seconds to reset, even if you change jobs. |
| Pit crew | Choose another driver with the arrows. **Prep stop** reserves one helper until you switch assignments, the driver finishes or the stop happens. The driver still chooses whether to pit and what to repair. Actual service can be up to 0.8 seconds quicker for Formula and 1.5 seconds quicker for stock cars. A completed assist earns three crew points. When the crew is ready or there is no pit stop available, **Spotter** sends a report to the selected driver's HUD. |
| Commentator | Follow live drivers and cycle Angle, Chase and Overhead views. **Go live** sends a short call about the current battle, caution, pit visit or running order. The host derives it from race state. Each speaker has a ten-second cooldown and only one public call can be on screen at a time. |
| Spectate | Competitive races and races with activities disabled allow camera changes only. Timed runs have no trackside jobs. |

On the broadcast panel, use **[** and **]** to change drivers, **C** to change the view and **Y** for the contextual radio or service action. On a controller, hold the Actions button, tilt the right stick to a choice and release. **Off duty** closes the job. A marshal stays on foot until they return to their vehicle.

AI volunteers after a DNF use the same exit checks and flag timers. Their decision depends on the driver, incident location and time since the crash. A busy shoulder, an occupied marshal post, fire or another ongoing activity can keep them in the car. They vault to cover before warning nearby traffic, then leave after the field passes or their shift expires. Pit helpers wait for an actual pit order or a car in the lane. Extra helpers cannot stack time savings. Only players choose a viewing angle, cycle drivers through the menu or broadcast commentary.

## Verification

Run `node --test test/roles.cjs server/roles.test.cjs` from the game directory. The room tests start three clients just after a crash and check compact updates, changed jobs, forged inputs, independent controls and the spectator-only rules.

For a manual pass, try a portrait phone and rotate into landscape while following another driver. Check that the map follows the selected car, the radio stays clear of the pit button and changing targets leaves the DNF unchanged. Repeat with keyboard and controller, then switch to Marshal and check that approaching traffic responds to a yellow.
