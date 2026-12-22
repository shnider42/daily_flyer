import assert from 'node:assert/strict';
import test from 'node:test';
import { normalize, drivesFor } from './public/feed.js';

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

test('drive offsets use unique playable events and the drive owner, not the kicker', () => {
  const data = summary();
  const kickoff = {
    id:'100', type:{text:'Kickoff'}, period:{number:1}, clock:{displayValue:'15:00'},
    start:{team:{id:'17'}}, end:{team:{id:'12'}}
  };
  const first = {id:'1',team:{id:'12'},plays:[kickoff,{id:'101',type:{text:'Punt'}}]};
  const second = {
    id:'2',team:{id:'17'},start:{period:{number:1},clock:{displayValue:'13:38'}},
    plays:[{id:'102',type:{text:'Official Timeout'}},{id:'103',type:{text:'Rush'}}]
  };
  data.drives = {previous:[second, first], current:{...second, start:undefined}};
  const g = normalize(data);
  assert.deepEqual(drivesFor(g),[
    {id:'1',team:'KC',period:1,clock:'15:00',index:0,count:2},
    {id:'2',team:'NE',period:1,clock:'13:38',index:2,count:1}
  ]);
  assert.equal(g.plays[0].team, 'NE');
});

test('legacy replays include a kickoff-only drive before halftime and a drive spanning quarters', () => {
  const game = {plays:[
    {drive:'11',kind:'kickoff',team:'NE',nextTeam:'KC',period:2,clock:'0:02'},
    {drive:'12',kind:'kickoff',team:'KC',nextTeam:'NE',period:3,clock:'15:00'},
    {drive:'12',kind:'run', team:'NE',period:4,clock:'15:00'}
  ]};
  assert.deepEqual(drivesFor(game),[
    {id:'11',team:'KC',period:2,clock:'0:02',index:0,count:1},
    {id:'12',team:'NE',period:3,clock:'15:00',index:1,count:2}
  ]);
  assert.deepEqual(drivesFor({plays:[]}),[]);
});

test('missing scores inherit the last recorded score in chronological order', () => {
  const g = normalize(summary(
    {id:'30',type:{text:'Kickoff'}},
    {id:'20',type:{text:'Field Goal Good'},homeScore:3,awayScore:7},
    {id:'10',type:{text:'Rush'}}
  ));
  assert.deepEqual(g.plays.map(p=>[p.homeScore,p.awayScore]),[[0,0],[3,7],[3,7]]);
});

test('closing snaps distinguish a lateral and a kick that fell short', () => {
  const g = normalize(summary(
    {id:'10',type:{text:'Pass Reception'},text:'A.Passer pass to B.Target for 1 yard. Lateral to C.Runner for 10 yards.',
     start:{possessionText:'KC 20'},end:{possessionText:'KC 9'}},
    {id:'20',type:{text:'Field Goal Missed'},text:'D.Kicker 68 yard field goal is No Good, Short.'}
  ));
  assert.equal(g.plays[0].summary,'Passer finds Target, who laterals to Runner for 11 yards in all.');
  assert.equal(g.plays[1].summary,'Kicker’s 68-yard kick falls short.');
});

test('an overturned fumble uses the final incomplete ruling in the recap', () => {
  const p = normalize(summary({
    id:'182',type:{text:'Pass Incompletion'},
    text:'A.Smith sacked and FUMBLES. The play was REVERSED. A.Smith pass incomplete short right to B.Gray.'
  })).plays[0];
  assert.equal(p.kind,'incomplete');
  assert.equal(p.summary,'After review, Smith throws incomplete to Gray.');
});
