# Kirby, NO.

A DailyFlyer single-player apartment game. Rack up the biggest bill you can from 3 to 6 a.m. without letting the human catch you. The 90-second night begins in the kitchen. Move right for the living room and bedroom.

|Action|Touch|Keyboard|Xbox layout|
|---|---|---|---|
|Move|Left or right arrow|A / D or left / right|Left stick or D-pad|
|Sprint|Keep moving|Keep moving or hold Shift|Keep moving or use RT|
|Jump / double jump|Up arrow|Space, W or up|A|
|Swat once|Paw|X or J|X|
|Fake sleep|Zzz|Z or K|B|
|Pause|Pause icon|Escape or P|Start|

Swat when the value appears. Get behind a fragile item to push it in the right direction. Chain breaks within 4.5 seconds to earn extra. You can bluff through an inspection if you stay still until the meter fills. The first sprint across the sleeping human each night is worth $150. Foil alerts the human, putty absorbs one push, and night lights extend their view.

Best successful night and sound preference stay in the browser. The game makes no API requests and uses no tracking. Audio is synthesized in Web Audio after a gesture. Illustrations and animation use Canvas 2D. The Nunito font is bundled under the SIL Open Font License in site/OFL.txt.

## Run locally

From this directory, run `node test.cjs` and then `python3 -m http.server 8000 --directory site`. Open http://localhost:8000.

Render serves `site` from `games/kirby-no` on branch `feat/kirby-no`. The build command is `node test.cjs`. No installation or database is needed.

## Mobile gestures

Keep the viewport at device width with an initial scale of 1. The inline DFE handler in site/index.html applies touch-action manipulation to ordinary controls so rapid taps reach the game. Only pointer-driven controls opt into cancelling native touchstart. Menus still use browser clicks. If the page is already enlarged, release the touch guard and allow pinch gestures even over the controls.

On iPhone Safari, test two rapid paw taps from the starting position ($15), two jumps while holding a direction, and pinching back to normal size over the controls after zooming in. Check that lifting both fingers clears both controls. Repeat after rotating the phone and opening Help.
