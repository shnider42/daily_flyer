# Dewdrop Garden

A single-player 3D creature garden made for DailyFlyer. This project owns its models, simulation, controls, and browser storage. No accounts, network data, or asset downloads are needed once the game loads.

## Play

Tap the egg, then Hatch. Pick up a friend or walk to the pond, shake fruit from trees, and pet or feed your creature. Each friend has a favorite skill. Answer their requests to earn extra bond.

Explore Bramble Wood, Shell Beach and Cloud Peaks. Walk up to a wild animal or use Find. Each new friend unlocks a body part and a free lesson. Revisit to earn more lessons or spend one fruit for an extra session. Use Style to swap parts and turn around to inspect tails and wings. The strongest skill produces a small visual upgrade at 24 points and a second at 55. Sun alignment makes petting more effective. Moon alignment helps friends follow you faster.

Enter any of three races. The running, swimming, flying, endurance and power sections use your creature's training. Use your three cheers wisely. Each race awards a cosmetic for finishing. Placing in the top three unlocks the bow and winning unlocks the crown.

Two parents each need 20 bond and at least one skill at 24. Spend two stars in Nursery for an egg. A new friend inherits two pigments and two markings, a talent, and a portion of both parents' training. The equipment stays with each parent. Pairing excludes direct parent-child and sibling relationships. Five friends can play outside at a time, and the nursery holds 32 total.

## Controls

Use the on-screen buttons, tap the ground to walk, drag to look around and pinch to zoom. Tap the portrait to view the journal and rename friends. The settings menu contains the complete keyboard and standard controller mappings.

## Build and test

Use Node 22 or newer. Run `npm ci`, `npm test` and `npm run build`. Serve `dist/` as static files. WebGL 2 is required. Local saves use `dfe.dewdrop.v1` on the current browser and origin. Reloading returns to the garden. The game pauses when the browser tab is hidden.

Three.js, Fredoka and Nunito license texts ship with the bundle. The original instrumental loop was created with Sound for this game.

## Moving a garden

Open the original site in the same browser and profile you used to play. In the Garden menu, choose **Export save**. On the new site choose **Import save**, select the JSON file, check the preview and confirm **Replace garden**. The previous local garden is available under **Restore previous save** until another import. Keep the file as a backup. This is a one-time copy and the two sites save independently.

## DailyFlyer deployment

The Render static site uses branch `feat/dewdrop-garden`, root `games/dewdrop-garden`, build command `npm ci --include=dev && npm test && npm run build` and publish directory `dist`. The build includes models, styles, fonts and the local soundtrack. No server process or keys are required.

Use the [DailyFlyer 3D game performance guide](../../docs/3d-game-performance.md) for release checks on desktop and phone.
