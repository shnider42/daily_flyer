import assert from 'node:assert/strict';
import test from 'node:test';
import { normalize } from './public/feed.js';

function summary(...plays) {
  const competitors = [
    { homeAway: 'home', score: '14', team: { id: '12', abbreviation: 'KC' } },
    { homeAway: 'away', score: '13', team: { id: '17', abbreviation: 'NE' } }
  ];
  const drive = { id: '1', team: { id: '17' }, plays };
  return {
    header: { competitions: [{ id: '1', competitors, status: {
      period: 3, displayClock: '13:03', type: { state: 'in', shortDetail: '13:03 - 3rd' }
    }}] },
    drives: { previous: [drive], current: drive }
  };
}

test('sorts numerical sequence numbers, keeps latest correction, ignores breaks', () => {
  const game = summary(
    { id: 'b', sequenceNumber: '10', type: { text: 'Pass Incompletion' } },
    { id: 'a', sequenceNumber: '9', type: { text: 'Rush' } },
    { id: 'c', sequenceNumber: '11', type: { text: 'Official Timeout' } }
  );
  game.drives.current = { ...game.drives.current, plays: [
    { id: 'b', sequenceNumber: '10', type: { text: 'Pass Reception' }, text: 'Corrected' }
  ] };
  const result = normalize(game);
  assert.deepEqual(result.plays.map(p => p.kind), ['run', 'pass']);
  assert.equal(result.away.score, 13);
  assert.equal(result.plays.at(-1).text, 'Corrected');
});

test('uses scrimmage and post-return spots, not the return yards', () => {
  const [p] = normalize(summary({
    id: '1', type: { text: 'Punt' }, text: 'Punter punts 57 yards to end zone, touchback.',
    start: { possessionText: 'NE 43', yardsToEndzone: 43 },
    end: { team: { id: '12' }, yardsToEndzone: 80 }, statYardage: 0
  })).plays;
  assert.deepEqual([p.team, p.start, p.end, p.yards], ['NE',43,80,57]);
});

test('nullified plays only move the ball by the enforced penalty', () => {
  const [p] = normalize(summary({
    id: '1', type: { text: 'Penalty' }, text: 'INTERCEPTED. PENALTY, No Play.',
    start: { possessionText: 'NE 22' }, end: { possessionText: 'NE 27' }, statYardage: 11
  })).plays;
  assert.deepEqual([p.kind, p.turnover, p.yards, p.td], ['penalty', false, 5, false]);
});

test('touchdowns with bundled extra points are a single play', () => {
  const [p] = normalize(summary({
    id: '1', type: { text: 'Passing Touchdown' }, text: 'Pass deep left for touchdown. Extra point good.',
    awayScore: 7, start: { possessionText: 'KC 49' }, scoringPlay: true
  })).plays;
  assert.deepEqual([p.kind, p.side, p.end, p.awayScore, p.yards, p.td], ['pass','left',100,7,49,true]);
});

test('empty pregame drives are valid, missing competitors are not', () => {
  const data = summary();
  delete data.drives;
  assert.deepEqual(normalize(data).plays, []);
  assert.throws(() => normalize({}), /Missing team/);
});

test('post-play banner changes sides after a return', () => {
  const [p] = normalize(summary({
    id: '27', type: { text: 'Punt' }, start: { possessionText: 'NE 30' },
    end: { team: { id: '12' }, possessionText: 'KC 28', downDistanceText: '1st & 10 at KC 28' }
  })).plays;
  assert.deepEqual([p.team,p.nextTeam,p.after], ['NE','KC','1st & 10 at KC 28']);
});

test('a counted run with an accepted spot foul shows the enforcement, not a backwards run', () => {
  const [p] = normalize(summary({
    id:'100', type:{text:'Rush'}, text:'R.Runner left end for 14 yards. PENALTY on NE-A.Blocker, Holding, 10 yards.',
    start:{possessionText:'NE 39'}, end:{team:{id:'17'}, possessionText:'NE 31'},
    penalty:{type:{text:'Holding'}, status:{slug:'accepted'}}
  })).plays;
  assert.equal(p.kind, 'penalty');
  assert.equal(p.yards, -8);
  assert.match(p.summary, /Holding on NE/);
});

test('a fourth down incompletion keeps its animation and explains the change of possession', () => {
  const [p] = normalize(summary({
    id:'101', type:{text:'Pass Incompletion'}, text:'A.Passer pass incomplete to B.Target.',
    start:{down:4,team:{id:'12'},possessionText:'NE 37'}, end:{team:{id:'17'},possessionText:'NE 37'}
  })).plays;
  assert.equal(p.kind, 'incomplete');
  assert.equal(p.onDowns, true);
  assert.equal(p.summary, 'Passer throws incomplete to Target. NE takes over on downs.');
});

test('pass summary removes clutter and recognizes a bundled PAT', () => {
  const [p] = normalize(summary({
    id:'102', type:{text:'Passing Touchdown'}, scoringPlay:true, start:{possessionText:'KC 49'},
    text:'(Shotgun) A.Passer pass short left to B.Target for 49 yards, TOUCHDOWN. C.Kicker extra point is GOOD.'
  })).plays;
  assert.equal(p.summary, 'Passer finds Target for 49 yards and a touchdown. Extra point good.');
  assert.match(p.text,/Shotgun/);
});

test('a nullified touchdown is explained and never scores', () => {
  const [p] = normalize(summary({
    id:'103', type:{text:'Pass Reception'}, text:'TOUCHDOWN NULLIFIED by penalty. PENALTY on NE-T.Receiver, Pass Interference, No Play.',
    start:{possessionText:'KC 4'}, end:{possessionText:'KC 14'}, scoringPlay:true, penalty:{type:{text:'Pass interference'},status:{slug:'accepted'}}
  })).plays;
  assert.equal(p.td,false);
  assert.equal(p.scoring,false);
  assert.match(p.summary,/Touchdown called back/);
});
