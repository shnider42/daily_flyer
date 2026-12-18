# Track invasions and parachutes

Open **Actions → Trackside** or press `/` on desktop. In each case the original vehicle stays at its race position. A successful attempt adds crew points, never laps or race positions.

## Total Chaos crossing

Choose **Track invasion** on foot on the live side of the rail, or after a retired car stops. Follow the orange pointer to the orange circle on the other side. Run around the nose or tail of your wreck first. Dash can help. Security gives a short head start, then catches up. You have nine seconds. A successful crossing earns six points. Being caught, running out of time, taking a ride or stepping out of the challenge earns none. The next attempt changes the costume.

## Parachute

In casual circuit races with trackside activities enabled, or in Total Chaos, choose **Parachute** on foot to launch. You can also bail out of an airborne or burning Comet, or deploy immediately after ejecting. The separate Stunt Park keeps its own respawn.

Steer with the walking controls and guide your shadow toward the teal circle. The canopy opens automatically. Tap **Flare** once below two metres to slow your descent. Desktop players can also press the backslash key. A soft landing earns one point. Landing on the circle earns four points, or eight if you flare in time. Traffic can still hit you on final approach.

## Checks

- Run `node --test test/stunts.cjs server/stunts.test.cjs test/chaos-tactics.cjs server/combat.test.cjs` in the game directory.
- In a players-only room, try a crossing and a glide at the same time. Confirm both players see the same guard, canopy, landing and score. Try ejecting and deploying before the first acknowledgement.
- A few retired Total Chaos drivers attempt one crossing or glide. They yield to another attempt and approaching traffic, move around wrecks, steer away from busy landing pads and flare near the ground. A pilot can escape a burning Comet. The active grid keeps racing and gives runners and descending pilots room.
- Confirm both controls stay unavailable during competitive and timed races. The crossing is exclusive to Total Chaos.
