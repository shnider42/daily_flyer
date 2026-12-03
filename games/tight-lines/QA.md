# Tight Lines 0.2 multiplayer verification

Verified on December 2, 2026. Source remains isolated on `feat/tight-lines`.

## Automated release checks

**139 tests pass:** the original 83 checks, 28 server checks, 20 network checks, 7 multiplayer-renderer checks, and a persistence regression for fifth/sixth-place results. Application and server syntax checks, generated shared-control consistency, and whitespace checks also pass.

Server tests run actual HTTP and WebSocket clients and verify shared movement, room isolation, private resume credentials, host migration, restored seats, replacement of superseded sockets, public assets, health endpoints, origin restrictions, malformed/oversized/rate-limited messages, command-line binding, and graceful shutdown. Deterministic simulations land fish through normal actions in all six waters and complete all six online competitions with actual-catch scoring, eligibility rules, ties, and exactly-once prizes.

Client tests cover input throttling and ordering, slider coalescing, menu neutralization, stable catch identity, interpolation, reconnect/backoff/expiry, background suspension, solo restoration, and receipt deduplication across reload. A two-client facade integration uses the real server to verify movement, tackle acknowledgement, cast/retrieve, shared countdown, live standings, host transfer, and the same authenticated seat after reconnect.

## Observed browser checks

- Created a named room, joined through its invitation in a second tab, and saw both colored boats and angler labels in the same water.
- Opened Events with one player, then joined the second player; disabled competition buttons became enabled without closing the menu.
- Started the Northstar Boat Cup. Both clients displayed the shared five-second countdown and the same running timer; the guest's host-only event controls remained disabled.
- Used native keyboard movement and held/released Space to cast online; the authoritative state reached line-out with the jig-depth slider available.
- Joined the same room from the actual game in a 320×568 iframe, bringing it to three connected anglers. The room code, crew, host identity, and late-entrant status were readable; leaving restored solo mode.
- Inspected actual rendered layouts at 320×568, 390×844, and 844×390. The online button and room forms fit alongside the DFE touch controls. Temporary QA harnesses are excluded from release source.

The mobile checks use browser viewports, not physical iPhone Safari hardware. Online rooms are process-local and intentionally end after a server restart; persisted catches and rewards remain in each browser. There is no account synchronization between devices and no cross-instance room coordination.

## Earlier 0.1 verification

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
