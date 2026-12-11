# Isolated field tests

These are repeatable gameplay checks, separate from campaign progress. They reuse
the campaign's mission definitions, combat renderer, weapons, audio and squad
simulation. Authored fixtures make a specific behavior available immediately.
They are fictional test situations, not reconstructions of battles.

## Scenarios

| ID | Starting situation | Useful check |
| --- | --- | --- |
| `squad-spacing` | Quiet open yard, two companions | Movement, independent facing, Hold and Regroup |
| `doorway-spacing` | Ruined room with two doorways and an outside corner | Following through confined spaces without overlap |
| `ww1-rifle-range` | Three stationary targets, 1918 rifle | Bolt cycle, five-round reload, report and tail |
| `ww2-weapons-range` | Same target positions and firing geometry | Compare bolt-action, self-loading and automatic weapon behavior |
| `ww1-rolling-barrage` | Actual populated WWI trench, infantry attacks disabled | Distant reports, nearby impacts, rolling phase and lull |
| `casualty-gallery` | Six fixed samples in a quiet courtyard | Resting poses, fatal blast injury, intact recoverable wound; Full/Reduced detail |
| `ww1-occupied-trench` | Actual opening defense with its NPC orders and soldiers | Crowded trench, whistle, manual rifle, no squad command |
| `ww2-bocage-contact` | Nearby contact at a gap between hedgerows | Sightline breaks and squad approach |
| `ww2-ruins-contact` | Nearby contact in a broken street | Short sightlines, masonry cover and corners |
| `ww2-winter-withdrawal` | Nearby winter contact with an earlier WWII rifle | Snow visibility and movement between covered positions |

The WWI rifle range and the late-war range share physical firing geometry. Their
terrain presentation and weapon profiles differ. The WWII contact maps have their
own authored routes and cover, not a renamed WWI trench.

## Launch contract

`FIELD_TEST_GROUPS` and `FIELD_TESTS` contain deeply frozen menu metadata.
`getFieldTest(id)` returns a fresh record with:

```js
{
  id, group, title, description, era, year, focus, checks,
  sourceChapterId, sourceMissionId,
  mission,
  options
}
```

Unknown or non-string IDs return `null`. No function reads browser storage,
changes a campaign chapter, grants an unlock, or writes a flag. Every launch
clones the source mission and all nested options. Reset by requesting a new
record with the same ID and restarting the simulation with that record.

`createFieldTestMission(id)` returns only the cloned mission for callers already
holding the options. Prefer `getFieldTest` when launching a scenario.

The normal map generator should call:

```js
const fixture = createFieldTestWorld(mission, seededRandom(mission.seed), palette);
if (fixture) return fixture;
// Otherwise continue the existing WWI or generic map generator.
```

The helper returns `null` for the two actual WWI trench scenarios, unknown IDs,
and a mismatched fixture name. The range borrowed from the WWI mission removes
`operation`, so it cannot accidentally start trench infantry waves.

Authored worlds expose `world.testFixture.checkpoints` for route checks,
`world.testFixture.initialEnemies` for restoring targets, and doorway or firing
position metadata where relevant. They use the same actor and obstacle shapes
as the live combat simulation. Targets carry `isPracticeTarget: true`. Opposing
combatants carry `weaponClass`, not German equipment model IDs.

## Options consumed by combat and the test menu

| Option | Runtime responsibility |
| --- | --- |
| `noObjectiveCompletion` | Keep a field test running until reset, switched or exited; bypass campaign completion handling |
| `enemyBehavior` | `none`, `stationary-targets`, or normal `contact`; targets must not move or return fire |
| `unlimitedReserve` | Replenish reserve without bypassing the weapon's real cycle, magazine or reload |
| `squadFire` | Disable companion automatic fire for movement courses, ranges and the gallery |
| `weaponChoices` | Restrict the comparison selector to equipment appropriate to that test year |
| `initialBombardmentDelay` | Begin the first rolling phase promptly, retaining the real artillery scheduler afterward |
| `casualtySamples` | Create the fixed samples through the shared casualty renderer |
| `casualtyModes` | Offer Full and Reduced presentation of the same samples |

The player and companion weapon keys are `g98`, `kar98k`, `g43` and `mp40`.
Weapon timing is gameplay tuning owned by the shared weapon profiles. The 1918
range only offers `g98`; the 1941 scenario only offers `kar98k`; the 1944 range
offers the three WWII profiles. American opponents in the contact fixtures mix
self-loading and automatic classes. The winter fixture uses bolt-action troops.

Casualty causes are `bullet` or `blast`, severity is between zero and one, and
the recoverable sample has `lethal: false` and `revivable: true`. The severe
fatal blast sample uses a fixed seed selected with the casualty renderer so the
same restrained injury appears after each reset. Changing visual detail must
not alter simulation random state or resurrect a fatality.

## Verification

Run the focused checks with:

```sh
node --test tests/field-tests.test.mjs
```

They check cloning and campaign immutability, reproducible starts, all route
waypoints with the live pathfinder, doorway clearance, unobstructed range
targets, immediate WWII contact, accessible cover, era restrictions and gallery
sample placement. The quiet scenes make a brief manual touch-control and sound
review possible without playing campaign chapters.

Before shipping the menu, verify that pause freezes the active test, restart
restores its seed and targets, weapon switching resets the relevant magazine
state, and exit returns to the prior campaign state. Those lifecycle behaviors
belong to the app/combat integration, not this data module.
