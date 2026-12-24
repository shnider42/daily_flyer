# Pocket Grove

A standalone 3D virtual pet game for Daily Flyer. Hatch Pip and Dew, rename them in the Journal, give them a berry or a cuddle, and explore a little hillside garden. Play fetch, swim and take a skateboard for a spin. The board can throw a rider if you miss the jump. A cuddle helps a nervous rider get back on.

Pip learns running more quickly on the skateboard and often seeks out the board. Dew prefers the water. A hatchling can inherit either training affinity. Training and bonding grow the pets and their sprouts. In the Brook Dash the selected pet is your entry. Other runners are local AI, including your other pet if it has hatched. Fullness affects pace, swimming affects the pond section, and bond extends the three timed cheers. Finishing earns training and berries. Time in the garden advances only during active play.

## Version 1.2

### Exploring and training

Pick Explore to take your selected pet to Honeywood, Ripple Bay or Moonfen. Walk up to the two animals in each biome or tap Track to approach them. Each animal gives one free lesson per visit and unlocks a part for the whole garden. When both animals have been found, Gather locates any remaining berries. Return to the grove at any time. Reloading also brings you home with your discoveries.

In Train, repeat a lesson with any pet for one berry. In Style, wear or remove ears, feet, a tail and one competition prize. Use Turn around for a better view. Outfits are individual and never alter a pet’s genes.

The leading skill adds a small feature at 40 and enhances it at 70. Run grows ankle plumes, Swim grows fins and Bond grows a flower. Changing the leading skill changes the feature. The most recent lesson breaks ties. Petting, feeding and gentle lessons lead to longer cheers. Fetch, skating and bold lessons lead to faster trail movement. The Journal shows the current alignment.

### Competitions

Finish Brook Dash to unlock a ribbon. In Ring Rush, steer through six gold rings at Ripple Bay in order. There are two boosts. Finish for goggles, and earn a crown by beating 14 seconds or matching it, or by winning Brook Dash. Personal bests belong to each pet. The berry basket holds up to 20.

### Family

Hatch both starters and reach 15 Bond with each, then choose Nursery and spend four berries to make an egg. Bring the egg into either garden spot and hatch it. The other pet rests safely in the nursery, and you can swap back anytime. After the first egg you can pair the selected pet with a visiting partner. Close relatives cannot pair.

A baby gets a species, color, pattern and training affinity. Two inherited pigments can blend, and a pair of hidden markings can combine. For example, a spots allele and a stripes allele make stars. The nursery and Journal show the resulting coat and ancestry. Saves from earlier versions load automatically on the same site and browser.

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
| Explore | Explore or Map | E | D-pad up in the grove, Y on a trail |
| Track, gather or boost | Track, Gather or Boost | Space | A |
| Competitions | Compete | R | RT |
| Breeding and swaps | Nursery | N | D-pad down |
| Navigate menus | Tap | Arrows and Enter | D-pad and A |
| Settings or back | Gear or close | Esc | Menu or B |

## Development

Run `npm ci`, `npm test`, then `npm run build` from this directory. Serve `dist/` using an HTTP server. Requires WebGL 2. No runtime CDN, backend or account is needed. One localStorage save per browser and site under `dfe.pocketGrove.v1`. Clearing site data removes progress. Cross-device sync and multiplayer are outside this release.

The models, world, controls and icons are built for this game. Includes an original instrumental loop made with Sound. Three.js, Russo One and Barlow licenses are copied to the build.
