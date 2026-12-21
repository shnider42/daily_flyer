# Kirby, NO.

[Play on Render](https://dfe-kirby-no.onrender.com/)

Pick a cat, an opponent, and any of seven levels. From 3 to 6 a.m., rack up points by knocking things off shelves, collecting goldfish and pestering the human. Get away with at least one trick, fish or breakage and survive until dawn to save your score. Breaking every object ends the night early.

Kirby is a black cat with a stronger swat. Panda is a tuxedo cat with more jump height. Tom moves faster. Krista gets out of bed sooner, sees higher shelves and spends longer checking if the cat is really asleep.

| Action | Touch | Keyboard | Xbox layout |
|---|---|---|---|
| Move | Left or right arrow | A / D or left / right | Left stick or D-pad |
| Sprint | Keep moving | Keep moving or hold Shift | Keep moving or use RT |
| Jump / double jump | Up arrow | Space, W or up | A |
| Drop through a shelf | Down arrow | S or down | D-pad down |
| Swat once | Paw | X or J | X |
| Meow | Cat face | E | Y |
| Fake sleep | Zzz | Z or K | B |
| Map and pause | Fish counter or pause | Escape or P | Start |

Use the D-pad or arrow keys in the cast picker. Up and down switch between cat, human and level. Left and right cycle through the choices. Press A on the controller or Enter on the keyboard to start.

## Tricks

- Meow to wake the human for $35 or lure an awake one for $20. Make them abandon the search for another $75. A convincing fake nap earns $25. Stay still until the inspection meter fills.
- Tap the paw next to an awake human's ankles for $90 or land on their head for $110. Both give you a short opening to escape.
- Tap the paw on the bed to tug the blanket for $125. Sprint across the sleeper for $150 once per night.
- Each trick pays once per room until you break something or grab a fish. You can still meow to distract the human after the six-second cooldown.
- Get behind a fragile item and swat when the value appears. Every tap gives a nudge. Chain breaks within 4.5 seconds and drop things from high shelves for extra points.

Try the Aquarium combo. Drop to the floor, meow, then fake sleep. When the human leans in and the ankle prompt appears, swat and quickly play asleep again. A successful decoy and bluff bring the total to $225.

## Levels

Each level contains three rooms, with one goldfish near the top of each climb. Collect them for $100, $100 and $300. The map shows the cat in white, the human in red, special platforms in cyan, and any challenge object with a pink star. Foil alerts the human, putty absorbs one push, and night lights extend their view.

| Level | Climb | Challenge |
|---|---|---|
| The Apartment | Counter and shelves | Sprint over the sleeper |
| Moon Garden | Striped spring pads | Break the rare orchid |
| Midnight Records | Sliding shelves | Smash the signed guitar |
| The Aquarium | Bubble lifts | Pull off two pranks |
| Cat Museum | Moving alarms | Topple the royal crown |
| Star Theatre | Low gravity | Chain three breaks |
| The Clock Tower | Eleven tiers, lifts, springs and alarms | Break the cuckoo clock |

Earn one star for a successful night, one for all three fish, and one for the level challenge. Stars from successful runs accumulate to a total of 21. Best scores, stars, last selections and sound preference stay in this browser. There is no account or server-side save.

The game uses Canvas 2D and Web Audio. Music and sound effects begin after interaction. The Nunito font is bundled under the SIL Open Font License in site/OFL.txt.

## Run locally

From this directory, run `node test.cjs` and then `python3 -m http.server 8000 --directory site`. Open http://localhost:8000.

Render serves `site` from `games/kirby-no` on branch `feat/kirby-no`. The build command is `node test.cjs`. No installation or database is needed. The tests cover gestures, scoring, opponent behavior, hazards and all 84 combinations of room, cat and human. Run `node climb-check.cjs --sprint` to repeat the navigation tests with manual sprint.

## Mobile gestures

Keep the viewport at device width with an initial scale of 1. The inline DFE handler in site/index.html applies touch-action manipulation to ordinary controls so rapid taps reach the game. Only pointer-driven controls opt into cancelling native touchstart. Menus still use browser clicks. If the page is already enlarged, release the touch guard and allow pinch gestures even over the controls.

On iPhone Safari, test two rapid paw taps from the starting position ($15), two jumps while holding a direction, and pinching back to normal size over the controls after zooming in. Check that lifting both fingers clears both controls. Repeat after rotating the phone and opening Help.
