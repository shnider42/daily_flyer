import test from 'node:test';
import assert from 'node:assert/strict';
import { BaseballGame, STEP } from '../public/engine.mjs';
import { getRoster } from '../public/rosters.mjs';
import { matchupReport } from '../public/scouting.mjs';

test('reading a scouting report during a delivered pitch cannot change the simulation or consume events', () => {
  const game=new BaseballGame({team:'evergreens',opponentTeam:'firebirds',park:'cascade',opponentPitcher:'heat104',humanSides:[0,1],seed:931});
  assert.equal(game.command({type:'pitch',side:1,pitchType:'splinker',quality:.9,aim:{x:0,y:.4}}),true);
  for(let i=0;i<80;i++)game.update(STEP);
  const before=game.snapshot(),events=structuredClone(game._events),options=structuredClone(game.options);
  const report=matchupReport(game);
  assert.equal(report.clubs[0].name,'Seattle Evergreens');
  assert.equal(report.clubs[1].name,'Phoenix Firebirds');
  assert.equal(report.park.id,'cascade');
  assert.equal(report.clubs[1].pitcher.pitches.find(p=>p.id==='splinker').mph,95);
  assert.deepEqual(matchupReport(game),report);
  assert.deepEqual(game.snapshot(),before);
  assert.deepEqual(game.options,options);
  assert.deepEqual(game._events,events);
});

test('scouting follows the actual relief pitcher and preserves that report after reconnecting from a snapshot', () => {
  const game=new BaseballGame({team:'motors',opponentTeam:'tides',opponentPitcher:'balanced',park:'tidewater',humanSides:[0,1]});
  const starter=matchupReport(game).clubs[1].pitcher;
  assert.equal(starter.name,'Raul Serrano');
  assert.equal(starter.pitches.some(p=>p.id==='vulcanChange'),false);
  assert.equal(game.command({type:'changePitcher',side:1,pitcherId:'tides-sidearm'}),true);
  const report=matchupReport(game),relief=report.clubs[1].pitcher;
  assert.equal(relief.name,'Josue Wallace');
  assert.equal(relief.label,'Sidearm');
  assert.equal(relief.hand,'R');
  assert.equal(relief.pitches.length,5);
  assert.equal(relief.pitches.find(p=>p.id==='vulcanChange').mph,80);
  assert.equal(relief.pitches.find(p=>p.id==='slider').mph,83);
  assert.deepEqual(matchupReport(new BaseballGame().restore(game.snapshot())),report);
});

test('lineup replacements change scouting strengths without rewriting the original club roster', () => {
  const game=new BaseballGame({team:'backyard',opponentTeam:'voyageurs',park:'fenway'});
  const original=matchupReport(game),club=getRoster(0,game.options),snapshot=game.snapshot();
  const pete=club.lineup.find(p=>p.name==='Pete Wheeler'),dmitri=club.bench.find(p=>p.name==='Dmitri Petrovich');
  // A persisted ejection replacement is the same input a reconnect receives.
  snapshot.state.lineupChanges[0][pete.id]=dmitri.id;
  snapshot.state.ejections[0].push(pete.id);
  const restored=new BaseballGame().restore(snapshot),before=restored.snapshot(),report=matchupReport(restored);
  const rating=(source,label)=>source.clubs[0].ratings.find(r=>r.label===label).value;
  assert(rating(report,'Speed')<rating(original,'Speed'));
  assert(rating(report,'Glove')<rating(original,'Glove'));
  assert.equal(report.clubs[0].players,20);
  assert.equal(club.lineup.find(p=>p.position==='CF').name,'Pete Wheeler');
  assert.deepEqual(restored.snapshot(),before);
  assert.deepEqual(matchupReport(game),original);
});
