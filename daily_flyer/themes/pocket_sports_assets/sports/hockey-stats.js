// Keep the detailed shift ledger in the authority. Send a scorer in goal
// events and the full scorecard once, at the final whistle.
export function createScorecard(g) {
  const ledger = {
    rows: [0,1].map(() => Array.from({length:20},()=>({
      seconds:0, shifts:0, goals:0, assists:0, attempts:0, hits:0, saves:0,
    }))),
    recent: [], goals: [],
  };
  Object.defineProperty(g,"ledger",{value:ledger});
}
export function recordTouch(g,p) {
  if (!p || p.rosterIndex == null || !g.ledger) return;
  const list = g.ledger.recent;
  if (list[0]?.side !== p.side) list.length = 0;
  if (list[0]?.index !== p.rosterIndex) {
    list.unshift({side:p.side,index:p.rosterIndex,name:p.name});
    if (list.length>4) list.pop();
  }
}
export function trackShifts(g,dt) {
  if (!g.ledger || g.phase !== "play") return;
  for (const p of g.players) {
    if (p.offIce || p.retired || p.rosterIndex == null) continue;
    const row = g.ledger.rows[p.side][p.rosterIndex];
    if (!row.seconds || p.freshShift) row.shifts++;
    p.freshShift = false;
    row.seconds += dt;
  }
  recordTouch(g,g.owner);
}
export function addStat(g,p,key) {
  const row = g.ledger?.rows[p?.side]?.[p?.rosterIndex];
  if (row) row[key]++;
}
export function recordGoal(g,side) {
  const ledger = g.ledger;
  const [scorer,...earlier] = ledger.recent;
  const credited = scorer?.side === side;
  const helpers = [];
  if (credited) {
    ledger.rows[side][scorer.index].goals++;
    for (const entry of earlier) {
      if (entry.index === scorer.index || helpers.includes(entry.index)) continue;
      ledger.rows[side][entry.index].assists++;
      helpers.push(entry.index);
      if (helpers.length === 2) break;
    }
  }
  const goal = {side,period:g.period,clock:Math.ceil(g.remaining),name:credited ? scorer.name : "Own goal",helpers};
  ledger.goals.push(goal);
  if (ledger.goals.length > 64) ledger.goals.shift();
  ledger.recent.length = 0;
  return goal.name;
}
