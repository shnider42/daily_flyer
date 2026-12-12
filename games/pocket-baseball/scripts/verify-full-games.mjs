/** Deterministic end-to-end CPU game checks. Run with: node scripts/verify-full-games.mjs */
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { BaseballGame, PARKS, PITCHERS } from '../public/engine.mjs';

const seeds = [1, 23, 412, 2003];
const pairings = [['harbor', 'foundry'], ['backyard', 'foundry'], ['foundry', 'backyard'], ['backyard', 'backyard'],
  ['queens','rivets'],['seals','outlaws'],['rivets','seals'],['outlaws','queens'],
  ['evergreens','firebirds'],['tides','motors'],['voyageurs','evergreens'],['firebirds','tides'],['motors','voyageurs']];
const profiles=Object.keys(PITCHERS);
const cases = Object.keys(PARKS).flatMap(park => seeds.flatMap((seed,seedIndex) => pairings.map(([team, opponentTeam],pairIndex) => ({
  park, seed, team, opponentTeam, pitcher:profiles[(pairIndex+seedIndex)%profiles.length], opponentPitcher:profiles[(pairIndex*3+seedIndex+2)%profiles.length],
  difficulty: ['rookie','club','pro','club'][seedIndex], innings: 3, humanSides: [],
}))));
const parkFilter=process.argv.find(arg=>arg.startsWith('--park='))?.slice(7);
if(parkFilter)assert(Object.hasOwn(PARKS,parkFilter),`Unknown park: ${parkFilter}`);
const parkCases=parkFilter?cases.filter(options=>options.park===parkFilter):cases;
// Four complete games per park, rotating club pairings across the whole league.
// The quick check now includes every club and pitcher profile instead of always
// selecting the first pairing at each venue.
const parkIds=Object.keys(PARKS);
const selected = process.argv.includes('--quick') ? parkCases.filter((options, i) =>
  i % pairings.length === (parkIds.indexOf(options.park)*seeds.length+seeds.indexOf(options.seed)) % pairings.length) : parkCases;
const summary = { games: 0, pitches: 0, runs: 0, hits: 0, errors: 0, simulatedSeconds: 0, longestLivePlay: 0, maxThrows: 0, maxInning: 0, bunts: 0, cutoffs: 0, relays: 0 };
const began = performance.now();

for (const options of selected) {
  const game = new BaseballGame(options), s = game.state;
  let liveStarted = null, throws = 0, lastPhase = null, lastPlay = null;
  try {
    for (let frame = 0; frame < 3600 * 60 && s.phase !== 'final'; frame++) {
      if (['result', 'half'].includes(s.phase) && !s.confrontation) game.command({ type: 'next' });
      game.update(1 / 60);
      for (const event of game.drainEvents()) {
        if (event.type === 'pitch') summary.pitches++;
        if (event.type === 'throw') throws++;
        if (event.type === 'contact' && event.bunt) summary.bunts++;
        if (event.type === 'cutoff') summary.cutoffs++;
        if (event.type === 'relay') summary.relays++;
      }
      if (s.phase === 'live' && (lastPhase !== 'live' || s.play !== lastPlay)) { liveStarted = s.time; throws = 0; }
      if (liveStarted !== null) {
        summary.longestLivePlay = Math.max(summary.longestLivePlay, s.time - liveStarted);
        summary.maxThrows = Math.max(summary.maxThrows, throws);
        assert(s.time - liveStarted < 45, `Live play stalled for ${(s.time - liveStarted).toFixed(2)} seconds`);
        if (s.phase !== 'live') liveStarted = null;
      }
      assert(s.outs >= 0 && s.outs <= 3, 'Invalid out count');
      assert.equal(s.battingSide, s.half === 'top' ? 0 : 1, 'Inning and batting side disagree');
      for (let side = 0; side < 2; side++) assert.equal(s.score[side], s.lineScore[side].reduce((a, b) => a + b, 0), 'Line score mismatch');
      const onBase = s.bases.filter(Boolean).map(r => r.id);
      assert.equal(new Set(onBase).size, onBase.length, 'A runner occupies multiple bases');
      if (s.phase === 'live') {
        const active = s.runners.filter(r => !r.out && !r.scored).sort((a, b) => a.fromBase - b.fromBase);
        for (let i = 1; i < active.length; i++) {
          assert(active[i].pathPosition - active[i - 1].pathPosition > .02, 'Runners overlapped or passed');
        }
      }
      if (frame % 15 === 0) for (const actor of [s.ball, ...s.fielders, ...s.runners]) {
        assert(Number.isFinite(actor.x) && Number.isFinite(actor.z), 'Nonfinite position');
        if (actor.y !== undefined) assert(Number.isFinite(actor.y), 'Nonfinite height');
      }
      summary.maxInning = Math.max(summary.maxInning, s.inning);
      lastPhase = s.phase; lastPlay = s.play;
    }
    assert.equal(s.phase, 'final', 'Game failed to finish within one simulated hour');
    assert.notEqual(s.score[0], s.score[1], 'Game finished tied');
    summary.games++; summary.simulatedSeconds += s.time;
    summary.runs += s.score[0] + s.score[1];
    summary.hits += s.hits[0] + s.hits[1];
    summary.errors += s.errors[0] + s.errors[1];
    if (summary.games % 12 === 0) console.log(JSON.stringify({ progress: `${summary.games}/${selected.length}`, elapsedSeconds: Math.round((performance.now() - began) / 1000) }));
  } catch (error) {
    console.error(JSON.stringify({ failed: options, message: error.message, time: s.time, phase: s.phase, inning: s.inning, outs: s.outs,
      score: s.score, ball: s.ball, play: s.play, runners: s.runners, fielders: s.fielders }, null, 2));
    process.exitCode = 1;
    break;
  }
}
summary.simulatedSeconds = Math.round(summary.simulatedSeconds * 100) / 100;
summary.longestLivePlay = Math.round(summary.longestLivePlay * 1000) / 1000;
summary.elapsedSeconds = Math.round((performance.now() - began) / 10) / 100;
console.log(JSON.stringify(summary, null, 2));
