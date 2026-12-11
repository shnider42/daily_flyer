# The Long Reckoning 1.6 — release and test guide

**Version:** 1.6.0 · **Prepared:** 11 December 2026
This guide records the feature scope and repeatable checks for 1.6.0. The live release metadata identifies the published version; deployment and device playtesting remain separate checks.

The update expands squad control, settings, battlefield detail and immediate combat access while keeping Karl’s campaign and its consequences. **The game remains single-player.** Switching soldiers changes the person you control in the same simulation; it is not a co-op session.

## Release inventory

| Area | Current scope |
| --- | --- |
| Campaign | 22 chapters, 1918–1945 |
| Main combat | 10 base actions; 14 mission definitions including choice-dependent variants |
| Wider fronts | 8 optional operations |
| Isolated checks | 11 field tests |
| Equipment | 23 national and period-gated weapon profiles |
| Historical archive | 37 source entries across campaign and operations |

The inventory comes from [release.json](../public/release.json), [campaign.mjs](../public/campaign.mjs), [operation-catalog.mjs](../public/operation-catalog.mjs), [field-tests.mjs](../public/field-tests.mjs) and [weapons.mjs](../public/weapons.mjs). The 14 variants include the 10 base actions. The historical count refers to the in-game archive, not every equipment/audio reference used in development.

## Jump directly into the changes

These are the intended production entry points. Check the visible version or [live release metadata](https://dfe-the-long-reckoning.onrender.com/release.json) before comparing a result with this release. Direct links open a briefing; **Enter test** or **Enter operation** starts play and unlocks browser audio.

| Focus | Entry | First check |
| --- | --- | --- |
| Commands and switching | [Squad spacing](https://dfe-the-long-reckoning.onrender.com/?test=squad-spacing) | Move, Hold, Regroup; switch all three soldiers and inspect personal ammunition. |
| Destruction and fog | [Destruction yard](https://dfe-the-long-reckoning.onrender.com/?test=destruction-yard) | Pause → Detonate test charge; repeat if necessary, then walk through the breach. |
| National equipment and audio | [1944 weapon range](https://dfe-the-long-reckoning.onrender.com/?test=ww2-weapons-range) | Compare MG34, MG42, Garand, Thompson and BAR at identical targets. |
| WWI pressure | [Occupied trench](https://dfe-the-long-reckoning.onrender.com/?test=ww1-occupied-trench) | Follow the NCO among the occupied firing positions, with no squad command. |
| Artillery | [Rolling barrage](https://dfe-the-long-reckoning.onrender.com/?test=ww1-rolling-barrage) | Listen through a rolling phase and lull; future impacts have no location marker. |
| Injury presentation | [Casualty gallery](https://dfe-the-long-reckoning.onrender.com/?test=casualty-gallery) | Compare Full and Reduced detail on the same six samples. |

The title has **Operations · choose a battle** and **Field tests · jump straight in**. Operations also exposes the main campaign actions as previews. Standalone operations and field tests leave the saved campaign checkpoint and decisions unchanged. Settings changed while testing remain saved device preferences.

## Squad controls

| Action | Default desktop control | Touch / panel route |
| --- | --- | --- |
| Move | W A S D or arrows | Floating movement stick |
| Aim / fire | Cursor / left mouse | Aim stick; outer travel fires |
| Run / crouch | Hold Shift / C | Run / Crouch buttons |
| Reload / smoke | R / G | Reload / Smoke buttons |
| Help / work an objective | Hold E | Hold Help near the task |
| Squad panel | V | Squad button |
| Move order | Right-click destination; T opens placement | Squad → Move to a point → select ground |
| Regroup / Hold / Assist | Q / H / F | Corresponding Squad command |
| Switch soldier | 1 / 2 / 3; B cycles | Select a roster card |
| Map / journal / pause | M / J / Escape | Map from Squad/menu; Journal; Pause |
| Performance readout | F3 | Settings → Display |

The Squad panel pauses the action and shows each person’s condition, equipment and ammunition. Those values, position and reload state stay with the person when control changes. Companions retain independent sectors and spacing. Destination placement pauses until ground is selected or placement is cancelled.

**Orders** opens the current mission/NCO instructions; **Squad** controls the people you lead. The first two WWI actions intentionally withhold squad command. The third grants it. Solo escape routes keep their restrictions. Keyboard/mouse actions have primary and alternate slots with explicit conflict replacement; Escape and browser navigation remain available. See [control-bindings.mjs](../public/control-bindings.mjs).

## Settings and story pace

| Tab | Available controls |
| --- | --- |
| Display | Effects quality; render resolution; frame cap/readout; separate desktop/touch zoom; aim lookahead; unseen-ground darkness; reduced motion and flashes |
| Controls | Touch assistance, aim response, automatic reload, trigger threshold, joystick size/opacity, swapped sides, forced touch display, two-slot keyboard/mouse rebinding |
| Audio | Master/mute plus Weapons & actions, Explosions & artillery, Field ambience, Commands & voices, and Interface & story cues, with Listen previews |
| Interface | Reading size; separate desktop/touch panel size and HUD detail; crosshair style, size and color; optional aim line |
| Play | Full / Brief story; Story / Standard / Veteran difficulty; Full / Reduced injury detail |

Preferences save as they change. Tab, controls and full preference resets preserve campaign progress. Difficulty applies when an action starts. A frame cap is not a guarantee that a device achieves that rate. Touch defaults to a compact HUD; lengthy Orders are available in a paused panel. Camera placement accounts for the occupied control/HUD area.

**Brief story preserves personal choices.** It shortens presentation and moves to the next decision or action, with full scenes and the historical record still accessible. It does not silently answer for Karl. The 1926/1930 neighborhood and educational activities remain accessible through the full scene. **Follow the story only** remains the separate way to pass a combat action through its narrative outcome.

## Battlefield and weapon changes

Authored WWII sectors differentiate desert exposure, factory rooms, hedgerow lanes, courtyards, winter roads, rivers and urban shelter routes. Living figures, casualties, roofs, masonry, roads and vehicles share a more consistent visual treatment. Supported structures can collapse under explosions: navigation and sight geometry change, while rubble remains visual ground detail. Rivers require crossings; Ardennes explicitly demolishes its main span and retains another route. Not every object is destructible.

Explored ground now fades through world-anchored visibility. Enemy display and shooting still require current line-of-sight checks. Lowering darkness changes shading, not enemy visibility through walls. Designated church steps and ridges extend observation without introducing a separate upper-floor control mode.

Civilians react and seek shelter independently. Berlin’s passage task routes surviving residents to the exit; opening the passage alone does not count as evacuation. Results report people in shelter and civilian deaths. Armored vehicles provide autonomous movement and fire and can be disabled; **they are not driveable**. Authored vehicles/wrecks include Panzer III, Panzer IV, T-34, StuG III and half-track representations. Aircraft are bounded events. The 6 June Normandy route has an airborne landing; Carentan has American airborne infantry already on the ground.

WWI keeps the occupied-line defense, separately ordered assault/rendezvous, and first commanded town withdrawal. Most line infantry carry rifles; fixed MG 08/15, Lewis and Chauchat posts use bounded bursts, ammunition and reload pauses. The September American contact can include the M1918 BAR. WWII equipment selection depends on nation, year and role, with more varied rifle, close-range and support composition.

The 23 profiles comprise eight German, five American, three British/Commonwealth, two French, three Soviet and two Polish models. The late-war range offers 13 immediate comparisons. Garand and G43 are self-loading rifles. Holding fire requests repeated shots at the profile cadence as an input convention. Handling, damage and compressed world distances are game tuning. [Operation history](operation-history.md) documents equipment and historical constraints.

## Eight optional operations

| Direct entry | Date and viewpoint | Local action |
| --- | --- | --- |
| [Dunkirk](https://dfe-the-long-reckoning.onrender.com/?operation=dunkirk-1940) | Late May 1940; Karl Adler | Canal relay and covered withdrawal |
| [Tobruk](https://dfe-the-long-reckoning.onrender.com/?operation=tobruk-1941) | April 1941; Otto Keller, parallel account | Exposed cable route and operator recovery |
| [Stalingrad](https://dfe-the-long-reckoning.onrender.com/?operation=stalingrad-1942) | October 1942; Friedrich Weber, parallel account | Factory telephone and wounded runner |
| [Kursk](https://dfe-the-long-reckoning.onrender.com/?operation=kursk-1943) | July 1943; Karl continuing service | Drainage cuts, communications and armored lanes |
| [Ortona](https://dfe-the-long-reckoning.onrender.com/?operation=ortona-1943) | December 1943; Otto Keller, parallel account | Connected courtyards against Canadian troops |
| [Carentan](https://dfe-the-long-reckoning.onrender.com/?operation=carentan-1944) | June 1944; Karl continuing service | Church relay, causeway and orchard |
| [Ardennes](https://dfe-the-long-reckoning.onrender.com/?operation=ardennes-1944) | December 1944; Emil Brandt, parallel account | Cover, bridge demolition, secondary crossing |
| [Berlin](https://dfe-the-long-reckoning.onrender.com/?operation=berlin-1945) | April 1945; Paul Voss, parallel account | Civilian passage through the canal quarter |

Parallel named viewpoints preserve Karl’s biography and departure choices. Early departure excludes later Karl service dispatches; Carentan requires an explicit decision to remain after Normandy. All eight stay available in standalone play. A successful linked dispatch records an encounter and returns to Karl’s chapter without advancing or replacing its decision.

The operations are fictional local actions with sourced historical context, not reconstructions of units or testimony. Their briefs distinguish Tobruk’s resisted 1941 siege from the 1942 capture, and the Dunkirk evacuation from German campaign success. Continued service and late resistance retain their moral consequences. Source links appear in context and in the expanded journal/archive.

## Sound and injury scope

CHALK’s credited human command bank is reused: Jeffrey M. Smith’s fictional performances for Kenney, in English as translated German orders. Local filtering replaces a modern radio effect. These are recorded performances, not archival dialogue or synthesized/cloned voices.

Gun reports, mechanisms, cadence and reflections use designed palettes made from credited modern rifle recordings and Mauser handling excerpts. They are **not exact-model recordings** of each depicted weapon. The five sound buses have separate levels and paused Listen previews. See [audio sources and processing](../public/audio/SOURCES.md).

Full injury detail includes blood and bounded severe blast injuries. Reduced keeps complete clothed bodies. Recoverable squad casualties remain anatomically intact and distinct from fatalities. Motion and flash reductions are independent settings.

## Release acceptance

1. Run Squad spacing and Doorways & corners: orders, switching, personal inventory, independent facing, reachable arrivals, and input cancellation on pause/switch.
2. Run the destruction yard: stand clear, detonate, cross the breach, send the squad through, restart intact. Check smoother shading in a live contact fixture too.
3. Compare bolt, self-loading, submachine-gun and support profiles on the range. Empty magazines, reload, reset targets, and test each audio bus plus mute.
4. Complete Carentan, Ardennes and Berlin to check sightlines, demolition, civilian passage and return-to-chapter behavior. Compare Tobruk and Ortona for terrain variety.
5. Use Brief story and both continuing-service/departure choices. Verify decisions remain required and the optional dispatches match that route.
6. On physical iPhone Safari, check both sticks, trigger release, rotation, browser-bar changes, compact HUD, dialogue scrolling and Pause/resume. Listen to range and barrage audio on speakers and headphones.

From `games/reckoning`:

```sh
npm test
npm run build
```

The [field-test reference](field-tests.md) lists focused suites and fixture contracts. Automated checks and Canvas/browser renders do not establish physical iPhone frame pacing, touch comfort or perceived audio quality. Those are device playtest judgments, not claimed verification here. Record version, device/browser, scenario ID, settings and reproduction steps; include departure choices for campaign issues. The final deployment check must confirm the live version and direct-entry behavior separately.
