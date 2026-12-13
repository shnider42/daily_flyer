// Headless, deterministic 30 Hz AI comparison; these are simulation timings,
// never rendering FPS. Run from games/chalk:
//   node scripts/scenario-ai-probe.mjs [public-dir] [output.json] [profiles] [seeds] [seconds]
// Use '-' for a positional default. Example maximum-population run:
//   node scripts/scenario-ai-probe.mjs - max.json maximum-spectate 20261212,6721,17 120
// An archived public-dir permits a like-for-like baseline comparison. The default
// runs solo, spectator and combined-arms profiles with three fixed seeds.
// When available, private navigation diagnostics are sampled outside the timed
// step to report route reuse, retries and deterministic work-budget violations.
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const argument = index => process.argv[index] && process.argv[index] !== '-' ? process.argv[index] : undefined;
const source = resolve(argument(2) || fileURLToPath(new URL('../public/', import.meta.url)));
const output = argument(3);
const selected = argument(4)?.split(',');
const seeds = (argument(5) || '20261212,6721,17').split(',').map(Number);
const duration = Number(argument(6) || 120);
if (!Number.isFinite(duration) || duration <= 0) throw new Error('Seconds must be a positive number.');
if (!seeds.length || seeds.some(seed => !Number.isInteger(seed) || seed < 1 || seed > 0xffffffff)) {
  throw new Error('Seeds must be comma-separated integers from 1 to 4294967295.');
}
const { createScenarioGame, stepScenario } = await import(pathToFileURL(join(source, 'scenario-combat.mjs')));
const { SCENARIO_PRESETS } = await import(pathToFileURL(join(source, 'scenario-generator.mjs')));
const { getSolidWalls } = await import(pathToFileURL(join(source, 'building-geometry.mjs')));
const { segmentRectEntry } = await import(pathToFileURL(join(source, 'sim.mjs')));
const profiles = {
  'default-solo': {},
  'default-spectate': { playMode: 'spectate' },
  'combined-spectate': { ...SCENARIO_PRESETS.find(p => p.id === 'combined-arms').config, playMode: 'spectate' },
  'maximum-spectate': { playMode: 'spectate', mapType: 'industrial', mapSize: 4200,
    alliedSquads: 3, enemySquads: 3, vehicles: true, vehicleCount: 2, civilianCount: 24,
    loadoutPreset: 'heavy', artillery: true, airSupport: true, scoreLimit: 1000 },
};
const names = selected || Object.keys(profiles).filter(name => name !== 'maximum-spectate');
if (names.some(name => !Object.hasOwn(profiles, name))) throw new Error(`Profiles: ${Object.keys(profiles).join(', ')}`);
const runtimeHashes = Object.fromEntries(await Promise.all((await readdir(source)).filter(name => name.endsWith('.mjs')).sort()
  .map(async name => [name, createHash('sha256').update(await readFile(join(source, name))).digest('hex')])));
const navigationModule = Object.hasOwn(runtimeHashes, 'scenario-navigation.mjs')
  ? await import(pathToFileURL(join(source, 'scenario-navigation.mjs'))) : null;
const readNavigation = navigationModule?.getScenarioNavigationDiagnostics;
if (navigationModule && typeof readNavigation !== 'function') throw new Error('The navigation module must export getScenarioNavigationDiagnostics.');
const metadata = { source, nodeVersion: process.version, dt: 1 / 30, duration, profiles: names, seeds,
  navigationDiagnostics: !!readNavigation, runtimeHashes };

const round = value => Number.isFinite(value) ? Number(value.toFixed(3)) : null;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const fighters = s => [...s.squad, ...s.allies];
const standing = a => a.active !== false && a.alive && !a.downed;
const nearRectangle = (a, wall) => Math.hypot(Math.max(wall.x - a.x, 0, a.x - wall.x - wall.w),
  Math.max(wall.y - a.y, 0, a.y - wall.y - wall.h));
const teams = ['blue', 'red'];
function snapshot(s) {
  return { time: round(s.time), status: s.status, winner: s.winner,
    standing: teams.map(team => fighters(s).filter(a => a.faction === team && standing(a)).length),
    playableStanding: teams.map(team => s.squad.filter(a => a.faction === team && standing(a)).length),
    downed: teams.map(team => fighters(s).filter(a => a.faction === team && a.alive && a.downed).length),
    dead: teams.map(team => fighters(s).filter(a => a.faction === team && a.active !== false && !a.alive).length),
    killsCredited: teams.map(team => s.teams[team].kills),
    shots: teams.map(team => s.teams[team].stats.shots),
    score: teams.map(team => round(s.teams[team].score)),
    sectors: s.objectives.map(o => ({ id: o.id, owner: o.owner, capture: round(o.capture), progress: round(o.progress) })) };
}

const results = [];
for (const name of names) for (const seed of seeds) {
  const s = createScenarioGame({ config: { ...profiles[name], seed, mapSeed: seed } });
  const result = { name, seed, initial: snapshot(s), firstContact: null, firstDown: null,
    firstPlayableDown: null, firstSectorCapture: null, checkpoints: {} };
  const timing = [], slowSteps = [], tacticalModes = {};
  const navigation = readNavigation ? { available: true, totals: {}, budget: {},
    expanded: 0, work: 0, localChecks: 0, initializations: 0,
    peakExpanded: 0, peakWork: 0, peakLocalChecks: 0, peakInitializations: 0, peakQueue: 0,
    queuedTicks: 0, budgetViolationTicks: 0,
    budgetViolations: { expanded: 0, work: 0, localChecks: 0, initializations: 0 } } : { available: false };
  let samples = 0, overlapSamples = 0, overlapPairs = 0, closePairs = 0, nearEnemySamples = 0, shelteredSamples = 0;
  const cpuStart = process.cpuUsage(), wallStart = performance.now();
  for (let tick = 1; tick <= Math.ceil(duration * 30) && s.status === 'playing'; tick++) {
    const before = performance.now();
    stepScenario(s, {}, 1 / 30);
    const stepMs = performance.now() - before;
    timing.push(stepMs);
    const report = readNavigation?.(s);
    if (report) {
      navigation.totals = report.totals;
      navigation.budget = report.budget;
      let exceeded = false;
      for (const [counter, peak] of [['expanded', 'peakExpanded'], ['work', 'peakWork'],
        ['localChecks', 'peakLocalChecks'], ['initializations', 'peakInitializations']]) {
        const value = report.tick[counter] || 0;
        navigation[counter] += value;
        navigation[peak] = Math.max(navigation[peak], value);
        if (value > report.budget[counter]) { navigation.budgetViolations[counter]++; exceeded = true; }
      }
      navigation.peakQueue = Math.max(navigation.peakQueue, report.queue);
      if (report.queue > 0) navigation.queuedTicks++;
      if (exceeded) navigation.budgetViolationTicks++;
    }
    if (stepMs > 20) slowSteps.push({ time: round(s.time), stepMs: round(stepMs),
      livingFighters: fighters(s).filter(standing).length, bullets: s.bullets.length,
      ...(report ? { navigation: { ...report.tick, queue: report.queue } } : {}) });
    const actors = fighters(s);
    if (result.firstContact === null && (teams.some(team => s.teams[team].stats.shots > 0) || s.soundEvents.some(e => e.type === 'shot'))) {
      result.firstContact = round(s.time);
    }
    if (result.firstDown === null && actors.some(a => a.active !== false && (a.downed || !a.alive))) result.firstDown = round(s.time);
    if (result.firstPlayableDown === null && s.squad.some(a => a.active !== false && (a.downed || !a.alive))) result.firstPlayableDown = round(s.time);
    if (result.firstSectorCapture === null && s.objectives.some(o => o.owner)) result.firstSectorCapture = round(s.time);
    if ([30, 60, 120].includes(tick / 30)) result.checkpoints[tick / 30] = snapshot(s);

    // Once per simulated second, omit mounted crew, downed actors, and dead
    // actors from crowding. This prevents intentional crew co-location from
    // being reported as soldiers walking through each other.
    if (tick % 30 !== 0 || s.time < 5) continue;
    const live = actors.filter(a => standing(a) && a.vehicleId == null), walls = getSolidWalls(s.world);
    let overlaps = 0;
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      if (live[i].faction !== live[j].faction) continue;
      const gap = distance(live[i], live[j]);
      if (gap < 26) overlaps++;
      if (gap < 40) closePairs++;
    }
    samples++;
    overlapPairs += overlaps;
    if (overlaps) overlapSamples++;
    // Ground-truth geometry is evaluation only. A sample is sheltered when an
    // actual solid within 60 units blocks the nearest enemy's ray, with that
    // enemy within 650 units. The probe never feeds coordinates into the AI.
    for (const a of live.filter(a => !a.human)) {
      const nearest = live.filter(b => b.faction !== a.faction).sort((b, c) => distance(a, b) - distance(a, c))[0];
      if (!nearest || distance(a, nearest) > 650) continue;
      nearEnemySamples++;
      if (walls.some(wall => nearRectangle(a, wall) <= 60 && Number.isFinite(segmentRectEntry(nearest, a, wall)))) shelteredSamples++;
      const mode = a.tactic || 'none';
      tacticalModes[mode] = (tacticalModes[mode] || 0) + 1;
    }
  }
  const cpu = process.cpuUsage(cpuStart), last = snapshot(s);
  timing.sort((a, b) => a - b);
  for (const at of [30, 60, 120]) {
    if (at <= duration && !result.checkpoints[at]) result.checkpoints[at] = { ...last, matchEndedBeforeCheckpoint: true };
  }
  Object.assign(result, { final: last, endReason: s.endReason,
    secondsAfterContact: result.firstContact === null ? null : round(s.time - result.firstContact),
    navigation,
    sampling: { samples, overlapSamplePct: round(overlapSamples / Math.max(1, samples) * 100),
      meanOverlapPairs: round(overlapPairs / Math.max(1, samples)), meanClosePairs: round(closePairs / Math.max(1, samples)),
      nearEnemyActorSamples: nearEnemySamples, shelteredNearEnemyPct: round(shelteredSamples / Math.max(1, nearEnemySamples) * 100), tacticalModes },
    // Per-step percentiles time stepScenario only. Whole-process CPU includes
    // the small probe/sampling overhead and may include V8 helper threads.
    simulationCPU: { ticks: timing.length, totalCpuMsIncludingProbe: round((cpu.user + cpu.system) / 1000),
      wallMsIncludingProbe: round(performance.now() - wallStart),
      meanStepMs: round(timing.reduce((sum, value) => sum + value, 0) / timing.length),
      p95StepMs: round(timing[Math.floor(timing.length * .95)]), p99StepMs: round(timing[Math.floor(timing.length * .99)]),
      maxStepMs: round(timing.at(-1)), slowSteps: slowSteps.sort((a, b) => b.stepMs - a.stepMs).slice(0, 8) } });
  results.push(result);
  console.log(JSON.stringify(result));
  if (output) await writeFile(output, JSON.stringify({ ...metadata, results }, null, 2));
}
