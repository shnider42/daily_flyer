# Riftline 0.1.0 verification

## Automated

`npm test --prefix games/riftline` runs the production simulation, input adapter, and real WebSocket server. Tests cover:

- Six hero slots, six towers, protected cores, serializable state, finite bounded client inputs.
- All 24 abilities, mana/cooldowns, level-four ultimate gate, shielding, telegraphed damage, piercing and chained hits, healing, stealth, attackable sentries, and sentry replacement/overclocking.
- Gear eligibility/cost/rank caps, kills/rewards/respawns, recall and cancellation, neutral respawns and Warden timing.
- A complete six-bot match ending through core destruction, with bounded entity counts.
- Six real WebSocket clients receiving one shared authority; room isolation; full-room rejection; host-only starts; ownership; stale input expiry; disconnect takeover/reconnect; token expiry; team/hero changes; host migration; rematch; request ordering.
- Real production pointer handlers through an element harness: independent movement/aiming, deliberate firing threshold, third-pointer rejection, cancellation/lost capture, independent ability presses, input reset, one-shot consumption, and movement normalization.
- Saved settings recovery and binding swaps; 20 layout cases across 320×568, 390×844, 428×746, and 844×390 with safe areas and minimum/maximum/mixed geometry. Every control remains separated and at least 44px.

`npm run check --prefix games/riftline` checks JavaScript syntax and exact packaged/shared mobile-control equality.

## Browser inspection

The integrated game was inspected in the cloud browser at a desktop viewport and in same-origin test frames at 390×844 and 844×390.

- Home screen, portraits, six hero choices, bot match entry, HUD, skill activation and cooldown display.
- Settings opening/pause behavior, opacity slider, forced touch controls, keyboard rebinding.
- Two separate browser tabs created/joined one room, changed hero, and entered the same match with the correct local hero and room code.
- Fountain shop eligibility and pricing rendered correctly.
- Portrait and landscape twin-stick/skill placement inspected; a landscape minimap/dash overlap was found and corrected.
- Edge camera framing was corrected to limit blank outside-map area. Render transforms were checked across desktop, portrait, and zoomed-out sizes.

No game-source JavaScript errors appeared during the inspected flows; unrelated browser extension logging was excluded. Input harness tests establish pointer semantics but do not establish physical-phone comfort. The browser checks are not a six-person internet latency test. No performance/FPS claim is made.

## Persistence and hosting

Settings and selected hero/name are local browser preferences. Online session credentials are scoped to sessionStorage. Online match state is in memory and is lost when the server restarts; this is disclosed in the transport message and README. The server has no background keep-alive client.
