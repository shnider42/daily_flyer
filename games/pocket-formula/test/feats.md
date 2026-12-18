# Total Chaos leaderboards

Open **Chaos records** from the Total Chaos menu. Pick a circuit and challenge. Your device best includes private attempts. The shared list shows ten drivers and your own rank, including outside the top ten. The first driver to post a tied score keeps the higher position. Each browser has one entry per circuit and challenge.

| Challenge | What counts |
| --- | --- |
| Fastest Great Escape | Lowest elapsed time for a complete Great Escape. A retirement, disconnect or crossing on foot earns no time. |
| Longest flight | Greatest horizontal distance in a single landed flight. Try the Comet or a parachute. |
| Vehicles destroyed | Other vehicles disabled by direct impacts or weapons in one session. Previously wrecked vehicles earn no extra credit. |
| Drivers rescued | Distinct drivers pulled to safety or revived in one session, including by player ambulance. |
| Longest pursuit | Time spent moving during one continuous wanted period. The chase counts when the stars clear or the race finishes. |
| Rides stolen | Successful takeovers in a single session. Interrupted attempts earn no credit. |

The simulation counts each human seat separately. Switching vehicles keeps the driver's totals. AI drivers can affect these challenges through ordinary actions. They have no browser identity and never post results.

These are casual, player-reported scores. They do not affect timed records, championship points or race classification. Rooms simulate actions on the server. A browser still submits its own personal best. The service checks names, event IDs, circuits, request sizes, score bounds and submission rates. It does not verify a complete replay of a Chaos race.

## Sharing and recovery

The boards use the same anonymous driver ID and name as timed records. Turn off **Share Chaos scores** to keep future results on the device. Turning off sharing on the timed leaderboard also disables Chaos submissions. Neither change removes scores already shared. Private attempts stay private when sharing resumes. Offline submissions are saved for retry on the corresponding leaderboard. With browser storage blocked, only session bests are available.

## Deployment and checks

Apply `server/records-feats.sql` once after `server/records.sql`. The service uses the existing database credentials and secret. The new private table and `pf_feats` function are separate from race times and ghosts. Public roles cannot read the private table. A missing migration or unavailable service leaves local bests usable.

Run `node --test test/feats.cjs server/feats.test.cjs` from the game directory. To check the UI, switch circuits while standings load, verify the device best changes with the selected challenge, use Refresh after going offline and reconnecting, then leave with Done, Escape or controller Back.
