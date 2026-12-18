# Ghost racing and verified times

Choose any circuit, one of the five single-class grids and Sprint, Hot Lap or Time Trial. A clean run saves a ghost on this device. Choose **My best**, **Leader** or **Off** on the start or pause screen. Tap a name on the **Verified** board to race that driver's ghost or copy a challenge link. Each link follows that driver's best on that specific board, including improvements after sharing. A challenge adds a **Rival** choice.

The translucent cyan vehicle and map marker are visual only. Sector gaps compare against the selected ghost. Flying starts align at the stripe. Trials use the entire three-lap trajectory. No ghost occupies a grid slot, collides, gives a tow or joins multiplayer. The Classic tab preserves older, unverified results separately. The local list still contains up to ten clean runs, including older times without recordings.

## Deployment

Apply [records-ghost.sql](../server/records-ghost.sql) after [records.sql](../server/records.sql). It reuses the existing records credentials and creates a separate private table and restricted RPC. Deploy the race service and matching browser scripts together. The original records endpoint and table remain available for old clients. New verified requests use GET and POST on `/records?verified=1`. Only the race service can write the verified table through the RPC. A public challenge ID is a random UUID per board, separate from the driver's private identifier.

## Verification and limits

The browser quantizes steering and throttle to 12 bits before driving. Four-byte words carry those axes, boost, engine status and up to 64 repeated ticks. With sharing enabled, an eligible improvement sends its controls and pod chassis, if applicable, alongside the time and splits. Offline attempts retry with the original alias. Input logs stay in pending storage only until accepted or rejected. Turning sharing off keeps new attempts local. Ghost visibility and sharing are independent preferences.

The service replays those controls from the initial grid in a bounded worker using the shared 90 Hz simulation. It requires a clean finish on the final tick and exact agreement on every cumulative split and the finish to the millisecond. Continuous Hot Lap sessions include the approach and preceding attempts to establish speed and vehicle state. Only the server's sampled racing line, pose, pod model and splits are saved for playback alongside the verified result. The server discards the controls. Verification demonstrates a reproducible drive under the game's physics. It cannot establish that a human provided the inputs.

A recording accepts up to 900,000 compressed words or 1,620,900 simulation ticks. Restart a long session if the menu reports that recording reached its limit. A rejected replay leaves the local result and ghost intact. A server timeout or busy queue leaves the best pending for retry. Playback typically samples every 100 ms and progressively widens that interval for very long attempts. The local ghost cache evicts older boards at roughly 1.3 million characters. Local result history is separate.

## Checks

Run `node --test test/ghosts.cjs test/records.cjs test/timed-race.cjs server/ghosts.test.cjs server/boards.test.cjs` from the game directory. The replay tests use real driving inputs across all five classes, a second flying lap, a full three-lap trial and an HTTP verification worker with a simulated storage RPC. Additional checks exercise the five-hour trace bound, rejected times, private attempts and offline retries.

For a mobile smoke check, finish a clean Sprint, choose a driver on Verified, copy the link and open it in a fresh browser. Confirm the name, format and venue, race the ghost, then pause and switch it off. Check that the cyan vehicle and marker disappear and the clock resumes at the same elapsed time. Confirm that a wall strike produces no new ghost or verified result.
