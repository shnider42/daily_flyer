# Random Operations tactical awareness — 1.28.0

The measurements below describe the 1.28.0 release. Version 1.29.0 changes route retention, search scheduling and squad approach preferences; see [Squad navigation](squad-navigation.md) for the current navigation rules and comparison.

## Problem and scope

The initial Random Operations controller moved toward a visible opponent and fired continuously. Suppression mostly increased spread. Individual sector choices split squads, and wounded soldiers could attract several helpers into the same exposed location. This produced crowded, very short battles despite the existing physical cover and visibility systems.

This release changes the decision layer used by computer infantry in Random Operations. Solo allies, opposing computers, independent fireteams, reserves and AI-filled multiplayer slots use the same authoritative behavior. Autonomous armor and computer support calls also consume real observed contacts. The authored campaign keeps its existing AI. Soldier health, projectile damage and player controls are unchanged.

## Decisions during combat

| Situation | Response |
| --- | --- |
| Newly observed contact | Allow a reaction interval, select cover and settle before shooting. |
| Reachable protection | Check actual obstruction across the soldier's width; reserve a separate position behind a wall or friendly vehicle hull. |
| Soldier under heavy suppression | Interrupt the advance, move into available cover and use finite smoke when exposed. |
| Reload or serious injury | Prefer shelter before continuing the fight. |
| Teammate covering | Allow a short advance by another element, using cover and recently observed danger to score local choices. |
| Friendly in the firing lane | Withhold fire and consider a lateral move; this rule also applies when friendly damage is off. |
| Wounded teammate | Assign one available helper, retaining other soldiers on their own tasks. Exposure affects the rescue decision. |
| Lost contact | Use the copied observation rather than the opponent's live position; confidence and certainty decline. |
| Sector ownership changes | Keep a fireteam on one sector assignment before choosing a new objective. |
| Armed demolition charge | Clear the danger area before ordinary cover or rescue tasks. |

Cover must be reachable. A decorative object or a nearby wall on the wrong side is not sufficient. Selection examines local wall-edge samples and friendly hulls, and the geometry cache changes when destruction changes the world. Soldiers use the existing physical navigation and collision systems; they are not teleported into shelter or through teammates. Insertion clearance is checked after vehicles are created, so an overlapping foot soldier starts at a nearby clear position with space for an initial step instead of being trapped inside a friendly hull.

Fire discipline uses the existing role profiles with bounded bursts and pauses. Each shot still consumes ammunition and creates an ordinary physical projectile. A current visibility and friendly-lane check runs before an AI shot. Support weapons remain dangerous; the controller stops treating sustained exposure as an acceptable default route.

## What an AI soldier knows

Enemy contact knowledge belongs to an individual soldier or vehicle observer. Sight and delayed reports produce copied records, never live references to an opposing actor. The Long Reckoning's confirmed-last-seen-point pattern is the starting point; the bounded report and danger systems are new to Chalk.

| Information | Rule |
| --- | --- |
| Direct sight | Uses actual range, walls, vehicle obstruction, smoke, flash effects and applicable optics. Disabling the display fog does not grant AI omniscience. |
| Last-known contact | Coordinates stay fixed after sight is lost. Uncertainty grows by 26 world units per second and the record expires after 14 seconds. |
| Same-squad report | At least 0.65 seconds of delay, within 680 world units. |
| Nearby friendly squad report | At least 1.2 seconds of delay, within 360 world units. Reports are not rebroadcast into a global enemy feed. |
| Hidden gunfire | An anonymous 192-unit-cell sound cue, without identity, faction, weapon or an exact firing position. Cues expire after five seconds. |
| New obstruction or smoke | Immediately invalidates an exact firing solution even before the next scheduled perception scan. |
| Unseen death or movement | Cannot update or clear the retained contact. A later observation or normal expiry is required. |
| Unseen recovery-case drop | Preserves the confirmed position and possession information. Public markers explicitly say **Last known case** rather than exposing the hidden drop. |
| Human squadmate sighting | May be shared through the same actual personal visibility and delayed-report rules. Human cursor positions are not enemy intelligence. |
| Control handoff | Knowledge can remain with the same living soldier; a new life resets it. |

The system does not identify a player's habits from hidden actions. Hearing can make a soldier cautious about an area; it cannot provide a precise target for a shot through smoke or a wall. Suppression without a known source makes a soldier hold and potentially use smoke at their own position; it does not invent an attacker direction. Existing automatic-strike safeguards still consult all friendly and civilian positions to avoid collateral damage, even if a civilian is unseen; those checks do not provide enemy targeting information.

## Adaptation within the battle

Witnessed shots, impacts, casualty transitions and the observer's own injuries can mark an area as recently dangerous. These cells add a limited cost when choosing nearby shelter or a short movement. A squad can therefore become less willing to reuse an approach where it has encountered fire, without knowing every enemy position.

The danger weight halves every 14 seconds and expires after 45 seconds. Each observer retains at most 20 cells and the combined route penalty is capped. Danger is temporary evidence, not an impassable exclusion zone. It does not persist between matches or become a personal profile. There is no neural training, persistent skill growth or general prediction of an opposing squad's strategy in this release.

## Readability and multiplayer

Own-side roster labels describe the immediate decision: **Advancing**, **Taking cover**, **Pinned down**, **Covering**, **Flanking**, **Checking contact**, **Reloading in cover**, **Helping wounded**, **Falling back** or **Holding position**. Enemy snapshots do not include their tactic label, paths, intended targets, private contacts or danger cells.

The desktop roster remains available. In a phone computer battle, **Follow squad** opens a read-only roster; selecting a soldier changes the camera target while AI keeps control. Portrait and landscape use the existing touch layout. Ordinary solo and online soldier selection still takes control according to the existing ownership rules.

The server runs the decisions for online rooms. Protocol remains 17 because the own-side behavior label is an optional public field; the existing snapshot, soldier ownership and reconnect contracts are retained.

## Cost and verification

Perception scans are staggered, with at most six full observer scans in one step. Each observer retains at most 16 contacts, 12 currently visible contacts, five sound cues and 20 danger cells. The report queue is capped at 192. Local cover selection considers up to 64 nearby candidates, and tactical planning runs at roughly three decisions per second per actor; immediate fire safety runs each step. Initial movement is staggered to avoid starting all infantry path searches together.

Focused tests exercise actual shelter from an MG lane, separate cover positions, movement through a narrow passage without body overlap, hidden enemy and case-carrier movement, sector capture, recovery pickup and extraction, and infantry movement away from maximum-force armor insertions. Perception tests cover smoke, newly destroyed geometry, optics, local report timing, frozen hidden contacts, anonymous hearing, decay, private data and bounded work. Full campaign, controls, network and destruction regression gates remain required for release.

Fixed-seed comparisons measure cover, spacing, objective progress and completion as well as survival time. Longer survival alone is insufficient: an AI that never leaves shelter would also lengthen a battle. Release validation records the final measured results and counts in `public/release.json`.

For seeds **20261212, 6721 and 17**, the final default computer battles produced these measurements against 1.27.0 commit `73e3701`:

| Measure | Before | 1.28.0 |
| --- | --- | --- |
| Battle end time | 34.8 / 26.1 / 18.0 seconds | 62.3 / 85.8 seconds; third still active at 120 seconds |
| Runs with a captured sector | 0 of 3 | 3 of 3 |
| Nearby protective shelter, weighted actor samples | 5.0% | 29.1% |
| Sampled seconds with friendly body overlap | 67.7% | 0.4% |

The three combined-arms runs also captured sectors. Two reached 100 points at 117.0 and 119.1 seconds; the third remained active at 120 seconds with 64.9 points for Blue and 7.3 for Red. Nearby protective shelter increased from 4.0% to 39.3%. These are small fixed-seed regression samples with identical inputs, not an exhaustive balance study.

Default spectator simulation steps measured 0.35–0.42 ms on average and 0.84–1.08 ms at the 95th percentile. The maximum industrial setup measured 3.19–3.69 ms on average, with occasional 102–209 ms long-route steps. The insertion correction removes the trapped-soldier bug; further navigation budgeting is still needed for consistently smooth maximum-size battles.

The reproducible runner records runtime file hashes and geometry-based measurements. From `games/chalk`, these commands run the standard comparison and the separate maximum-population profile:

```sh
node scripts/scenario-ai-probe.mjs - ai-comparison.json default-solo,default-spectate,combined-spectate 20261212,6721,17 120
node scripts/scenario-ai-probe.mjs - ai-maximum.json maximum-spectate 20261212,6721,17 120
```

Replace the first `-` with an archived `public` directory to run the same measurement against an older release. Cover uses a ground-truth geometry check for evaluation only: a nearby wall must block the nearest enemy's ray. These evaluation positions are never passed into the AI's private knowledge. Overlap counts standing, unmounted friendly bodies. CPU values measure simulation steps in Node, excluding browser drawing and device input; avoid other heavy work during timing runs.

Native Chromium checks cover desktop and emulated phone portrait/landscape, spectator following, behavior labels, campaign return and online state. These are not physical iPhone Safari or mobile FPS measurements. This is a practical local tactics layer, not full military reasoning; large formations, complex flanking plans, cross-match learning and a rewrite of campaign AI remain outside its scope.
