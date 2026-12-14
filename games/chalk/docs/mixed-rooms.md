# Mixed civilian rooms

Version 1.34.0 separates a participant's chosen role from the battle's teams and settings. **Random Operations** supports up to eight people sharing one simulation as Blue soldiers, Red soldiers, civilians, or spectators. Every civilian has a separate character. The room host can use any of these roles.

This document describes the implementation and its limits. It does not indicate that the version has been published.

## Create or join a room

For the four-civilian/two-per-side example:

1. Open **Random Operations** and select **Shared crossfire**. This preset permits two human soldiers on Blue and two on Red, with computer soldiers filling open positions.
2. Create the room. Choose your own role in the connection form, then share its room code or invitation link.
3. Have four people choose **Civilian**, two choose **Blue team · soldier**, and two choose **Red team · soldier**. The host is included in that count.
4. Review **People in this room** and the total, team, civilian, and spectator counts. Each person can change their choice in **Your place in this room** before deployment.
5. The host selects **Deploy operation** when the group is ready.

To start from the existing civilian experience, select **Civilian observer**, then **Play with friends**. This creates a shared room with the host entering as a civilian and computer soldiers enabled. Other participants choose their own roles. The solo civilian deployment remains available separately.

**Join room** and invitation links open a connection form with a **Join as** choice. A soldier can request an available team automatically or select Blue/Red explicitly. Civilian and spectator choices are available for Random Operations rooms. A co-op-against-computers room offers its configured human combat side; a two-team room offers both sides.

## Capacity and composition

| Rule | Behavior |
| --- | --- |
| Total room size | Eight people, counting soldiers, civilians, spectators, and temporarily reserved disconnected participants |
| Human soldiers per side | Configurable from one to four; each side has four playable soldier positions |
| Civilian places | Use the same eight-person total and do not consume a combat-side place |
| Spectator places | Use the same eight-person total and do not control a body |
| Team balance | Human teams may be asymmetric; the game does not force a matching number on each side |
| AI fill | Computer soldiers can fill unclaimed combat positions; supporting AI forces follow the scenario settings |
| Campaign co-op | Remains limited to two humans in the original four-person squad |

For example, a two-team room can hold four civilians plus two soldiers per side, six civilians plus one soldier per side, three Blue soldiers plus one Red soldier and four spectators, or eight civilians. Eight combatants use all eight places, so adding an observer requires a person to leave or change the composition.

The **Shared crossfire** preset is a starting setup, not a fixed allocation of roles. Its two-soldier limit per side can be changed in the operation settings. The usual four-versus-four setup remains available.

For a room with no human soldiers, leave computer soldiers enabled. With AI fill disabled, each playable combat side needs at least one human before deployment. The briefing explains this and gives the host an **Enable computer soldiers** action when needed. A scenario's objectives, time limit, and victory rules continue to determine when the match ends.

## Armor in civilian battles

From version **1.35.1**, the **Civilian observer** preset enables one armored vehicle per side and **Shared crossfire** enables two. A faction with human soldiers keeps its first hull available as a crew pickup; its additional hull has an AI crew. A faction with no human soldiers starts every enabled hull with a real AI driver and gunner. Civilian-only and spectator-only online rooms therefore have active armor on both sides. Crews use the existing movement, sight, ammunition, damage and service systems.

Crew allocation uses the participant roles present at deployment. Leaving, reconnecting, or killing a crew does not create new crew or commandeer a human station. A fresh deployment or restart uses the room's current roles. A late-arriving human soldier does not evict an existing AI crew.

Vehicle type, class and count remain available under **Armor & equipment**. Existing saved setups keep their settings, including an explicit Vehicles-off choice; select a preset again to use its new defaults. Civilian players still cannot board or command armor.

## Civilian controls and perception

Each participant controls one unique native civilian body. The game reuses an available living resident or creates a civilian at a valid position when necessary, including when the ambient civilian population is disabled. Civilians retain the existing wall, water, and vehicle collision rules.

Civilian input consists of **movement and Run**. Desktop uses the saved movement and sprint bindings; touch controls expose a movement stick and a hold-to-run button. Civilians cannot shoot, throw grenades, use a soldier's inventory, board or operate combat vehicles, issue squad orders, place tactical pings, or call support. These restrictions are enforced by the server as well as the interface.

Sight comes from that civilian's own body. Walls, smoke, darkness, and flash exposure apply independently. A civilian does not borrow military squad vision, reconnaissance flares, another civilian's sight, squad radio, objective markers, or team orders. Sound follows the civilian's position; distant audible reports do not disclose a hidden shooter's exact identity or location. The battlefield uses the clean civilian presentation, and **Hide UI / Show UI** retains a small restore control.

The terrain is reconstructed from shared map settings and a seed. Recipient filtering protects live actor and tactical information according to role; it does not make the seeded terrain itself secret. Participant names, selected roles, and connection state remain part of the room roster. A living participant is not told about another civilian's unseen death through that roster.

## Wounds, death, and spectators

A wounded civilian can be downed and treated through the existing casualty system. A downed or dragged civilian cannot move under their own input, but retains their personal perspective while alive.

When the assigned civilian actually dies or is removed, **only that participant** changes to the spectator view. Other civilians keep their own bodies and controls. The civilian's death does not itself end the battle, spend a team's replacement ticket, claim a soldier, or create a new civilian life. The player's selected role remains Civilian for the next fresh deployment.

Spectators can see both teams, pan the free camera, zoom, and follow soldiers, vehicles, or civilians through the unit list. They have no soldier or civilian control authority. Free-camera sound follows the rendered camera position. **Hide UI** removes tactical annotations, with **Show UI** available to restore the controls.

The online battle continues while any participant opens a menu. Online spectators have no shared pause or simulation-speed control. The separate local computer-battle viewer retains its local pause and playback options.

## Ownership, reconnects, and role changes

Each room participant has a stable session identity separate from their role, side, and character. Movement from one participant cannot select another person's civilian or soldier. Ownership changes clear previously queued input so an old weapon or movement action cannot carry into a new assignment.

A disconnected civilian's body stays reserved during the existing reconnect grace period, which defaults to 30 seconds. Its movement input becomes neutral and civilian AI does not take over during that reservation. Reconnecting with the same valid session restores the same living, downed, or dead/spectating state. A reconnect does not grant a second life. Combatant reservations and room-host promotion retain their existing behavior.

Explicitly leaving or exhausting reconnect grace releases the civilian assignment. A living released resident returns to civilian AI behavior. Joining a room during play is supported when a place and a valid role assignment are available; a new participant does not inherit another participant's reserved character.

Changing a role or combat side requires the **room briefing**. The host can return the room there, and participants then choose their own roles. Live role switching cannot be used to move from an omniscient camera back into combat. Starting or restarting an operation creates a fresh battle and restores civilian lives for participants who selected that role.

Rooms and reconnect reservations are held in the running service's memory. They are not match persistence across a service restart or deployment.

## Compatibility and implementation

The wire protocol is **20**. Refresh existing client tabs after updating so the client and server use the same role and snapshot contract. Older clients are rejected with a refresh message instead of being assigned an unintended soldier.

The server distinguishes `participantRole` (`combatant`, `civilian`, or `spectator`) from combat leadership and team membership. Civilian ownership lives in private authority records, not in the public actor data. The chosen civilian role survives death; the effective view becomes Spectator until a fresh deployment. Combatants continue to receive their team projection, civilians receive a personal projection, and authorized spectators receive the observer projection.

The existing local observer APIs retain their computer-only guard. A separate explicit network spectator projection serves authorized room spectators. Client camera, rendering, audio, and interpolation consume the received role and public view instead of creating ownership from a display setting.

## Verification scope

Automated coverage exercises the requested four-civilian/two-per-side composition, eight distinct civilians, asymmetric and observer rooms, independent movement, rejected combat commands, team capacity and total capacity, civilian death, reserved reconnects, host promotion, lobby changes, and fresh deployments. Projection checks inspect actor state and room metadata, including separate personal sight, hearing and flash exposure. Client checks cover hydration, movement prediction, spectator follow controls, personal audio, and the local-versus-online observer boundaries.

Real WebSocket tests and a connected browser session verified four civilians plus two soldiers per side in one eight-person room. The browser session exercised civilian hosting, briefing role changes, independent movement, mobile reconnection to the same body in a full room, one civilian's death-to-spectator transition, following another civilian, hiding and restoring the UI, and opening a menu while the shared battle continues. No client page errors or server errors were observed in that session.

Visual checks used Chromium with Canvas 2D at 1280 × 800, a 414 × 896 touch-emulated phone viewport, and 2560 × 1440. These were functional and layout checks, not an FPS benchmark. Automated tests and browser emulation do not establish physical-phone Safari performance, audio balance on a user's device, or smooth play for eight humans on separate internet connections. No frame-rate, latency, or hosting-capacity guarantee is made here. The completed test-gate totals are recorded in `public/release.json`.
