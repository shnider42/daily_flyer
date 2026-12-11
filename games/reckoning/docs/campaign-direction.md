# Campaign direction: civilian life, readiness and the next war

Status: durable direction, with the first neighborhood slice and WWII battlefield expansion implemented in 1.6.0. The latest user request authorized the WWII work and publication to production. See [the release guide](battlefield-release-1.6.md). The broader interwar district and multiplayer remain future work. This document supplements [campaign staging](campaign-staging.md) and the [continuing co-op campaign](co-op-campaign.md). The current authored chapters and save decisions in [campaign.mjs](../public/campaign.mjs) remain the continuity reference.

## What the user has established

- Continue concentrating current development on WWI and the years before WWII. Preserve what these iterations teach us so later work benefits from it.
- WWII must develop substantially beyond the WWI experience: shooting, squad responsibility, maps, visual presentation, environmental destruction, locations and tanks all need deliberate evolution. These began as future requirements; the 11 December 2026 request explicitly authorized the first implementation and live release.
- Make the interwar period more substantial and playable, with story-driven enjoyment and an experience of civilian life. A top-down Berlin setting is an idea to explore; the city is not settled.
- Allow missions in which danger is uncertain. The player should be attentive and prepared without knowing that every assignment will become a fight.
- Preserve historical education and the consequences of Karl's choices. Entertainment, movement and atmosphere should support that purpose.
- Mobile battle information must leave the battlefield visible. A few essential cues belong on screen; full instructions belong in a deliberately opened view.

## Working proposal: one district the player comes to know

Use a small recurring urban district rather than an entire city. **Berlin is provisional.** Until its location is researched and agreed, keep the public description as the existing fictional German setting. Do not attach an invented block to a real neighborhood or claim that its characters represent actual residents.

Start with three short street segments, a courtyard, the Adler kitchen, the workshop, Jakob's shop, and limited school/newspaper interiors. A station entrance supplies a transition. Keep walks short and add space only for a task, relationship or visible change.

Keep the street layout recognizable across existing chapter dates. Change residents' routines, access, shop windows, work and sound. The workshop grows out of Karl's apprenticeship. The intact 1935 shop and damaged November 1938 shop remain separate states. Every change needs an authored cause and date.

Everyday familiarity carries the story. A customer's usual place makes an absence noticeable. Marta, Jakob and Ruth have priorities and routines of their own; they do not exist solely to dispense Karl's next task.

### How readiness works outside combat

The default civilian verbs are **walk, look, speak, inspect, carry, repair and wait**. Readiness may mean remembering an address, packing the appropriate tool, knowing a second route, listening before entering, or keeping a document accessible. Civilian chapters do not inherit a rifle, ammunition HUD, enemy outlines or squad formation merely because those systems already exist.

Give assignments clear purposes and uncertain complications. A noise can be a delivery, a faulty machine or a reason to hesitate. Quiet completion is valid. Avoid making every ordinary task conceal an ambush or labeling the outcome in advance.

Bounded variations can change arrival times, access, weather or an interruption. They cannot randomly rewrite persecution, erase an established arrest or determine a person's survival. Uncertainty concerns Karl's local information; the historical record stays available.

## Six proposed playable sequences

These extend existing chapters and dates. They introduce no new historical events. All can conclude without combat, and each retains a narrative route.

| Sequence / existing chapter | Playable work and source of enjoyment | Uncertainty, outcome and continuity |
| --- | --- | --- |
| **The box beneath the table** · `terms` | Carry Karl's belongings through the courtyard, locate the household entrance, unpack meaningful objects and complete a small practical job. Learn the district through movement and satisfying object responses. | A delay or unfamiliar voice invites investigation but can have an ordinary explanation. The notebook and Jakob's letters lead into Marta's existing conversation. The final preserve/put-away decision remains explicit. |
| **Bread, coal and copper wire** · `bread-and-wire` | Choose an order of visits, compare available supplies, manage what Karl carries, and bring wire to a repair customer. Route choice and a working repaired object give the errand an immediate purpose. | A customer can be absent or have another small job; another visit can proceed quietly. Keep the six-token budget clearly abstract. Gentle pickup/closing constraints may create timing choices, with pause and alternate solutions. A missed errand causes a specific inconvenience, not a household-death screen. |
| **Lights in the windows** · dated visits within `years-between` | Inspect two possible fault locations, collect a part and decide which nearby repair to finish first. Use a fictional component puzzle rather than real mains-electrical procedure. Revisit the familiar route when work is less regular. | An urgent call can have a simple explanation; another can bring an uncomfortable conversation. Let the changed schedule lead into Ernst's veterans' table and the existing `verifyNews` choice. Optional observation adds context without becoming a scavenger hunt that proves Karl's moral understanding. |
| **A cancelled call** · `appointment`, then `empty-desk` | If Karl accepts Ruth's request, prepare and store the promised copy. Later, follow a repair appointment to the newspaper office, observe the cancelled call and seek a limited explanation or return to work. Present the optional source-comparison exercise at the workbench. | Entry may be refused, a person may question his visit, or nothing further may happen. A refusal to keep Ruth's papers must lead to a different continuation; she can seek help elsewhere. Do not force a helpful outcome or turn her experience into a truth puzzle. Preserve the explicit chapter/date transition. |
| **Work worth doing, work worth questioning** · separate `new-uniforms` and `applause` episodes | First, carry a work order between customer, workshop and supplier; the contractor's exclusion demand changes the chosen route. In the later radio scene, locate an intermittent fault and restore the connection while customers wait. | Complications can be a missing part, pressure for speed or an unwelcome conversation. The mechanical result is satisfying without validating the broadcast. Preserve the decision to keep trading with Jakob or accept the condition. Keep 1935 and 1936 visibly separate; the existing relay activity remains an abstract alternative. |
| **The parcel and the familiar street** · `street-we-knew` | Return through a district whose ordinary details the player remembers. Ruth makes her bounded request. If Karl agrees, provide space for the parcel and help her reach her chosen connection, with route, entrance or waiting choices. | An anticipated interruption need not occur. Ruth retains her own plan and can disagree. If Karl declines, record that and follow its account. Jakob's established absence does not become a rescue-combat objective. No score for damage, no collection of suffering, no guaranteed later safety for Ruth, and no mandatory chase. |

The sixth sequence needs particular restraint. Earlier everyday familiarity supplies its emotional force. The engaging mechanics throughout come from navigation, practical accomplishment, observation, local timing and relationships—not from turning persecution into a repeatable challenge.

## Continuity and save decisions

Keep the first eleven chapter IDs and their order stable. A playable episode can sit within a chapter as a new local scene state; it must not reinterpret an existing boolean or silently overwrite a committed decision. Existing progress, chapter exploration and narrative-only routes must still work.

| Existing flag | Meaning to retain | Permitted influence on proposed play |
| --- | --- | --- |
| `preserveLetters` | Karl keeps or puts away the notebook and Jakob's letters. | Which objects he consults and which lines acknowledge them. It is not an intelligence statistic or a prerequisite for learning facts. |
| `verifyNews` | Karl asks for a source or lets a claim pass. | How a later conversation refers to his previous response. Do not automatically choose all later responses. |
| `helpCoworker` | Karl accepts or declines Ruth's request to keep her papers. | Whether the workshop contains the promised copy and whether a follow-through task exists. Ruth can seek help elsewhere. |
| `rejectExclusion` | Karl keeps trading with Jakob or accepts the contractor's condition. | The supplier route, order ledger and characters' responses. It does not protect the shop from the later historical context. |
| `shelterNeighbour` | Karl accepts the parcel and helps Ruth reach her contact, or declines. | Which authored local continuation plays. It does not guarantee her safety or rewrite the existing later uncertainty. |

Add any future district/task checkpoint under a separately versioned, optional field. Old saves should load with a sensible local starting position. Record completed mundane tasks separately from personal decisions; delivering bread must not accidentally set a political or moral flag. The existing 1939 return to uniform as a reserve signals soldier and later departure routes remain the downstream narrative constraints.

For co-op, the continuity belongs to the shared campaign and relationships. Civilian chapters need deliberately assigned roles or character handoffs. Do not give Jakob a conventional WWII combat slot or make Ruth a follower who loses control of her own plan. Keep reading readiness, decision ownership and individual control preferences as described in the co-op proposal. Networking remains a separate milestone.

## Lessons that must shape future WWII work

| Pillar | Requirement for a later design/implementation pass |
| --- | --- |
| Shooting | Give each introduced weapon a legible cadence, handling, reload and sound identity. Distinguish shooting under pressure from moving, observing, helping and communicating. Do not make every later weapon a faster version of the WWI rifle. |
| Squad progression | Earn responsibility through assignments and changing relationships. Companions retain spacing, independent observation, roles and tasks. Wounds, replacements and transfers require narrative support; new equipment alone is insufficient progression. |
| Maps and locations | Build around the actual local assignment, terrain, access and civilian use. Routes, sightlines, interiors, weather, architecture and sound should make one place different from another. Research specific locations before presenting them as reconstructions. |
| Environmental change | Destruction should alter cover, passage, visibility and sound where appropriate. Separate cosmetic damage from a changed collision surface, and make both agree visually. Keep destruction bounded and preserve mission-critical routes. |
| Tanks | Develop armor as a distinct presence with mass, crew, observation and support needs. Plan infantry interaction, cover consequences and appropriate objectives before adding drivable vehicles. Exact equipment and availability require later historical verification. |
| Battlefield scale | Other soldiers and vehicles have their own work. Distant action can establish scale without every event becoming a nearby damage source. Quiet intervals and completed withdrawals remain useful pacing. |
| Visual and audio communication | Let effects communicate an event and its aftermath while keeping silhouettes, movement and controls readable. Preserve reduced motion, flash controls, mute and clear non-audio information. |
| Campaign purpose | A completed military task is not a moral endorsement of the invasion it serves. Karl's competence and increasing responsibility should make the consequences of continued service more concrete. |

The original direction above preceded the WWII pass. Preview 1.5.0-preview.2 now introduces a first comparison slice: distinct bolt/self-loading/automatic handling, mixed-role magazine-limited combat, and direct hedgerow/ruins/winter test scenes. Version 1.6.0 adds structural destruction, larger authored WWII campaign layouts, optional theaters and autonomous armored support. Full armored-vehicle simulation and networking remain future work. See [the field and equipment guide](field-testing-and-weapons.md).

## Provisional mobile and hardware budgets

These are proposed acceptance targets for future work, not measurements of the current release. Profile before raising them. The physical iPhone 14 with Safari is a required reference because this user encountered an obstruction there; emulated viewport checks are supplementary. Also check desktop at 2560×1440. Any future 3D work must follow the repository's separate 3D performance instructions.

| Area | Initial target / limit |
| --- | --- |
| Frame pacing | Aim for 60 fps with roughly 12 ms available to game work within a 16.7 ms frame. A deliberate reduced-effects 30 fps mode is preferable to repeated stalls; it must preserve movement and input correctness. |
| Mobile render resolution | Start with a pixel-ratio cap around 1.5, then measure physical-device legibility and load. Cache static ground and room art; avoid full-world repainting each frame. |
| Local simulation | Start a district slice with at most 40 individually updated active actors, with offscreen schedules handled coarsely. A later combat profile may need a different cap; do not inherit it blindly from a civilian scene. |
| Effect workload | Start with at most six large concurrent local impact effects and 160 moving fragments/smoke elements in the mobile profile. Pool and cull them; distant atmosphere should be cheaper than local collision work. |
| Persistent damage | Start with a bounded cache of 128 visible decals or damage marks per loaded area. Retain meaningful damage state separately from disposable decoration. |
| Sound | Begin with a 24-voice local playback limit and explicit priority for immediate player feedback and important cues. Limit overlapping long tails; stop scene sound when inactive. |
| HUD | In compact play, budget one 48-pixel top control row plus at most one short actionable cue. Keep full orders in a paused view. Verify portrait 390×664 and 390×844, landscape 844×390, safe areas, browser-bar changes, enlarged text and the largest allowed control size. |
| Input and interruptions | Keep moving/aiming fingers independent. Opening an instruction view releases held actions while retaining intended crouch. Returning from a dialog, rotation or browser interruption must not fire, sprint or spend an item unexpectedly. |

Effects budgets must be shared across systems. A tank, damaged building and artillery impact cannot each assume they own the entire frame or audio budget. More detail is useful when it improves recognition, consequence or place; detail hidden behind a text panel has not improved the mobile experience.

## Next slice and questions that remain open

**Current preview slice:** one workshop, courtyard, street and customer interior, supporting “Lights in the windows.” Walking, conversation, a spatial lamp puzzle, quiet completion, optional delivery inquiry and a dated revisit are implemented. The existing chapter remains the reading route and retains the 1932 decision and historical sources. Playtest the ordinary work and revisiting the district before expanding it or adding more dangerous situations.

Questions to settle before expanding that slice, without blocking current WWI/HUD work:

- Is Berlin the desired setting, or should the district remain in an unnamed German town? Specific city history and geography need research if Berlin is selected.
- How much unstructured wandering is welcome between assignments? Begin with short connected routes and optional observation rather than a large open-world obligation.
- What balance of route choice, repair interaction and conversation is enjoyable on a phone? Test the ordinary job before assuming suspense must carry every scene.
- Which civilian roles should guests inhabit when co-op is implemented? Preserve character agency and the established later paths.
- Which WWII operation should first demonstrate the evolved systems, and which one or two new mechanics are essential to it? Decide that after the current focus is satisfied.

Historical assertions and dated events should continue to use the institutional sources already attached to the relevant chapters. Any new claim about a real street, unit, weapon, law or local event requires its own verification. This proposal supplies no new historical chronology.

## Permanent development requirements from the mobile and casualty pass

Reuse proven behavior by inspecting the actual CHALK source before inventing replacements. Keep provenance and adaptation notes. Every new combat era, weapon, vehicle, destruction system and story mechanic must have a direct isolated entry; no feature review should require twenty minutes of earlier play. Keep field tests separate from campaign outcomes, with deterministic restart and local settings.

Grit should come from believable scale, weight, aftermath and sound. The current casualty pass supports restrained blood and occasional severe blast injuries for confirmed deaths, with anatomically intact recoverable wounds. Keep this state distinction explicit as friendly infantry, casualties and co-op recovery evolve. Do not substitute visual exaggeration for historical or physical detail. WWII requires changing engagements, equipment roles, cover, movement and place, not simply accelerating a WWI rifle or changing the ground color.
