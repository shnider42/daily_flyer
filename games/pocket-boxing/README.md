# Pocket Boxing

An original, browser-local 2D boxing game in the DailyFlyer Pocket Sports collection.

## Play

- **Quick bout:** select one of four fictional opponents and Club, Contender, or Champion difficulty.
- **Club ladder:** beat Eddie Finch, Rosa Vega, Miles Reed, and Vera Stone in sequence. Completed wins save the next opponent on the current browser. A loss ends the run; a draw lets the player retry that opponent.
- **Training:** unlimited practice against a passive sparring partner. Knockdowns automatically reset. Training does not change the record.
- **Local 2P:** two players share a keyboard. Both players' bindings can be changed. This release does not provide online rooms or remote multiplayer.

Quick bouts support 1, 3, or 6 rounds, with 60, 90, 120, or 180 seconds per round. The default is three 90-second rounds.

## Combat

Boxers face each other automatically. Move to manage range, use short combinations, and allow stamina to recover. Jab, cross, hook, and body shot have different range, windup, recovery, power, and stamina costs. A 160 ms input buffer accepts one follow-up punch near the end of recovery.

Guard absorbs head shots while body shots work underneath it. Sustained guard and repeated impacts wear its integrity down. A timed slip avoids a head shot and opens a short counter window. It does not avoid body shots. Missed heavy punches also expose the attacker to a counter.

Health depletion causes a knockdown and freezes the round clock. Hold recovery to beat the ten count; tapping repeatedly provides no advantage. Recovery becomes harder after accumulated knockdowns. The same recovery formula applies to the AI. Three knockdowns in one round cause an arcade TKO.

Completed rounds use transparent arcade judging, weighted by clean punches, damage, and counters. The round winner scores 10 and the loser 9, with an additional point deducted per knockdown. Even rounds start at 10–10. Total completed-round points determine the decision. Results show landed/thrown punches, accuracy, clean hits, body shots, counters, knockdowns scored, and the full scorecard.

## Controls

| Action | Red corner | Blue corner (local 2P) | Touch |
| --- | --- | --- | --- |
| Move | W A S D | Arrow keys | Left stick |
| Jab | J | Numpad 1 | A, bottom |
| Cross | K | Numpad 2 | B, right |
| Body | I | Numpad 5 | X, left |
| Hook | L | Numpad 3 | Y, top |
| Guard | Hold Space | Hold Numpad 0 | Tap Guard to toggle |
| Slip | Left Shift | Numpad decimal | Tap Slip |
| Get up | Hold Enter or Space | Hold Numpad Enter or 0 | Hold the recovery button |
| Pause | Escape | Pause key | Pause in toolbar |

Every keyboard action can be rebound. Reassigning an occupied key swaps it within that player's controls. Cross-player collisions show a warning; use different keys for local versus. In solo modes, inactive player-two bindings cannot intercept player-one controls.

Touch Guard lowers when a touch punch or Slip is pressed. A keyboard punch temporarily lowers a held guard; the guard resumes after recovery while the key remains held. Pause, dialogs, focus loss, hidden pages, resize/orientation changes, round transitions, and settings changes clear held input and touch toggles.

Touch settings include whole-control opacity (45% default), separate movement/action sizes, screen inset, vertical lift, movement dead zone, handedness, and automatic/always/hidden visibility. Active controls brighten to full opacity. Separate effects and crowd volumes, mute, camera shake, extra effects, and corner tips are available. Reduced-motion preference disables shake and extra effects initially.

## Source

`public/` is the complete deployment root, with no runtime package dependencies or external assets.

- `engine.mjs`: DOM-free fixed-step simulation (120 Hz), seeded AI, judging and bout states.
- `renderer.mjs`: Canvas 2D arena, articulated fighters, ropes, referee and impact feedback.
- `input.mjs`: DFE shared pointer primitives plus boxing and keyboard adapters.
- `audio.mjs`: original synthesized punch/guard/body/miss/bell/crowd sounds; unlocked by user interaction.
- `settings.mjs`: validated persistent preferences and local record, with safe storage failure behavior.
- `app.mjs`, `index.html`, `style.css`: menus, HUD, settings, ladder and match flow.
- `dfe-controls/`: packaged copies of `shared/mobile-controls/`, adopted from source branch `feat/pocket-hockey-soccer` at `8817d7dca9b92ff5dc8ca15b720c717b9a0478bd`.

Local preferences use `dfe-pocket-boxing-settings-v1`; records and ladder checkpoints use `dfe-pocket-boxing-record-v1`. No sign-in, analytics, remote saving, external requests, or server gameplay is required. Settings and record writes fail gracefully if browser storage is blocked or full.

## Verification

From the repository root:

```sh
node --test games/pocket-boxing/tests/*.test.mjs
node scripts/sync-mobile-controls.mjs --check games/pocket-boxing
npm --prefix games/pocket-boxing run check
```

The tests exercise combat collision/range, stamina, guard/body/slip/counters, knockdown recovery, scoring, full seeded bouts, 30/60/144 Hz simulation equivalence, independent pointer ownership/cancellation, both players' keys, preference validation, and storage failures. See `QA.md` for release evidence and limits.

## Hosting

Deploy `games/pocket-boxing/public` as a Render static site from `feat/pocket-boxing`. Use the root-level verification commands above as the build gate. No database, paid server, secrets, or environment variables are needed. Preview-only `.openai/` and `public/__qa.html` are excluded from Git and deployment.
