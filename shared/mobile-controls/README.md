# DFE mobile controls

Shared pointer ownership, touch geometry, saved-preference normalization, and visual primitives. The design contract and adoption record are in [DFE mobile game controls](../../docs/mobile-game-controls.md).

## Source and packaging

Edit the files in this directory. Static game services publish their own `public/` directory, so package the shared source into each adopting game's served directory:

```sh
node scripts/sync-mobile-controls.mjs games/downsight
node scripts/sync-mobile-controls.mjs --check games/downsight
node --test shared/mobile-controls/*.test.mjs
```

The sync command copies `input.mjs`, `layout.mjs`, and `controls.css` into `games/downsight/public/dfe-controls/`. The check command fails if a served copy differs. Do not edit the copied files directly. Each separately deployed game branch needs an explicit adoption; synchronizing one checkout does not update another branch or deployment.

## Input adapter

`input.mjs` has no browser-global dependency at import time. It accepts DOM-like event targets and callbacks supplied by the game.

```js
import { TouchController } from './dfe-controls/input.mjs';

const input = new TouchController({
  enabled: () => playing && touchMode && !menuOpen && !document.hidden,
  onMove: (x, y) => { movement.x = x; movement.y = y; },
  onLook: (dx, dy) => rotateCameraByDrag(dx, dy),
  onAction: action => performAction(action),
  onHold: (action, held) => setHeldAction(action, held),
  onUnlock: () => unlockAudio(),
  getDeadZone: kind => kind === 'aim' ? settings.lookDeadZone : settings.moveDeadZone,
  getLookThreshold: () => 2,
});

input.bindMove(moveElement, { onPosition: positionMoveKnob });
input.bindAim(lookElement, {
  onVector: (x, y) => { lookVector.x = x; lookVector.y = y; },
  onPosition: positionLookKnob,
});
input.bindLook(fireElement, { fire: true });
input.bindAction(aimElement, 'aim');
input.bindAction(cycleElement, 'cycle');
```

`bindMove` emits normalized movement with a radial dead zone. It uses the visible control's center as its origin. `bindAim` uses the contact position as a floating origin and emits a normalized aim vector; the game retains that vector and applies its camera rate each frame. Aim-stick movement never fires. Both `onPosition` callbacks receive normalized coordinates and reset to zero on release.

`bindLook` emits incremental drag displacement in CSS pixels after the initial jitter threshold. Its optional `onPosition` callback receives displacement from the initial contact position. The host applies camera sensitivity and its aimed multiplier. With `{fire:true}`, the initiating press invokes `onHold('fire', true)` and `onAction('fire')`; release or cancellation invokes `onHold('fire', false)`. A normal look drag never fires.

Move has one pointer owner. Aim-stick, look-drag, and fire-drag share a separate single owner. A second contact cannot steal either owner, and an unrelated release cannot stop them. Action buttons invoke once per pointer press, without a second synthetic-click invocation. Transient pressed visuals use `.pressed`; persistent toggle state uses the game's own state and classes.

Every bind method returns an unbind function. `reset()` releases captures and neutralizes owned movement, aim, fire, and visual state. `destroy()` also removes listeners. The read-only `snapshot` reports pointer ownership, current held fire, and pressed action identities for diagnostics.

The host must call `reset()` on pause, menus, lost focus, hidden pages, viewport/orientation changes, and settings changes. Reset desktop held inputs separately. Keep deliberately selected utility toggles separate from pointer-held state: clearing a gesture should not erase a mode just selected in the Actions sheet. Pause or loss of focus can clear transient modes according to the game's documented rule.

## Geometry and preferences

`normalizeTouchSettings(stored)` returns validated touch keys. Merge those keys into the existing game settings; do not replace unrelated preferences or progress. Missing/invalid keys get defaults and finite out-of-range values are bounded.

`fitShooterLayout({width,height,safe,settings})` accepts CSS viewport dimensions and numeric safe-area insets. It returns rectangles for `move`, `look`, `fire`, `tools`, `cycle`, and `aim`. Apply the rectangles directly as CSS pixel geometry. It fits the displayed controls without modifying saved preferred sizes, so rotation can restore a larger layout. Opacity and sensitivity never alter the rectangles.

The result includes `fitted`, `leftTop`, and `rightTop` for settings feedback and adjoining HUD placement. Layout tests check viewports and combinations of size/position extrema, but rendered bounds and browser hit testing remain necessary to catch CSS and stacking-layer mistakes. Neither automated test suite establishes physical phone comfort or GPU performance.

## Sports profile

`fitSportsLayout({width, height, safe, settings})` supplies measured rectangles for
movement, the fixed A/B/X/Y diamond, and two held utilities. It fits whole groups
and preserves a 44px minimum target. `normalizeSportsSettings` validates a separate
sports preference record; migrate older game sizes and handedness before calling it.

`TouchController.bindGesture(element, {getContext, onStart, onMove, onRelease, onCancel, assistiveClick})`
keeps game-specific charge/release rules while sharing pointer ownership. Only the
owning pointer's normal release calls `onRelease`; cancellation, reset and lost
capture call `onCancel`. Bindings return an unbind function with `.cancel()` for
lifecycle cleanup. The host still owns possession/player context checks.

Flask-served assets can use the same packaging helper with an explicit assets root:

```sh
node scripts/sync-mobile-controls.mjs --assets-root daily_flyer/themes/pocket_sports_assets
node scripts/sync-mobile-controls.mjs --check --assets-root daily_flyer/themes/pocket_sports_assets
```
