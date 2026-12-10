# Campaign staging: the first war and the years between

This is the reusable narrative template established by the revised 1918–1938 opening. It applies to authored scene presentation and scenario design. Online co-op remains a separate implementation task.

## Opening progression

| Chapter | Historical setting | Player responsibility | Continuity |
| --- | --- | --- | --- |
| Under orders | April 1918, a fictional Somme-sector trench | A rifleman follows Feldwebel Weber's directions during a local British/French counterattack. Other soldiers have their own positions and orders. | Karl recognizes Jakob and Ernst across a crowded line. He has no squad commands. |
| Across the wire | 27 May 1918, a fictional Aisne assault | Separate approaches lead to one opposing trench. The attack begins with the NPC's whistle. | The three men meet at the captured junction after completing their separate assignments. |
| Three names | 26 September 1918, a fictional Meuse–Argonne village defense | Acting command of Jakob and Ernst; hold while the company withdraws, then bring them to the fallback position. | Karl's first personal encounter with American infantry raises questions about the purpose of the fighting. |
| Dated aftermath | 11 November 1918 and the journey home | Read the ceasefire order being passed along the line, then experience the silence. | Jakob's address and Karl's notebook lead into the 1919 kitchen scene. |

All three local encounters, routes, commanders, promotions and dialogue are invented. The larger historical setting is documented separately. The first defense does not imply that Britain or France began Germany's spring offensives. The first encounter with Americans is personal to Karl: the United States entered the war on 6 April 1917, and Americans fought before September 1918. The September battle must not inherit the former November mission's timed ceasefire.

The existing chapter and mission IDs remain stable to preserve browser saves and chapter positions. Consequently, some internal mission IDs refer to their earlier versions. The displayed titles, dates and `operation` fields define the revised encounters. WWII chapters and the departure-route logic retain their existing content.

## Scene contract

An early chapter supplies `presentation.setting`, `motif`, `kicker` and `ambience`. Each scene supplies `speaker`, `heading`, `text` and `stage`; `cue` is optional. Use three to five short, complete beats. The reader advances and can return to earlier beats. A full transcript and source access remain available.

Supported settings for this opening are `trench`, `assault`, `village`, `station`, `kitchen`, `workshop`, `street`, `radio` and `bookshop`. Useful focus stages include `orders`, `parapet`, `whistle`, `map`, `letter`, `window`, `table`, `ledger`, `radio`, `shop`, `street` and `silence`.

An `aftermath` array uses the same scene structure with explicit `date`, optional `location`, and scene-level `setting`/`ambience`. This makes a jump from September to November visible instead of collapsing weeks into one battle. Ordinary debrief strings remain meaningful when viewed as a transcript or fallback.

`NarrativePlayer` saves separate `intro` and `aftermath` positions for each chapter. A successful encounter is retained so Continue can reconstruct its aftermath after a reload. Historical context and transcripts are available throughout, and an explicit continuation button lets readers move directly to the choice, activity or field briefing.

## Design choices to carry forward

- **Build each scene around something concrete.** A whistle, a marked order, a pay bundle, a radio connection, an empty desk or a parcel gives the text an object and a place. The object changes meaning through the dialogue.
- **Use recurring objects to establish memory.** The notebook and three pencilled names reappear at the kitchen table. Later propaganda must compete with something the player has already experienced.
- **Vary composition for purpose.** The crowded trench, exposed crossing, broken village, warm kitchen, working bench, radio cabinet and damaged shop support different scenes. A new year should change more than the heading.
- **Make sound a specific event.** Paper handling, a repaired contact, a distant report or a door punctuates an action. The combat whistle belongs to the order to move. Sound should not repeat merely because text appeared.
- **Let silence do work.** At eleven on 11 November, the battlefield sound stops. The 1938 aftermath uses restraint rather than spectacle. Persecution is never presented as a collectible effect or a score opportunity.
- **Preserve control of reading.** Transitions and illustration motion can establish rhythm without a mandatory wait, slow typewriter text or an auto-advancing paragraph. Reduced motion and mute preserve the complete account.
- **Keep evidence distinct.** Authored dialogue and illustrated scenes are fiction. Documented context retains its institutional links. Fictional broadcast summaries are explicitly labelled, and no invented recording is passed off as archival speech.
- **Earn new mechanics in the story.** The first two actions establish following orders and recognizing other soldiers. Squad commands arrive when Karl receives responsibility for those men. New abilities in later chapters should have similarly visible causes and consequences.
- **Give companions agency.** Jakob and Ernst have assignments before they become followers. Ruth makes concrete requests and her own plans. Their lives continue beyond Karl's interpretation of them.

## Historical references added for the revised opening

- [National Records of Scotland: German Spring Offensive 1918](https://nrscotland.gov.uk/learning-and-events/first-world-war/german-spring-offensive-1918/).
- [National Army Museum: Lance-Corporal Talbot Mohan and the Aisne offensive, May 1918](https://ww1.nam.ac.uk/stories/lance-corporal-talbot-mohan/).
- [U.S. Army / Center of Military History: the Meuse–Argonne offensive](https://www.army.mil/article/212491/final_allied_offensive_of_world_war_i_decided_fate_of_europe).
- [U.S. National Archives: America Enters the Great War](https://www.archives.gov/publications/prologue/2017/spring/wwi-america-enters).
- [U.S. Army Center of Military History: Into the Fight, April–June 1918](https://history.army.mil/Publications/Publications-Catalog/Into-the-Fight/).

Existing treaty, Weimar, Nazi rule, persecution and Armistice sources remain attached to their respective historical record panels. Preparation verified the new institutional references through primary-source pages and indexed official publication descriptions; the Center of Military History pages were indexed but unavailable through the web reader's direct-open path during research.
