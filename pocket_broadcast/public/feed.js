// Turn an ESPN game summary into a chronological list of unique snaps.
// Both spots point toward the original offense's opponent, even after a return.
const clamp = n => Math.max(0, Math.min(100, n));
const number = (value, fallback = 0) => value != null && Number.isFinite(+value) ? +value : fallback;

function sideOfField(s, offense, fallback) {
  // Possession text is more reliable than yardsToEndzone on punts.
  const spot = (s.possessionText || s.downDistanceText || '').match(/(?:^|at )([A-Z]{2,4}) (\d{1,2})$/);
  if (spot) return clamp(spot[1] === offense.abbr ? +spot[2] : 100 - spot[2]);
  if (s.possessionText === '50') return 50;
  const yardsLeft = number(s.yardsToEndzone, null);
  if (yardsLeft == null) return clamp(fallback);
  return clamp(s.team?.id && String(s.team.id) !== offense.id ? yardsLeft : 100 - yardsLeft);
}

function classify(type, text) {
  if (/penalty/i.test(type) || /no play|touchdown nullified/i.test(text)) return 'penalty';
  if (/kickoff|kick off/i.test(type)) return 'kickoff';
  if (/punt/i.test(type)) return 'punt';
  if (/field goal/i.test(type)) return 'fieldgoal';
  if (/extra point|point after/i.test(type)) return 'extra';
  if (/intercept/i.test(type)) return 'interception';
  if (/sack/i.test(type)) return 'sack';
  if (/incomplet/i.test(type)) return 'incomplete';
  if (/pass/i.test(type)) return 'pass';
  if (/rush|run|kneel|scramble/i.test(type)) return 'run';
  return 'other';
}

export function normalize(summary) {
  const match = summary?.header?.competitions?.[0];
  function competitor(side) {
    const c = match?.competitors?.find(t => t.homeAway === side);
    const t = c?.team;
    if (!t?.abbreviation || !t.id) throw new Error('Missing team in game summary');
    return {
      id: String(t.id), abbr: t.abbreviation, name: t.name || t.abbreviation,
      score: number(c.score), color: '#' + (/^[a-f0-9]{6}$/i.test(t.color) ? t.color : '334155')
    };
  }
  const home = competitor('home'), away = competitor('away');
  const teams = new Map([[home.id, home], [away.id, away]]);
  const status = match.status || {};
  const drives = summary.drives || {};
  const snaps = new Map();
  for (const d of [...(drives.previous || []), drives.current]) {
    for (const p of d?.plays || []) {
      const type = p.type?.text || '';
      const text = String(p.text || type).trim();
      if (!p.id || /timeout|warning|end (of )?(period|half|game|quarter)|start (of )?(period|half|quarter)|coin toss|two.minute|official review|administrative/i.test(type)) continue;
      const a = p.start || {}, b = p.end || {};
      const team = teams.get(String(a.team?.id ?? d.team?.id));
      if (!team) continue;
      const kind = classify(type, text);
      const scoring = !!p.scoringPlay && kind !== 'penalty';
      const td = scoring && (p.scoringType?.name === 'touchdown' || /touchdown/i.test(type));
      const turnover = kind !== 'penalty' && (!!p.isTurnover || kind === 'interception' || /fumble recovery \(opponent\)/i.test(type));
      const start = sideOfField(a, team, kind === 'kickoff' ? 35 : 50);
      const end = td ? (turnover || ['punt','kickoff'].includes(kind) ? 0 : 100)
        : sideOfField(b, team, start + number(p.statYardage));
      const kick = ['punt','kickoff','fieldgoal','extra'].includes(kind);
      const yards = kick ? number(text.match(/(?:punts |kicks )?(\d+) (?:yard field goal|yards (?:from|to))/i)?.[1], number(p.statYardage)) : end - start;
      const id = String(p.id);
      snaps.set(id, {
        id, seq: number(p.sequenceNumber, number(id)), drive: String(d.id ?? ''), team: team.abbr,
        kind, start, end, down: number(a.down), distance: number(a.distance), yards,
        side: text.match(/\b(left|middle|right)\b/i)?.[1].toLowerCase() || 'middle',
        td, good: scoring || /extra point good/i.test(type), scoring, turnover,
        period: number(p.period?.number), clock: p.clock?.displayValue || '', text,
        before: a.downDistanceText || '', after: b.downDistanceText || '',
        nextTeam: teams.get(String(b.team?.id))?.abbr || '',
        homeScore: number(p.homeScore), awayScore: number(p.awayScore),
        yac: number(p.yardsAfterCatch, null), wallclock: p.wallclock || ''
      });
    }
  }
  return {
    id: String(match.id), home, away, period: number(status.period), clock: status.displayClock || '',
    state: status.type?.state || 'pre', status: status.type?.shortDetail || status.type?.description || '',
    plays: [...snaps.values()].sort((a,b) => a.seq - b.seq)
  };
}
