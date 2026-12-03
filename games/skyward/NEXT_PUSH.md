# Skyward · next push

The current v0.12.0 push implements the agreed sections **1–7**: the living battlefield, reactive missions, aircraft functionality, differentiated defenses, visual improvements, regional maps and airborne bosses.

The user explicitly deferred the final two sections below. These are the scope for the next push, not unfinished features silently added to this release.

## 8. Expand the flyable aircraft roster

Add aircraft that create a distinct flying or mission role, rather than variants whose only difference is a model or speed value. Candidate roles are a dedicated interceptor, a heavier naval multirole aircraft, an electronic-warfare aircraft, and a transport or support aircraft. Select the actual roster with the user before implementation.

Each addition needs its own silhouette and cockpit framing, handling and engine sound, supported loadouts and defenses, landing/carrier behavior, useful mission assignments and multiplayer equipment validation. Keep passenger and unarmed aircraft weaponless. The current 20-aircraft roster remains the base for comparison.

## 9. Connect sorties into a campaign and squadron experience

Build continuity across missions: wingman orders, recurring rival aces, squadron identity, persistent consequences for saved or lost objectives, and richer debriefs. Use the current theater outcomes and boss component records as inputs rather than replacing their simulation.

Define a small campaign loop first: briefing, loadout and wingman assignment, sortie, outcome-dependent debrief, then the changed next assignment. Decisions should preserve recovery or partial success routes. Discuss what should persist between browser sessions and shared rooms before committing to account or backend storage.

Potential follow-up features include squadron progression, mission scoring beyond elapsed time/health, and replay or sortie highlights. They should support the campaign loop rather than expanding the next release without a clear priority.

## Follow-up validation

Run a physical iPhone/Safari session, a sustained desktop WebGL session and multiplayer with pilots on independent internet connections. The v0.12.0 release checks cover the automated simulation, real local WebSocket clients, model/geometry contracts and the browser's Canvas fallback; they do not substitute for those device sessions.
