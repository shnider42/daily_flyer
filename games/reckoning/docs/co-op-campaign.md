# A continuing squad campaign

Status: continuing campaign design. Version 1.7 implements three-player standalone battle co-op, including AI replacement, shared combat/objectives, authenticated reconnect and direct battle selection. See [battle co-op 1.7](battle-coop-1.7.md). Shared campaign persistence, interwar co-op and narrative decision ownership below remain future work.

## Recommended first version

Three-player cooperative play: Karl plus the two companion positions currently controlled by AI. One saved campaign carries the group through combat, conversations, historical chapters and explicit jumps in time. Empty positions remain under AI control; a disconnect does not remove a soldier from the field.

The continuity belongs to the campaign, its relationships and its record. The military roster can change. The existing script makes Karl eighteen in 1918 and thirty-nine in 1939. Jakob's path through the bookshop, persecution and arrest cannot be casually replaced with a conventional WWII squad assignment. Co-op needs deliberately written companions and clear changes of character at chapter boundaries.

## Session flow

1. Join the campaign and receive a short recap of its current year, location, decisions and roster.
2. Read the briefing independently, with individual scrolling, text size and access to historical sources.
3. Mark ready. Begin the field action when the active group is ready.
4. Complete shared objectives through cooperation: maintain communications, cover a movement, recover casualties, carry equipment and extract.
5. Debrief together. Record the operation and the historical context without rewarding conquest as a moral success.
6. Continue through letters, conversations and interwar chapters. Save at the transition so the next session can begin there.

An explicit readiness display prevents one participant from rushing everyone past the story. Optional source reading stays available independently. A disconnected participant must not permanently block readiness; reconnection presents a recap before returning control.

## Roles

Karl's signals role, a medic/support companion and a rifleman/observer provide three useful responsibilities. These are soft specialties: everyone can fight, help a casualty and perform a necessary interaction. Losing one connection must not make the mission impossible.

For example, one player repairs a relay while another watches the approach and the third moves a wounded runner into cover. Incoming fire may force them to change responsibilities. Improve objectives and enemy coordination before simply multiplying enemy health or count.

## Shared events and individual agency

Maintain one canonical campaign location and branch. Record shared events such as recovered people, documents, completed missions and the current route separately from a participant's personal responses.

An authored decision belongs to the character making it. Karl's player makes Karl's decisions after the group can discuss the scene. Companions need written ways to disagree, record their observations and react; a vote should not erase a character's agency. Journals identify who acted and who was present. Someone joining in 1941 is not automatically assigned personal responsibility for a player decision made in a 1933 session they missed.

## Desertion and branch transitions

The first version follows one campaign route per group. A major transition explicitly states the new situation and asks the group to acknowledge it before continuing.

The current early and late departure missions are solo by design. Cooperative versions need authored fellow deserters or appropriate local contacts the guests can control. Do not merely change the squad-size flag and carry serving soldiers into Karl's hiding place. Fully independent stay/leave routes would require separate campaign branches or carefully written character handoffs and are outside the first version.

## Persistence and failure

The campaign has an owner and a shared save, separate from each participant's solo campaign. Guests use invitations and reconnect identities. Their local camera, controls, reading position, sound and accessibility preferences remain private presentation state.

Use downing, recovery and mission checkpoints for routine failure. A team wipe restarts the operation checkpoint. Lasting injuries, disappearances, reassignments and roster changes belong where the story can support their consequences. The simulation stops when nobody is playing; campaign persistence does not require an always-running empty battle.

## Next campaign implementation milestone

Extend the implemented three 1918 co-op encounters into the 1919 homecoming as a continuous, saved co-op slice. Prove shared objectives, AI replacement, reconnection, a durable campaign save, reading readiness and decision ownership before extending through all twenty-two chapters and the departure routes.

Three players matches the current field roster. A fourth slot is a later scope decision involving roles, map pressure, objective design and writing as well as networking.

## Engineering boundaries

The game has a static Canvas frontend, browser-local solo saves and an authoritative Node room simulation for battle positions, damage, AI and objectives. Room readiness, character assignment and authenticated reconnect are implemented. Continuing campaigns still need durable versioned campaign state and narrative participant records. Campaign ownership must be separate from simulation authority so the owner's browser closing does not erase a live operation for everyone else.

Keep network state separate from rendering and audio. Weapon events carry shooter identity, position, weapon profile and event identity; each client computes its own listener-relative sound. Version 1.7 implements this sound-context separation and multiplayer transport. Durable shared campaign saves remain separate work.
