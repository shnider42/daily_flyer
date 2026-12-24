# Pocket Grove

A standalone 3D virtual pet game for Daily Flyer. Hatch Pip and Dew, rename them in the Journal, give them a berry or a cuddle, and explore a little hillside garden. Play fetch, swim and take a skateboard for a spin. The board can throw a rider if you miss the jump. A cuddle helps a nervous rider get back on.

Pip learns running more quickly on the skateboard and often seeks out the board. Dew prefers the water. Training and bonding grow the pets and their sprouts. In the Brook Dash the selected pet is your entry. Other runners are local AI, including your other pet if it has hatched. Fullness affects pace, swimming affects the pond section, and bond extends the three timed cheers. Finishing earns training and berries. Time in the garden advances only during active play.

## Version 1.1

Pip and Dew have new low-poly models, painted faces and portraits. The garden has a lower camera, and Brook Dash opens with a stadium lineup before the camera swings around to follow the race. Version 1.0 gardens load automatically in the same browser.

## Controls

| Action | Touch or mouse | Keyboard | Standard gamepad |
| --- | --- | --- | --- |
| Move | Tap ground or use touch stick | WASD or arrows | Left stick |
| Camera | Drag, pinch or wheel | | Right stick |
| Hatch, pet, jump, cheer | Tap the egg or the action | Space | A |
| Switch | Portrait | Q | LB or RB |
| Feed | Feed | F | X |
| Play | Play | T | Y |
| Journal | Journal | J | LT |
| Race | Race | R | RT |
| Navigate menus | Tap | Arrows and Enter | D-pad and A |
| Settings or back | Gear or close | Esc | Menu or B |

## Development

Run `npm ci`, `npm test`, then `npm run build` from this directory. Serve `dist/` using an HTTP server. Requires WebGL 2. No runtime CDN, backend or account is needed. One localStorage save per browser and site under `dfe.pocketGrove.v1`. Clearing site data removes progress. Cross-device sync and multiplayer are outside this release.

The models, world, controls and icons are built for this game. Includes an original instrumental loop made with Sound. Three.js, Russo One and Barlow licenses are copied to the build.
