# Stories between voyages

## What to look for on a second visit

Start a casual voyage and open **Crew & comms → Local work & dispatches**. The report reflects the captain's current location, commitments, local requests, public emergencies and staffed stations. It does not accept work. In a shared game this page is a snapshot. Reopen it for current details.

| Place | Try this | On the return trip |
| --- | --- | --- |
| Hearth | Take a passenger from Morrow to Kettle. Check the exchange when they get off. | A named referral can send you back with the night crew’s wage slips. Turn it in and check repair prices. |
| Hearth | Talk to Ada and Mara on Morrow. See what their dispute costs the next shift. | Depending on your choice, check Kettle freight or ask about local work to separate the circuits or replace a borrowed bracket. |
| Nacre | Ask Nima or Sef at Bastion Three about the heater. Give the families the warm room if this scene appears. | Check freight from Ward or rebuild a spare locally. A mug appears in the staff room when both rooms have heat. If nobody signs and twenty minutes of play pass, the hospital carrier brings the second heater. The alternate scene concerns returning pilots. |
| Crosswind | Decide who gets the power cells at Lorn and follow the route to Orsa. | The missed shipment leaves somebody else short. A paid job can get the drivers back to work or end the heating rota. The earlier cost stays in the story. |
| Crosswind | Visit Thawline after the evacuation and follow up on the carrier. | Look for Oren’s cat asleep on his shirt. |

A captain who lost Silas’s trust can learn why he withheld an introduction and repair that relationship at the exchange. Local work can mean flying a delivery, taking a paid watch, working a panel shift or supplying a workshop. Available routes depend on the request, permission, ship and supplies. A second contract cannot claim an already reserved load. Public suppliers give no personal reward.

## Extending a system

1. Decide who needs something, where it can come from and what the player can notice on return. Reuse a saved decision, receipt or relationship. A simple ambient detail is enough when the player has no useful choice to make.
2. Add one stable request ID to the catalog in `dist/local-life.mjs`. Give it origin, home, sponsor, eligibility, cargo, an appropriate local alternative, completion line and any contact replies. An optional supplier can close an unclaimed request after elapsed play. Use `openLifeRequests` on the triggering choice. Derive outcomes from the saved record without advancing the clock when a menu opens.
3. Add suitable passenger referrals in `dist/port-dispatch.mjs`. These use actual arrivals and public shortage records. Each port supplies at most one referral per captain. Each unresolved emergency can produce one signed recovery job per captain. The job remains valid when the crisis ends. A delivery grants a twenty-minute service discount at its receiving port. The best personal rate applies once.
4. Use `dist/local-life-art.mjs` for personal details in existing rooms. Keep shared geometry and collision identical for visitors. Use existing sites and characters for dialogue and directions. Avoid special objectives in the mandatory flight loop.
5. Test a fresh voyage, an old save, refusal or inaction, abandonment, a completed return, attempted duplicate settlement and a shared session with two captains. Verify that a valid earlier receipt still pays the originally agreed rate.

Older saves and invitation realms keep the original personal scene selector. In new galaxies the selector mixes all bits of the seed and port group before choosing a scene. Existing choices, accepted work, credited outcomes and public incidents survive reload. Seven pairs of personal scenes yield 128 possible combinations across the chart. The authored follow-up catalog in this release covers Hearth, Nacre and Crosswind.

## Politics and ordinary work

A shared director selects an eligible system, incident and public desk, with a warning and quiet intervals. Regional claims in `dist/politics.mjs` describe what rival factions want and what kinds of ships respond. Prior outcomes influence who presses the next claim. Core ports retain their combat restrictions. A joint relief agreement can count work in two different systems against one emergency. In armed disputes, independent doctors can help civilians through triage without firing. Public service costs and faction pressure reflect the outcome.

NPCs can recognize military or law service, pledges, expedition sponsors, volunteer allegiance or an independent captain. Employment and pledge are distinct from permission to land. The authority calculates quotes at acceptance and awards credit only for verified work. A quiet region may have no new report.

## The ship during a fight

For a full solo watch, choose Casual, eight NPCs and an Osprey. Use **Crew & comms → Crew stations & orders**. Let the navigator take the helm by walking aboard. A human can always take back their station. See [Active ship crew](active-crew.md) for the rules for fire, movement, injuries, repairs and defense.

An exposed hull can attract a raider. Defensive staffing, hull size and condition, cargo, the attacker’s faction and standing affect the decision. Crosswind also considers earlier civilian choices, relationships and hostilities. Boarding still requires a real attacker, range, weak shields and time to grapple. A warning gives you time to escape.

In Crosswind, the rare internal threat requires a side in the fight, a real opponent targeting the ship or boarding it, at least four fit crew and a healthy technical specialist with a relevant former employer. A stable draw for the hull and opposing side has a maximum eligibility threshold of 1.4% before further checks. Time in combat does not reroll it. Past relief and actual conversations can further reduce the risk. One attempt at most can be recorded on a hull. Neutral passage cannot start it.

The operator must walk to engineering. The warning gives at least eighteen seconds to open **Crew & comms → Cut the bypass**. A nearby guard with clear sight can intervene outside a boarding fight. Breaking contact can abort the attempt. An uninterrupted operation costs up to 32 charge and resets batteries for six seconds. The operator is relieved for a minute of attended duty. The hull keeps its report. No attempt destroys a ship automatically.

The shared authority simulates one watch per occupied hull. Only authorized officers on that ship can cut its bypass. Disconnected or absent players cannot command it remotely. Personal stories belong to each captain. Public events, boarding and ship damage belong to the shared world.
