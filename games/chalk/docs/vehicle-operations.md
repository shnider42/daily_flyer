# Random Operations vehicle testbed

Random Operations is the first consumer of the shared vehicle profiles and operation state. The existing Chalk campaign keeps its current vehicles until it is explicitly migrated. Numbers are fictional game balance values, not historical vehicle specifications.

## Fleet and complexity

Each team has recon, light, medium and heavy tanks plus an APC. Blue fields Kestrel, Jackal, Warden, Bulwark and Wayfarer; Red fields Viper, Marten, Bastion, Hammer and Bison. The profile table in `public/vehicle-profiles.mjs` owns armor, mass, speeds, acceleration, gearbox, weapons, reserves and passenger capacity. Profiles have a specific advantage and weakness rather than a faction skin on identical numbers.

| Class | Blue chassis | Red chassis | Gameplay tradeoff |
| --- | --- | --- | --- |
| Recon | Kestrel: 40 mm, 12 t, five gears | Viper: 37 mm, 10 t, six gears | Kestrel has a wider, longer flare and stronger reverse; Viper accelerates faster, reloads quicker and carries an extra flare. Both have thin armor. |
| Light | Jackal: 57 mm, 21 t, five gears | Marten: 65 mm, 25 t, four gears | Jackal has speed and traverse; Marten trades mobility for a harder hit and more frontal protection. Neither should duel a heavy head-on. |
| Medium | Warden: 90 mm, 39 t, five gears | Bastion: 100 mm, 44 t, four gears | Warden reverses and traverses faster; Bastion has stronger frontal armor and AP power, with slower reloads and a weaker rear. |
| Heavy | Bulwark: 120 mm, 65 t, six gears | Hammer: 130 mm, 73 t, three gears | Bulwark has better side protection and handling; Hammer has the thickest front and strongest shell, but a slower turret and weaker flanks. |
| APC | Wayfarer: 30 mm, 23 t, six passenger seats | Bison: 35 mm, 29 t, eight passenger seats | The wheeled Wayfarer is quicker. The tracked Bison carries more people and has a tougher hull, at a mobility cost. |

The calibers, masses and armor values are fictional design parameters. Maximum active vehicle count remains two per team; the ten profiles are the available roster, not ten simultaneous vehicles. Both factions receive the same selected class in a generated matchup, with different chassis characteristics. The first vehicle starts beside the main squad; additional armor starts on a separate connected road.

Vehicle complexity is independent of opponent difficulty:

| Setting | Crew responsibilities | Visibility and assistance |
| --- | --- | --- |
| Basic | A player can combine driving and gunnery when the other station is not owned by another human. | Broad sight, assisted engine, automatic gearbox and loading. |
| Medium | Driver, gunner and spotter use separate stations. | More generous directional vision; engine, gearbox and loading assistance. |
| Hardcore | Driver starts/stops the engine and shifts sequentially; gunner selects, loads and unloads shells; spotter observes and pings. | Hull-relative driver cone, turret-relative gunner cone, all-around nearby spotter vision with longer directional sight, blind enclosed passenger seats. |

One vehicle carries one authoritative complexity setting. Assistance does not change armor or weapon damage. Another human's seat, including a disconnect-reserved seat, cannot be commandeered by Basic assistance.

The operation state distinguishes ammunition in reserve, a shell being loaded and the chambered shell. Selecting HE while AP is loaded does not turn the AP shell into HE. Timed unloading returns exactly one round to reserve. Gear transitions are sequential and take time; neutral and an engine shutdown allow momentum to decay rather than teleporting velocity to zero.

## Player entry and controls

Use **Random Operations → Armor field trial**, then change **Vehicle controls** or **Armor class** before deploying. The first tank is next to the main assembly. Open **Crew** (default U), choose a station, and optionally bring an available friendly squadmate. Crew stations use the actual soldiers, their existing health and equipment. A stopped AI station can be relieved only when that person has a physical exit; human and reconnect-reserved stations remain protected.

| Default desktop action | Control |
| --- | --- |
| Forward / left turn / reverse or brake / right turn | W / A / S / D, always relative to the hull |
| Crew panel / board or dismount | U / J |
| Driver / gunner / spotter | K / L / 5 |
| Engine start or stop | I |
| Gear down / gear up | [ / ] |
| Cycle next shell / load / unload | ; / R / \ |
| Request depot service / use extinguisher | . / , |
| Ping | Existing ping binding; spotter touch button |

These bindings remain customizable. In Hardcore, W applies throttle in the selected forward or reverse gear; S brakes. Stations take a short time to settle after a change. Phone controls present the relevant engine/gear or shell/load actions next to the bearing tape; the full Crew panel retains the other actions. The current shell and next selection are displayed separately.

## Service and field repair

`vehicle-logistics.mjs` creates a finite service depot for each team near a clear deployment lane. Its ammo, parts and fuel pools never regenerate implicitly. Public snapshots expose only the requesting team's depots and copy the stock values.

Requesting service requires a living friendly crew member aboard or beside the vehicle. The vehicle must be inside its own service bay, stopped, engine off, intact and free of active fire. Six seconds of service are interrupted by movement, engine restart, firing, new damage or loss of the requester. Interrupted work spends no resources.

A completed service can replenish reserve ammunition up to the profile's capacity, accounting for chambered and in-progress rounds; replenish machine-gun ammunition; add up to 60 fuel; repair one priority component through the normal damage system; restore up to 20% of hull health; refill an empty onboard extinguisher for one part; and replenish up to three carried repair parts. Every actual addition spends the matching finite depot resource. Another service may be necessary for multiple damaged components. Wrecks cannot be restored, and an active fire-suppression cycle blocks service.

Field repairs use the existing timed, close-range repair interaction and spend one carried part on a successful component repair. Extinguishing a fire does not consume a spare part and does not repair the engine or hull. A vehicle starts with three repair parts. The helper does not replace the caller's movement, distance or interaction-duration checks.

## Reconnaissance and information boundaries

`vehicle-recon.mjs` creates a timed flare footprint after the authoritative gun operation has spent a flare round. Recon vehicle profiles control both radius and duration: Kestrel currently lasts 18 seconds and Viper 15 seconds. An unprofiled fallback lasts 15 seconds, with a hard duration cap of 30 seconds. Each team is limited to four active flares; older flares and all their contacts expire together.

Exposed outdoor targets within a friendly flare footprint can become visible beyond ordinary fog range. This is still a team-specific observation, not global spectator visibility. Personal projection must enforce the current crew seat; an enclosed Hardcore passenger receives neither flare vision nor contact dots. The helper accepts an optional viewer for this guard, and can use either host state or the sanitized client scenario view.

Indoor people are sampled once when the flare deploys. Each occupied coarse grid cell produces an anonymous soft contact with position, uncertainty radius, observation time and expiry. The contact does not include identity, health, role, team or a source actor ID. Friendlies and civilians can produce these unconfirmed dots too; red is a contact style, not proof of hostility. Movement, death, or a later arrival cannot update the snapshot. Actors inside vehicles are excluded, avoiding a passenger-count leak. A flare holds at most 24 indoor contacts.

Direct crew vision and flare rendering must use the same rules as network projection. Do not union the spotter's precise view into the driver or gunner's personal view. Crew pings carry the intended information sharing.

AI vehicle perception requires real living crew. An empty profiled hull can still be observed as an enemy vehicle, but it cannot observe or radio contacts itself. Driver, gunner and spotter eyes preserve their seat's cone, range, faction and flash impairment; a closed passenger contributes no sight. The shared visibility gate applies flare range exceptions before normal range rejection, so reconnaissance benefits actual crew without converting indoor dots into exact targets.

## Validation priorities

The focused logistics tests exercise finite stock, hostility and requester validation, repair from zero engine health, wreck rejection, interruption, and ammunition conservation across loading and unloading. Recon tests exercise expiry, frozen anonymous contacts, late-arrival privacy, per-team caps and closed-passenger isolation. Crew/network tests additionally cover input allowlists, authority, reserved seats, timing and per-seat visibility.

## Design sources

The user requested Hell Let Loose as a template. The following are primary developer sources, used for mechanics rather than copied numerical balance:

- [Official crew guide, April 2019](https://store.steampowered.com/news/posts/?appgroupname=Hell+Let+Loose&appids=686810&enddate=1556117761): distinct crew tasks, engine/gear operation, engine sound tradeoff, ammunition choice and component damage.
- [Official Update 18 announcement, October 2025](https://store.steampowered.com/news/posts/?appids=686810&enddate=1761043846&feed=steam_community_announcements): targeted component repair, limited forward ammunition depots, terrain variation and heavy-tank restrictions.
- [Official U21 community feedback, October 2026](https://www.hellletloose.com/de/blog/dev-brief-221-u21-community-update): a reported HE radius/falloff interaction underlines why blast visuals, damage and suppression require separate validation.

These notes define the current testbed and integration contracts. Trucks, jeeps, pickups, towing, player-built forward depots and campaign migration remain subsequent extensions unless separately implemented.
