# Operations, viewpoints and period weapons

## Narrative contract

The eight optional operations are invented local actions within documented settings. They are deliberately separate from a claim to reproduce a real unit, veteran biography, map or order. The campaign's chapter identifiers and choice flags are unchanged. `operation-catalog.mjs` supplies source-linked context and explicit viewpoints; it does not read or write a save.

Karl can plausibly have a further local assignment around the 1940 French campaign, an Eastern Front assignment in 1943 if he remained in service, and a Normandy assignment if he has not deserted. The optional operations do not silently move the 1942 deserter from occupied Poland to France. They do not return someone who surrendered to German service.

North Africa, Stalingrad, Italy, the Ardennes and Berlin use separately named fictional viewpoints. Otto Keller's North African and Italian assignments are a fictional composite biography, not a claim about a documented unit's route. Friedrich Weber's Stalingrad scene does not promise an eventual escape from the pocket. Emil Brandt and Paul Voss do not replace Karl's ending. Standalone replay makes all eight available without altering campaign choices; campaign dispatch eligibility excludes later Karl service where `leaveEarly` or `leaveLate` rules it out.

Military task completion remains a local result, not moral vindication. Civilians live in these environments; they are neither targets nor an accounting device that cancels participation in invasion and occupation. Berlin ends with a passage to shelter and withdrawal, not a celebratory defence of the regime. Persecution, responsibility and the consequences of earlier choices remain in the main campaign.

## Operation roster

| ID | Setting | Viewpoint | Playable geography and pressure | Campaign restriction |
| --- | --- | --- | --- | --- |
| `dunkirk-1940` | Late May 1940 | Karl | Canal road, crossing, exposed towpath, relay and covered withdrawal | Anchored to `easy-report` |
| `tobruk-1941` | April 1941 | Otto Keller, parallel account | Open desert, fortified works, cable route and operator recovery | Independent of Karl's route |
| `stalingrad-1942` | October 1942 | Friedrich Weber, parallel account | Factory blocks, broken walls, cellars and street exposure | Independent of Karl's route |
| `kursk-1943` | July 1943 | Karl, continuing service | Broad fields, drainage cuts and armoured lanes | Excluded after `leaveEarly` |
| `ortona-1943` | December 1943 | Otto Keller, parallel account | Courtyards, connected buildings, observation positions | Canadian opponents; not American |
| `carentan-1944` | June 1944 | Karl, continuing service | Flooded ground, causeway, church observation position, orchard withdrawal | At `different-order`, only after an explicit choice to continue service (`leaveLate: false`); excluded after early desertion |
| `ardennes-1944` | December 1944 | Emil Brandt, parallel account | Snow, forest road, covering action and bridge demolition | Independent of Karl's route |
| `berlin-1945` | April 1945 | Paul Voss, parallel account | Ruined residential blocks, tram route, cellar passage and withdrawal | Independent of Karl's route |

The church observation position is a fictional map feature demonstrating elevation and an exposed road. It is not presented as a reconstruction of a particular Carentan sniper position. The Carentan airborne troops are already on the ground; the major American parachute landings took place on D-Day. A map's local tactical success cannot reverse the recorded outcome of the larger operation.

Carentan is not offered before the D-Day chapter's departure decision: otherwise a player could perform a later military assignment and then choose to have already deserted. Standalone replay bypasses this gate because it does not claim that the played action belongs to the saved biography.

## Historical checks and sources

- **Dunkirk:** distinguish Germany's victory in the 1940 campaign from the successful Allied evacuation. These can both be true. [National Army Museum, Defeat in the West](https://www.nam.ac.uk/explore/defeat-west).
- **Tobruk:** the 1941 siege did not capture the port. Axis capture in June 1942 was a separate battle. This operation depicts April 1941 and does not tell the player that Rommel has already won. [Australian War Memorial, Battles for Tobruk](https://www.awm.gov.au/collection/E84833).
- **Stalingrad:** the local action is placed before the encirclement and German surrender; its invented runner is not a device to guarantee escape. [USHMM, German Defeat at Stalingrad](https://encyclopedia.ushmm.org/content/en/timeline-event/holocaust/1942-1945/german-defeat-at-stalingrad).
- **Kursk:** the July offensive failed to restore German strategic initiative. The local map is not advertised as Prokhorovka. [The Tank Museum, Background to the Battle of Kursk](https://tankmuseum.org/article/background-battle-kursk).
- **Ortona:** Canadian infantry and supporting arms fought the December 1943 urban battle. [Canadian Army, Assimilating Urban Battle Experience](https://www.canada.ca/en/army/services/line-sight/articles/2022/01/assimilating-urban-battle-experience-the-canadians-at-ortona.html).
- **Carentan:** the battle concerned joining the Utah and Omaha beachheads; the US 101st Airborne fought German defenders and later counterattacks. [Army University Press, Invasion of Normandy](https://www.armyupress.army.mil/staff-rides/virtual-staff-ride/invasion-of-normandy/). The official broader account is [US Army, Utah Beach to Cherbourg](https://history.army.mil/Publications/Publications-Catalog/Utah-Beach-to-Cherbourg/). [US National Archives, D-Day records](https://www.archives.gov/research/military/ww2/d-day) provides the wider invasion context.
- **Ardennes:** December 1944, roads and crossings in wooded country, an offensive that failed. [United States Army, Battle of the Bulge](https://www.army.mil/botb/).
- **Berlin:** Soviet encirclement and capture in April–May 1945. [USHMM, World War II in Eastern Europe](https://encyclopedia.ushmm.org/content/en/article/world-war-ii-in-eastern-europe-1942-1945). Defeat does not absolve military participation in persecution: [USHMM, The German Military and the Holocaust](https://encyclopedia.ushmm.org/content/en/article/the-german-military-and-the-holocaust).

## Weapons and the distinction between the wars

Machine-gun fire was fundamental to WWI, although the individual soldier generally carried a bolt-action rifle. Its sound and tactical presence must not be almost absent simply to make WWII seem different. WWII differences in this game come from more mobile support weapons, more self-loading and submachine guns, mixed sections, vehicles and different terrain. They do not come from giving every soldier an automatic rifle.

Profiles use historical action categories and selected period feed capacities. Damage, timings, recoil, world-unit ranges, burst composition and carried ammunition are game tuning for compressed maps. `firstYear` is a conservative scenario-selection gate, not a claim about universal issue or an exact introduction date. The selector is deterministic by nation, role, year and slot, and keeps existing explicit equipment. Nation names are equipment families: a Canadian Bren gun is British-pattern equipment, not a claim that its user is British.

| Profiles | Historical constraint | Source |
| --- | --- | --- |
| `mg08`, `mg0815` | German WWI automatic weapons; MG08 belt of 250, selected 08/15 belt drum holds 100 | [NAM MG08/15](https://collection.nam.ac.uk/detail.php?acc=1965-10-206--10), [AWM MG08/15 belt drum](https://www.awm.gov.au/collection/C117524) |
| `mg34`, `mg42` | Both remain in later-war German groups; MG42 is not used in 1940 | [US Naval History and Heritage Command, MG34](https://www.history.navy.mil/content/history/nhhc/our-collections/artifacts/arms-and-ordnance/small-arms/automatic-weapons/german-mg34-machine-gun.html), [Royal Armouries, MG42](https://royalarmouries.org/objects-and-stories/up-close-online-exhibition/mg42-machine-gun) |
| `garand` | Semi-automatic, eight-round clip; not automatic | [US National Park Service, John Garand](https://www.nps.gov/spar/learn/historyculture/john-c-garand.htm) |
| `thompson` | M1928A1 variant with selected 20-round box magazine | [NAM Thompson](https://collection.nam.ac.uk/detail.php?acc=1965-10-204-1-1) |
| `bar1918`, `bar` | Separate M1918 and WWII M1918A2 labels; 20-round magazine | [US Army, Arming the Army](https://www.army.mil/article/15705/arming_the_army_john_m_browning), [AWM M1918A2](https://www.awm.gov.au/collection/C153473) |
| `springfield` | M1903 bolt-action, five-round magazine for the American WWI mission | [US Marine Corps history publication](https://www.marines.mil/portals/1/publications/fortitudine%20vol%2031%20no%202.pdf) |
| `leeEnfield`, `lewis`, `bren` | Ten-round SMLE; WWI Lewis 47-round pan; WWII Bren 30-round box (often loaded below capacity in service) | [NAM SMLE](https://collection.nam.ac.uk/detail.php?acc=1991-03-28--1), [AWM Lewis](https://collection.awm.gov.au/C236327), [AWM Bren](https://www.awm.gov.au/visit/exhibitions/korea/weapons/bren) |
| `berthier`, `chauchat` | French Mle 1916 five-round rifle and 20-round Chauchat automatic rifle | [AWM Berthier](https://www.awm.gov.au/collection/REL%3A05766), [Museums Victoria Chauchat](https://collections.museumsvictoria.com.au/items/385161) |
| `mosin`, `ppsh`, `dp27` | Five-round Mosin, selected 71-round PPSh drum, 47-round DP pan | [AWM Mosin](https://www.awm.gov.au/visit/exhibitions/korea/weapons/mosin), [Royal Museums Greenwich PPSh](https://www.rmg.co.uk/collections/objects/rmgc-object-2568), [Polish Army Museum DP](https://muzeumwp.pl/mwpedia/reczny-karabin-maszynowy-dp-kal-762-mm/) |
| `wz29`, `wz28` | Polish Mauser and Browning equipment, not German-issued model names for Polish defenders | [Muzeum Miasta Zgierza, wz.29](https://muzeum.zgierz.pl/karabinek-mauser-wz-29/), [Home Army Museum, Browning wz.28](https://muzeum-ak.pl/relacja/prezentacja-karabinu-browning-i-innych-pamiatek-z-wrzesnia-1939/331/0/0/) |

The existing G98, Kar98k, G43 and MP40 provenance remains in `field-testing-and-weapons.md`. Audio is processed game sound, not advertised as a fresh historical recording of every model. Automatic groups have bursts and pauses, magazine/belt depletion and reload intervals. Support profiles provide `support`, `burstMin`, `burstMax`, `burstPause` and `magazine` metadata for AI, renderer and sound integration.

## API and verification

- `OPERATIONS` and `OPERATION_SOURCES` are deeply frozen.
- `getOperation(id)` and `createOperationMission(id)` return independent data, or `null` for an unknown ID.
- `availableOperations(flags, {standalone})` filters only story eligibility and returns clones. The caller decides when an anchored dispatch is displayed and keeps standalone results out of campaign persistence.
- Missions use existing objective kinds; hold tasks have automatic timers. The Ardennes demolition task supplies `bridgeAction: 'demolish'` and `bridgeId: 'main-bridge'`; the authored world retains a secondary crossing.
- `selectActorWeapon(actor, {year, nation, index, role})` returns a frozen full profile. Its result can be assigned as `actor.weapon = profile.id` once at spawn. Do not reroll it every frame.
- The catalog tests check source references, real chapter anchors, time-appropriate loadouts, desertion continuity, independent restart data, bridge-task order and deterministic mixed national groups.
