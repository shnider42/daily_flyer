# Tight Lines 0.1 verification

Verified for the first playable build on December 2, 2026. Source is isolated on `feat/tight-lines`; this release does not alter master or the DFE directory.

## Source baseline

- Live master: `df215bcf003a8a5cf53fd16b56bd0c44bc5e3673`.
- Shared controls: `2a1eba314ef06e3aaaa63c11d708ab4dcbb0ad33`.
- The published directory includes verified generated copies of the shared control files.
- Temporary browser QA pages and Site-specific metadata are excluded from the DFE game source.

## Automated checks

**83 passing checks:** 46 game checks and 37 shared-control checks.

Game checks cover compatible equipment and methods, casting and canceled casts, bite and hook handling, fight outcomes, progress normalization, distinct method behavior, competition scoring and restrictions, payout behavior, and input ownership. The input suite drives the actual fishing adapter with independently owned pointers and includes two integration tests against the real simulation. Normal release, cancellation, lost capture, reset, disabled input, utility actions, and synthetic clicks are distinguished.

The layout suite checks default and extreme settings at 320×568, 390×844, 428×746, 844×390, and 1440×900 CSS pixels, including safe areas and both handedness layouts. All tested targets stay at least 44×44 pixels, on screen, and separated. Opacity and dead zone changes do not alter target geometry. These checks are mathematical layout checks, not rendered browser checks.

Node syntax checks passed for the application, simulation, renderer, touch adapter, audio, terrain, and data modules. The shared-copy consistency check passed.

## Observed browser checks

- Desktop: loaded the game, charged and released a cast, reached a bite, hooked a fish, and entered the fight state.
- Completed a native-input jigging catch: cast, bite, hook, alternating run/reel management, then a 3.44 kg / 64 cm pollock awarding 44 credits. The catch panel opened; opening the journal released the fish and showed 1 of 24 species and the correct best weight.
- Rendered touch layouts inspected at 320, 390, and 844 CSS-pixel viewport widths, including portrait and short landscape.
- Maximum touch-control settings inspected; rendered target centers received the intended control rather than an overlapping surface.
- Changed settings, reloaded, and confirmed saved values were restored.
- Jigging depth control was reachable and could be adjusted using the native slider and keyboard.
- Reviewed pointer caching, focused-control keyboard behavior, and ownership between keyboard and pointer primary actions; those application issues were corrected before integration.

## Evidence limits

Browser emulation and the layout harness do not establish physical iPhone Safari multitouch comfort, mobile browser chrome behavior, or GPU performance. Competition opponents and standings are local simulations. Saves are browser-local; active lines and event sessions do not synchronize between devices.
