import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { drivesFor } from './public/feed.js';

// Cumulative quarter scores from the NFL game books, New England first.
// Event counts include penalties and kicking plays, and exclude clock markers.
const records = {
  sb36: { home:'NE', away:'STL', events:161, drives:23, neDrives:11, scores:[[0,3],[14,3],[17,3],[20,17]] },
  tuck: { home:'NE', away:'OAK', events:182, drives:28, neDrives:14, scores:[[0,0],[0,7],[3,13],[13,13],[16,13]] },
  sb38: { home:'NE', away:'CAR', events:186, drives:27, neDrives:13, scores:[[0,0],[14,10],[14,10],[32,29]] },
  sb39: { home:'PHI', away:'NE', events:167, drives:26, neDrives:13, scores:[[0,0],[7,7],[14,14],[24,21]] },
  sb49: { home:'SEA', away:'NE', events:158, drives:23, neDrives:12, scores:[[0,0],[14,14],[14,24],[28,24]] },
  sb51: { home:'ATL', away:'NE', events:179, drives:24, neDrives:13, scores:[[0,0],[3,21],[9,28],[28,28],[34,28]] },
  sb53: { home:'LAR', away:'NE', events:164, drives:25, neDrives:13, scores:[[0,0],[3,0],[3,3],[13,3]] }
};

function load(id) {
  return JSON.parse(readFileSync(new URL('./public/classics/' + id + '.json', import.meta.url), 'utf8'));
}

for (const [id, expected] of Object.entries(records)) {
  test(id + ' replays every event in order and matches the score at each intermission', () => {
    const game = load(id);
    const {plays, home, away} = game;
    const neFirst = (h, a) => home.abbr === 'NE' ? [h,a] : [a,h];
    assert.equal(game.id, id);
    assert.equal(game.classic, true);
    assert.equal(game.state, 'post');
    assert.deepEqual([home.abbr,away.abbr], [expected.home,expected.away]);
    assert.deepEqual(neFirst(home.score,away.score), expected.scores.at(-1));
    assert.equal(plays.length, expected.events);
    assert.equal(plays[0].kind, 'kickoff');
    assert.equal(plays[0].clock, '15:00');
    const quarters = [];
    let lastId = 0, lastClock = 900, previous = [0,0];
    for (const p of plays) {
      const where = id + ' play ' + p.id;
      assert.match(p.id, /^\d+$/);
      assert.ok(+p.id > lastId, where);
      lastId = +p.id;
      assert.ok([home.abbr,away.abbr].includes(p.team), where);
      assert.ok(p.text.trim(), where);
      for (const spot of [p.start,p.end]) {
        assert.ok(Number.isFinite(spot) && spot >= 0 && spot <= 100, where);
      }
      assert.match(p.clock, /^\d{1,2}:[0-5]\d$/);
      const [minutes, seconds] = p.clock.split(':').map(Number);
      const clock = minutes * 60 + seconds;
      assert.ok(p.period >= 1 && (p.period === quarters.length || p.period === quarters.length + 1), where);
      assert.ok(clock <= (p.period === quarters.length ? lastClock : 900), where);
      lastClock = clock;
      const score = neFirst(p.homeScore, p.awayScore);
      const changes = score.map((n,i) => n - previous[i]);
      assert.ok(changes.includes(0) && changes.every(n => [0,1,2,3,6].includes(n)), where);
      assert.equal(!!p.td, changes.includes(6), where);
      quarters[p.period - 1] = score;
      previous = score;
    }
    assert.deepEqual(quarters, expected.scores);
  });

  test(id + ' has complete drive navigation and unique, playable bookmarks', () => {
    const game = load(id);
    const drives = drivesFor(game);
    assert.equal(drives.length, expected.drives);
    assert.equal(drives.filter(d => d.team === 'NE').length, expected.neDrives);
    assert.equal(new Set(drives.map(d => d.id)).size, drives.length);
    for (const d of drives) {
      const start = game.plays[d.index];
      assert.equal(d.team, start.kind === 'kickoff' ? start.nextTeam : start.team);
    }
    assert.ok(game.moments.length >= 2);
    const ids = new Set(game.plays.map(p => p.id));
    for (const mark of game.moments) {
      assert.ok(mark.label.trim());
      assert.ok(ids.delete(mark.id), 'Duplicate or missing bookmark ' + mark.id);
    }
  });
}

// Identify events by source ID. Several distinct snaps share the same clock.
function eventReader(id) {
  const byId = new Map(load(id).plays.map(p => [p.id,p]));
  return key => {
    const p = byId.get(String(key));
    assert.ok(p, id + ' is missing play ' + key);
    return p;
  };
}

test('XXXVI keeps the defensive score, nullified return and both 0:07 snaps distinct', () => {
  const p = eventReader('sb36');
  assert.deepEqual([p(1160).kind,p(1160).td,p(1160).homeScore], ['interception',true,6]);
  assert.equal(p(3018).kind, 'penalty');
  assert.ok(!p(3018).turnover && !p(3018).td);
  assert.deepEqual([p(3727).start,p(3727).homeScore,p(3727).awayScore], [17,17,17]);
  assert.equal(p(3884).clock, p(3902).clock);
  assert.deepEqual([p(3902).kind,p(3902).yards,p(3902).good], ['fieldgoal',48,true]);
});

test('Tuck Rule review preserves the possession through the tying kick', () => {
  const p = eventReader('tuck');
  assert.equal(p(3670).kind, 'incomplete');
  assert.ok(!p(3670).turnover);
  assert.equal(p(3670).drive, p(3818).drive);
  assert.deepEqual([p(3818).yards,p(4267).period,p(4267).yards], [45,5,23]);
});

test('XXXVIII includes three conversion attempts and a kickoff-only last drive', () => {
  const p = eventReader('sb38');
  assert.ok(!p(1522).good);
  assert.deepEqual([3323,3685,4015].map(k => !!p(k).twoPoint), [true,true,true]);
  assert.deepEqual([p(3323).awayScore,p(3685).awayScore,p(4015).homeScore], [16,22,29]);
  assert.equal(p(4525).kind, 'kickoff');
  assert.notEqual(p(4525).drive, p(4506).drive);
});

test('XXXIX honors reversed fumbles and the last interception', () => {
  const p = eventReader('sb39');
  assert.ok(!p(101).turnover && !p(1380).turnover);
  assert.equal(p(1498).turnover, true);
  assert.equal(p(4038).kind, 'interception');
});

test('XLIX keeps the goal-line interception despite the post-play flag', () => {
  const p = eventReader('sb49');
  assert.deepEqual([p(4205).kind,p(4205).start,p(4205).turnover], ['interception',99,true]);
  assert.equal(p(4259).team, 'NE');
  assert.notEqual(p(4205).drive, p(4259).drive);
});

test('LI tracks the missed PAT, both conversions and sudden-death ending', () => {
  const p = eventReader('sb51');
  assert.deepEqual([p(2523).homeScore,p(2523).awayScore], [28,3]);
  assert.ok(!p(2820).good);
  assert.ok(p(3534).twoPoint && p(4041).twoPoint);
  assert.deepEqual([p(3534).awayScore,p(4041).awayScore], [20,28]);
  assert.equal(load('sb51').plays.at(-1).id, '4504');
});

test('LIII has just one touchdown and retains the late missed kick', () => {
  const p = eventReader('sb53');
  assert.deepEqual(load('sb53').plays.filter(play => play.td).map(play => play.id), ['3581']);
  assert.deepEqual([p(3556).end,p(3581).start], [98,98]);
  assert.equal(p(3784).kind, 'interception');
  assert.equal(p(4264).kind, 'fieldgoal');
  assert.ok(!p(4264).good);
});

test('charged timeouts on unsuccessful challenges retain the actual snaps', () => {
  assert.equal(eventReader('tuck')(129).kind,'pass');
  assert.equal(eventReader('sb38')(1349).yards,1);
  assert.equal(eventReader('sb51')(3901).yards,23);
});

test('catalog leads with XXXVI, reveals no scores and points to the right games', () => {
  const games=load('catalog');
  assert.deepEqual(games.map(g=>g.id), Object.keys(records));
  for(const entry of games) {
    const g=load(entry.id);
    assert.equal(entry.count,g.plays.length);
    assert.equal(entry.title,g.title);
    assert.equal(entry.opponent.abbr,g.home.abbr==='NE'?g.away.abbr:g.home.abbr);
    assert.equal(entry.opponent.score,undefined);
    assert.ok(g.credit.includes('CC BY 4.0'));
  }
});
