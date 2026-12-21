# Allston Christmas

An original, mobile-first moving day game for Daily Flyer. September 1, Boston. Pack an open moving truck at three curbs, protect your best finds and get to Oak Square with the most valuable haul. The streets and hazards are fictional arcade interpretations.

## Play

- Tap a curbside find for an automatic spot or drag it into the truck. Swipe through the remaining finds. Select a loaded item to rotate, unload or strap it. Two straps can be in use, and they can be moved at any pickup.
- Press Drive, then hold Gas (Up, Right, W or D) to move. Release to coast. Brake (Down, Left, S or A) before a hazard. The warning bar empties on arrival. Honk (Space) while a double-parked car is signaled. Slow to 15 MPH to take the exit before the low bridge.
- Earn the surviving cargo value, $15 for each clean pass, and up to $620 less $8 per driving second for bringing cargo home. Hitting a parked car costs $75. Missing the exit costs $250. Repairs can push a run into the red. Time spent rearranging furniture does not count.
- For two players, create a room, give a friend the link or code, then both ready up. The course and initial finds match. Opponents see each other's progress. A lost item appears with a star at the other player's current or next pickup if one remains. The higher net score wins. Both players can request a rematch.

## Run locally

With Node 22 or newer, run `npm ci`, `npm test`, then `npm start` here. Open http://localhost:8080 or set PORT. Use two tabs for a private race. The HTTP service serves the game and /healthz, and upgrades /ws on the same host. No third-party services, accounts, secrets or database are needed.

## Implementation

Canvas scenery, vehicles, cargo and synthesized Web Audio are original. Local npm assets include Matter.js (MIT), ws (MIT), Lilita One and Barlow (SIL Open Font License). The fixed-step simulation runs in each browser. Loose items collide in the truck's frame and protected items act as static anchors. At each pickup the surviving items are returned to their packing slots for adjustment. Packing uses rectangular bounds, so apparent gaps inside illustrations are unavailable.

Rooms are casual and ephemeral. The server validates message types and limits traffic, but trusts local driving and score calculations. Disconnecting closes the room and the other truck can continue solo. Restarts clear all rooms. Only personal best and audio preference persist in local storage.

On Render use a free Node web service rooted at `games/allston-christmas` on branch `feat/allston-christmas`. Build with `npm ci && npm test` and start with `npm start`. Health check at `/healthz`.
