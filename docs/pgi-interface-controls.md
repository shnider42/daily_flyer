# Pocket Gridiron: controls and display

Open **Controls & display** from the lobby or Pause. Settings apply immediately,
are saved in the browser under `pg-interface`, and stay separate from camera,
audio, roster, campaign and gameplay settings. Reset defaults affects only this
panel. If the browser cannot save, the panel says the changes apply for this visit.

The mobile field continues underneath the controls in portrait and landscape.
Only backgrounds become transparent: labels, button outlines, focus indicators,
selected-action feedback and touch targets retain their visibility. Score, clock
and down-and-distance stay in the top strip.

| Setting | Default | Range |
| --- | --- | --- |
| Control background opacity | 28% | 0–100% |
| Information panel opacity | 82% | 0–100% |
| Joystick size | 100% | 75–135% |
| Button size | 100% | 85–130% |
| Distance from screen edges | 12px | 0–36px |
| Raise controls | 8px | 0–64px |
| Joystick dead zone | 12% | 0–30% |
| Less detail during plays | On | On / off |

Clear field, Balanced and Solid presets change only the two opacity values, so
they preserve a player's thumb geometry and dead zone. The preview updates while
dragging a slider. Size and position settings are fitted to the available screen;
touch targets retain a 44px minimum, left and right controls stay separated, and
the landscape lift is capped at 28px. The playbook remains scrollable on short
screens, and its paging buttons stay reachable. The minimap and selected-player
label are positioned outside the thumb controls.

The reduced-detail option hides extra live-play control hints and dims the
desktop playbook while play is active. Hover or keyboard focus restores the
playbook. It does not hide the score, down, clock, selected player, action buttons,
penalties or kicking decisions. Replays and pauses clear the live-play state.

## Input behavior

Range inputs are native controls in a separate dialog. They are outside the
gameplay surfaces that cancel touch gestures, and are not rebuilt during a drag.
The joystick uses its displayed bounds for travel and a Gridiron-only dead-zone
helper, leaving shared Soccer and Hockey input unchanged. Pointer ownership
prevents another thumb's cancellation from releasing movement. Pause, settings
changes, field resizing, pointer release/cancellation and orientation changes
clear movement and release capture.

## Verification

- Node regression suite covers existing game behavior, controls, passing,
  camera and huddle paging; new cases cover malformed preferences, zero opacity,
  bounded geometry and adjustable dead-zone movement.
- Flask asset tests check that all three new interface files are served.
- Browser layout checks include 428×746, 375×580 and 320×568 portrait, 844×390
  landscape and desktop. Checked default and maximum thumb settings, minimum
  opacity, persistence, reset, playbook paging and the live passing cue.
- These browser checks do not replace hands-on testing in physical iPhone Safari.
