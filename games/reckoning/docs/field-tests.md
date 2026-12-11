# Isolated field tests — 1.6

These **11 repeatable checks** reuse the campaign’s combat, audio, navigation and squad simulation without writing campaign outcomes. They are fictional test fixtures, not reconstructions of battles. Choose **Field tests · jump straight in** from the title, or use a direct link. Direct links open a briefing; **Enter test** starts play and unlocks audio.

These production URLs are release targets, not a claim that deployment verification has completed. Check [release.json](https://dfe-the-long-reckoning.onrender.com/release.json) when comparing builds. See the [1.6 release guide](battlefield-release-1.6.md) for operations and settings.

## Scenarios

| ID and direct entry | Starting situation | Useful check |
| --- | --- | --- |
| [squad-spacing](https://dfe-the-long-reckoning.onrender.com/?test=squad-spacing) | Quiet yard with two companions | Move, Hold, Regroup, independent facing, switching and personal ammunition |
| [doorway-spacing](https://dfe-the-long-reckoning.onrender.com/?test=doorway-spacing) | Two doorways and an outside corner | Confined passage, wall avoidance and regrouping |
| [ww1-rifle-range](https://dfe-the-long-reckoning.onrender.com/?test=ww1-rifle-range) | Three stationary targets, 1918 rifle | Bolt cycle, five-round reload, report and tail |
| [ww2-weapons-range](https://dfe-the-long-reckoning.onrender.com/?test=ww2-weapons-range) | The same firing geometry | 13 German, American, British and Soviet profiles |
| [destruction-yard](https://dfe-the-long-reckoning.onrender.com/?test=destruction-yard) | Masonry, wooden fence and hedge | Breaches change movement and observation; explored-ground shading |
| [ww1-rolling-barrage](https://dfe-the-long-reckoning.onrender.com/?test=ww1-rolling-barrage) | Occupied trench, infantry attacks disabled | Rolling phase, lull, nearby/distant layers, unmarked impacts |
| [casualty-gallery](https://dfe-the-long-reckoning.onrender.com/?test=casualty-gallery) | Six fixed samples | Body poses, fatal blast injury, intact recoverable wound; Full / Reduced |
| [ww1-occupied-trench](https://dfe-the-long-reckoning.onrender.com/?test=ww1-occupied-trench) | Actual opening defense | NPC orders, populated line, whistles, limited support posts, no squad command |
| [ww2-bocage-contact](https://dfe-the-long-reckoning.onrender.com/?test=ww2-bocage-contact) | Contact at a hedgerow gap | Cover, sightline breaks and squad approach |
| [ww2-ruins-contact](https://dfe-the-long-reckoning.onrender.com/?test=ww2-ruins-contact) | Contact in a broken street | Corners, masonry and short sightlines |
| [ww2-winter-withdrawal](https://dfe-the-long-reckoning.onrender.com/?test=ww2-winter-withdrawal) | 1941 winter contact | Snow visibility, withdrawal spacing and bolt-action loadout |

The ranges share physical target geometry. The WWII contact fixtures have separate authored routes. These small test grounds are distinct from the larger campaign and optional-operation sectors.

## Reset and isolation

Escape / Pause exposes **Restart same test**, **Settings & controls**, **Choose another test** and **Return home**, plus equipment, time, shot and squad readouts. Ranges add **Reset targets** and a weapon selector where applicable. The destruction yard adds **Detonate test charge**. Injury detail is available in the test panel.

Restart restores the same seed, layout and initial actors, retaining the selected comparison weapon. Target reset preserves player position. Weapon changes refill that weapon without resetting targets or moving the player. An interrupted run must restart; dismissing the result cannot resume a finished simulation.

Tests clone campaign state in memory and do not save decisions, visits, unlocks or outcomes. Device preferences still save normally. Unlimited reserve does not bypass magazine capacity, firing cycle or reload. The occupied trench has limited reserve. Quiet and target fixtures must not acquire hostile fire or waves. Artillery and test charges can still injure the player.

## Squad commands and switching

Use Squad spacing, then Doorways & corners:

- Right-click sends the squad to the cursor. T or **Squad → Move to a point** opens paused placement; select reachable ground or cancel.
- Q regroups, H holds, F assigns assistance, and V opens Squad. On touch, use the corresponding panel buttons.
- 1 / 2 / 3 selects a standing roster member; B cycles. Touch uses roster cards.
- Position, health, equipment, ammunition and reload state remain with each person. Switching must not refill magazines or teleport companions.
- Companions should keep separate sectors, pass doorways and reform beyond corners. Turning the player should not turn the whole section identically.

Quiet courses have no downed comrade by default, so Assist checks its empty-state response there. Use a combat scene with a wounded squadmate for recovery. The opening trench deliberately has no command/switch privilege. The [release guide](battlefield-release-1.6.md#squad-controls) lists all default controls.

## Destruction-yard check

1. Inspect the intact masonry, fence and hedge. Keep the squad clear of the charge.
2. Pause → **Detonate test charge**. The scene resumes and the charge explodes at its fixed position. Repeat if needed to collapse the masonry.
3. Walk and send the squad through the breach. The old section must stop blocking movement and sight; debris remains.
4. Move around the surviving cover. Explored ground should fade smoothly. Hostile actors still require current sightlines in contact scenes.
5. Restart to restore the intact layout. The charge button is a test fixture, not a new campaign inventory item.

For bridge demolition, use [Ardennes](https://dfe-the-long-reckoning.onrender.com/?operation=ardennes-1944). For church approaches and longer sightlines, use [Carentan](https://dfe-the-long-reckoning.onrender.com/?operation=carentan-1944). Those are optional operations, not additional field-test definitions.

## Equipment selector

| Test | Available IDs |
| --- | --- |
| 1918 range | `g98` |
| 1944 range — German | `kar98k`, `g43`, `mp40`, `mg34`, `mg42` |
| 1944 range — American | `garand`, `thompson`, `bar` |
| 1944 range — British | `leeEnfield`, `bren` |
| 1944 range — Soviet | `mosin`, `ppsh`, `dp27` |
| Bocage and ruined-street contact | `kar98k`, `g43`, `mp40` |
| 1941 winter | `kar98k` |

The 1944 range has **13 choices**; the game has **23 profiles**. WWI support, Springfield, French and Polish profiles are not all exposed on this range. [weapons.mjs](../public/weapons.mjs) owns handling and national/role selection; [operation-history.md](operation-history.md) records equipment constraints and references.

Garand and G43 are self-loading rifles. Held fire requests repeated shots at each profile’s permitted cadence. Reload, recoil, damage and compressed distances are game tuning. American contact roles resolve to American equipment; the winter fixture uses Soviet bolt-action troops. WWI support posts retain their separate authored composition. Allied actors should not inherit German models from generic weapon-class labels.

## Audio and casualties

Compare single shots, short bursts, an empty magazine and reload from the same position. Test all five audio buses and mute, then pause/restart during activity. Pending sounds should stop, and Settings Listen previews should leave gameplay paused.

The human command bank reuses CHALK’s credited recorded performances, presented in English as translated German orders. Gun sounds are designed palettes derived from credited rifle/action recordings, not exact-model historical recordings. [Audio sources](../public/audio/SOURCES.md) distinguish recordings, processing and generated fallbacks. Automated scheduling checks do not replace device listening.

The gallery uses fixed seeds and `bullet` / `blast` causes. The recoverable sample remains `lethal: false`, `revivable: true` and anatomically intact. Full/Reduced changes presentation, not injury state or simulation randomness. Reset reproduces the same six samples.

## Launch contract

`FIELD_TEST_GROUPS` and `FIELD_TESTS` are deeply frozen metadata. `getFieldTest(id)` returns a fresh record:

```js
{
  id, group, title, description, era, year, focus, checks,
  sourceChapterId, sourceMissionId, mission, options
}
```

Unknown/non-string IDs return `null`. The data module does not access browser storage. Every launch clones the source mission and options. `createFieldTestMission(id)` returns only that mission; prefer `getFieldTest` for the full record.

World generation calls `createFieldTestWorld(mission, rng, palette)` before the ordinary generators. It returns `null` for the two real WWI trench scenarios, unknown IDs and forged fixture names. Small fixtures remove the borrowed mission’s operation/commander fields, preventing accidental WWI waves. Fixtures expose checkpoints, initial enemies and relevant doorway/range metadata. Practice targets carry `isPracticeTarget: true`; combatants carry nation and class/role, then receive a profile through combat selection.

| Option | Runtime responsibility |
| --- | --- |
| `noObjectiveCompletion` | Keep the fixture running until reset, interruption or exit; bypass campaign outcomes |
| `enemyBehavior` | `none`, `stationary-targets`, or `contact`; targets do not move/fire |
| `unlimitedReserve` | Refill reserve while preserving magazine/reload/cycle rules |
| `squadFire` | Suppress companion fire in quiet fixtures |
| `weaponChoices` | Constrain the equipment selector |
| `testCharge` | Fixed destruction-yard position, radius and power |
| `initialBombardmentDelay` | Prompt first rolling phase, then the real scheduler |
| `casualtySamples` / `casualtyModes` | Fixed shared-renderer samples and Full/Reduced presentation |

## Verification

From `games/reckoning`:

```sh
node --test tests/field-tests.test.mjs tests/field-combat.test.mjs tests/battlefield-controls.test.mjs tests/theater-worlds.test.mjs tests/operation-catalog.test.mjs tests/ww1-operations.test.mjs
```

These cover cloning/isolation, reproducible fixtures, navigation, range geometry, national equipment, command/switch state, destruction, bridges, civilian passage and WWI support fire. `npm test` adds the remaining input, settings, audio and campaign checks. `npm run build` checks the assembled application.

On physical iPhone Safari, repeat a fixed scenario with identical settings. Check both sticks, trigger release, rotation, browser-bar changes, compact HUD, dialogue scrolling and cancellation during Pause or switching. Record version, device/browser, scenario ID and steps. Automated tests, Canvas images and desktop emulation do not establish physical-device smoothness or perceived audio quality; this document does not claim that review has happened.
