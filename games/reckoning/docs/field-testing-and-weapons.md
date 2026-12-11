# Field, mobile and casualty preview

> **Archived 1.5 preview notes.** This historical preview is superseded by the [1.6 release and test guide](battlefield-release-1.6.md) and the current [11-scenario field-test reference](field-tests.md). Counts, equipment coverage, feature limitations and deployment statements below describe 1.5, not 1.6.

Version: **1.5.0-preview.2**. Branch: `feat/reckoning-interwar-slice`.

This preview extends the playable 1926/1930 neighborhood with a repeatable combat testing workflow. It does not move the production `feat/the-long-reckoning` branch or migrate a production campaign save.

## Enter a test directly

Choose **Field tests · jump straight in** on the title screen. The ten scenarios cover quiet squad spacing, doorways, the 1918 rifle, 1944 weapon comparison, rolling artillery, casualty presentation, the occupied WWI trench, and three WWII environments: hedgerows, ruined streets and a winter withdrawal.

An optional `?test=<id>` URL opens that scenario's one-button entry. A user gesture starts play and unlocks browser audio. Scenario IDs and acceptance checks are in [field-tests.md](field-tests.md).

Pause exposes Restart same test, equipment choices when relevant, target reset on ranges, casualty detail, Settings, another test and Home. Starting a test clones campaign state in memory; no result, flag, visit or chapter advance is persisted. A restart reuses the initial seed and layout. Resetting targets preserves the player position. Unlimited reserve refills the reserve, not the magazine: real reload waits still apply. Objective completion is disabled without displaying frozen campaign countdowns or objective markers. Failed runs must be restarted; closing the interruption dialog cannot resume a finished simulation.

## Actual CHALK reuse

Source reviewed: **CHALK 1.26.0**, `origin/feat/chalk-mogadishu`, commit `c99f570253733b39ff796f929791037c5658322a` in the same repository.

| Source file | Reused or adapted behavior |
| --- | --- |
| `games/chalk/public/touch-input.mjs` | Touchdown-relative stick origins, radial analog response, independent logical/display origins, aim-only travel, firing threshold .88 and release threshold .78, outer movement running that yields to deliberate aim. |
| `games/chalk/public/app.mjs` | Input cancellation when viewport/control geometry changes. |
| `games/chalk/public/renderer.mjs` | Player centered in usable mobile space, including through zoom and at map edges. |
| `games/chalk/public/sim.mjs` | Reachable arrival, spacing that preserves an approach around a jamb, radius-expanded endpoint/edge checks in pathfinding. |
| `games/chalk/public/touch-layout.mjs` | Reference for constraining both pads to their actual half of the viewport. Reckoning implements that constraint in CSS. |

Reckoning retains its Canvas renderer, actor units, formation logic and story interface. Elapsed-time aim damping, eased final approaches and translated formation slots between staggered path decisions are adaptations. This is not a wholesale engine transplant.

The camera uses measured HUD and control rectangles, cached between layout changes. Paused/hidden controls cannot replace valid insets. Resuming remeasures visible controls. Rotation, browser-bar resizing and pad-size changes consume active gestures while preserving crouch. Objective direction markers use the same usable area. Enlarged controls are width-constrained so move and aim targets do not overlap on narrow phones.

## Different equipment, different handling

| Equipment | Action and capacity | Gameplay treatment |
| --- | --- | --- |
| Gewehr 98 | Manual bolt, five rounds | 1.35-second shot/bolt interval, deliberate recovery and a long reload. |
| Karabiner 98k | Manual bolt, five rounds | Remains a bolt-action rifle in WWII; it is not replaced by a universal rapid-fire carbine. |
| Gewehr 43 | Self-loading, ten rounds | Faster follow-up shots, accumulating aim spread, receiver action and a magazine reload. |
| MP40 | Automatic, 32 rounds | Shorter reach, short bursts favored over continuous fire, more accumulated spread, a distinct compact report and magazine reload. |

All seconds, damage, spread and world-unit ranges in `weapons.mjs` are gameplay tuning. The world uses a compressed scale; these are not ballistic measurements. Holding the virtual trigger requests repeated shots at the weapon's allowed cadence, including for the self-loading rifle. This is an input accessibility convention, not a claim that the G43 is automatic.

The National Army Museum identifies the Kar98 as the German Army's main rifle, with five-round clips, supplemented by self-loading weapons. Its G43 record describes a ten-round detachable magazine and higher rate of fire. The Australian War Memorial's MP40 record describes its automatic action and 32-round magazine. Those equipment distinctions are grounded in museum records:

- [National Army Museum: Mauser KAR98](https://collection.nam.ac.uk/detail.php?acc=1996-07-97-1)
- [National Army Museum: Gewehr Model 43](https://collection.nam.ac.uk/detail.php?acc=1963-12-251-90)
- [Australian War Memorial: MP40, RELAWM31057](https://www.awm.gov.au/collection/C147483)

The 1918 and 1941 tests exclude later self-loading equipment. The late-war range offers all three WWII profiles. Campaign definitions now explicitly choose equipment instead of using the old universal `carbine` label. Opposition uses generic bolt, self-loading and automatic classes, not German model names assigned to Allied troops. Their magazine budgets are simulation abstractions; national equipment-specific opposing profiles remain future work.

WWII enemies fire from visible information, pause for magazine reloads and seek nearby cover under pressure or while reloading. Automatic troops use bounded bursts and close the distance. Companions have separate rifle/close-range roles, independent facing and reload waits. The WWI opening keeps its separately authored trench population, attack waves, whistles, manual rifles and NPC command structure.

## Casualties and sound

Confirmed deaths produce deterministic grounded poses with jointed arms and legs, folded limbs, smaller heads, cloth detail, helmets and kit. Dark irregular stains develop gradually. Severe lethal close blasts can occasionally separate one, rarely two, distal limb sections; flight and counts are capped. Ordinary bullet deaths remain intact. Downed squadmates use a separate intact wounded renderer, retain their recovery interaction and never receive irreversible injury art. The gallery includes German and Allied fatal samples and a recoverable wound.

Full detail is the default requested presentation. Reduced detail keeps complete clothed bodies and suppresses blood and detached anatomy. Reduced motion settles visual motion and suppresses bright flashes. Artwork has its own deterministic random sequence; it cannot change shot accuracy, enemy decisions or mission outcomes. At most 80 casualty records are retained.

Audio differentiates manual bolt actions, self-loading receiver movement, automatic reports and magazine changes. Distance, solid-cover filtering and terrain reflections remain active. Casualty contact is a low cloth/kit/soil cue, without exaggerated wet effects. Playback sources are bounded and are cancelled on pause, mute, ceasefire and scene change.

The G43 and MP40 sound palettes are designed from the existing credited rifle/action recordings. They are not recordings of those historical weapons. [Audio credits and processing](../public/audio/SOURCES.md) state the source and processing accurately. Automated scheduling checks do not replace listening on the user's device.

## Acceptance and remaining work

Automated checks cover real control gestures, frame-rate-independent aim/arrival, all camera corners and viewport changes, thin-wall navigation, actual map doorways, magazine and recoil differences, AI burst/reload behavior, harmful-versus-harmless test fixtures, corpse bounds and revived actors, sound scheduling and voice cleanup, and campaign/preview state isolation. Headless Canvas images supplement a live browser smoke check; neither establishes physical iPhone Safari frame pacing or audio quality.

This is the first comparative WWII systems pass, not the complete WWII redesign. Tanks, environment destruction that changes cover/navigation, national equipment-specific opponent profiles, more authored campaign battle maps and shared co-op campaign networking remain separate implementation work. Keep every new system directly launchable from the field-test menu as those features are developed.
