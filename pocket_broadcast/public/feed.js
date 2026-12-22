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

const distance = n => Math.abs(n) + (Math.abs(n) === 1 ? ' yard' : ' yards');
const surname = name => name?.replace(/^(?:[A-Z][a-z]?\.)+/, '');
// Keep the source text intact for detailed inspection. Describe the official
// result separately, so a nullified touchdown never reads as a score.
function explain(p, spot) {
  const {kind, yards, team, nextTeam} = p;
  // The description can include an original ruling before the reviewed one.
  const text = p.text.split(/\bREVERSED[. ]+/i).at(-1).trim() || p.text;
  const offense = text.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').trim();
  const actor = surname(offense.match(/([A-Z][a-z]?\.[\w’'.-]+) (?:pass|left|right|up the|scramble|sacked|FUMBLES|kicks|punts|kneels|\d+ yard field goal)/i)?.[1]);
  const target = surname(offense.match(/\bto ([A-Z][a-z]?\.[\w’'.-]+)/)?.[1]?.replace(/\.$/, ''));
  const from = actor || team;
  const at = spot ? spot === '50' ? ' at midfield' : ' at the ' + spot : '';
  const who = nextTeam || '';
  const end = p.onDowns ? ' ' + who + ' takes over on downs.' :
    /extra point is good/i.test(text) && p.td ? ' Extra point good.' : '';
  const gain = !yards ? 'no gain' : (yards < 0 ? 'a loss of ' : '') + distance(yards);
  if (p.penalty || kind === 'penalty') {
    const club = text.match(/penalty on ([A-Z]{2,4})[-, ]/i)?.[1];
    const label = (p.penalty || 'Penalty') + (club ? ' on ' + club : '') + '.';
    if (/touchdown nullified/i.test(text)) return 'Touchdown called back. ' + label;
    if (/intercepted/i.test(text) && /no play/i.test(text)) return 'Interception called back. ' + label;
    return label + (who && at ? ' ' + who + ' ball' + at + '.' : '');
  }
  if (/fumbles?\b/i.test(text)) return from + ' fumbles.' + (who ? ' ' + who + ' has the ball' + at + '.' : '');
  if (kind === 'interception') return from + ' is intercepted.' + (who ? ' ' + who + ' takes over' + at + '.' : '');
  if (kind === 'incomplete') return from + ' throws incomplete' + (target ? ' to ' + target : '') + '.' + end;
  if (kind === 'sack') return from + ' is sacked for ' + gain + '.' + end;
  if (kind === 'pass' || kind === 'run') {
    const lateral = surname(offense.match(/\bLateral to ([A-Z][a-z]?\.[\w’'.-]+)/i)?.[1]);
    if (kind === 'pass' && target && lateral) {
      return from + ' finds ' + target + ', who laterals to ' + lateral + ' for ' + gain + ' in all.' + end;
    }
    const action = kind === 'pass' ? target ? ' finds ' + target : ' completes a pass' :
      /kneels/i.test(text) ? ' kneels' : /scrambles/i.test(text) ? ' scrambles' : ' runs';
    return from + action + ' for ' + gain + (p.td ? ' and a touchdown.' : '.') + end;
  }
  if (kind === 'fieldgoal' && yards) {
    if (!p.good && /no good, short/i.test(text)) return from + '’s ' + yards + '-yard kick falls short.';
    return from + (p.good ? ' makes' : ' misses') + ' a ' + yards + '-yard field goal.';
  }
  if (kind === 'punt' || kind === 'kickoff') {
    const event = /touchback/i.test(text) ? 'Touchback.' : kind === 'punt' ? from + ' punts.' : from + ' kicks off.';
    return event + (who && at ? ' ' + who + ' starts' + at + '.' : '');
  }
  return text;
}

// Derive offsets after sorting and deduplication. A drive belongs to the
// receiving team even when its first (or only) event is the other team's kick.
export function drivesFor(game) {
  const drives = [];
  for (const [index, play] of game.plays.entries()) {
    const id = String(play.drive ?? '');
    const prev = drives.at(-1);
    const owner = play.kind === 'kickoff' ? play.nextTeam || play.team : play.team;
    const continuation = id ? prev?.id === id : play.kind !== 'kickoff' && prev?.team === owner;
    if (continuation && prev) {
      prev.count++;
      continue;
    }
    const source = game.driveStarts?.[id];
    drives.push({
      id: id || 'start-' + index, team: source?.team || owner,
      period: source?.period || play.period, clock: source?.clock || play.clock,
      index, count: 1
    });
  }
  return drives;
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
  const starts = new Map();
  for (const d of [...(drives.previous || []), drives.current]) {
    const drive = String(d?.id ?? '');
    if (drive) {
      const old = starts.get(drive);
      starts.set(drive, {
        team: teams.get(String(d.team?.id))?.abbr || d.team?.abbreviation || old?.team,
        period: number(d.start?.period?.number, old?.period),
        clock: d.start?.clock?.displayValue || old?.clock
      });
    }
    for (const p of d?.plays || []) {
      const type = p.type?.text || '';
      const text = String(p.text || type).trim();
      if (!p.id || /timeout|warning|end (of )?(period|half|game|quarter)|start (of )?(period|half|quarter)|coin toss|two.minute|official review|administrative/i.test(type)) continue;
      const a = p.start || {}, b = p.end || {};
      const team = teams.get(String(a.team?.id ?? d.team?.id));
      if (!team) continue;
      const accepted = p.penalty?.status?.slug === 'accepted';
      const rawKind = classify(type, text);
      // A spot foul can move a positive rush backwards. Show enforcement
      // rather than drawing the runner carrying the ball the wrong way.
      const kind = accepted && !p.scoringPlay && !p.isTurnover &&
        ['run', 'pass', 'sack', 'incomplete'].includes(rawKind) ? 'penalty' : rawKind;
      const scoring = !!p.scoringPlay && kind !== 'penalty';
      const td = scoring && (p.scoringType?.name === 'touchdown' || /touchdown/i.test(type));
      const turnover = kind !== 'penalty' && (!!p.isTurnover || kind === 'interception' || /fumble recovery \(opponent\)/i.test(type));
      const start = sideOfField(a, team, kind === 'kickoff' ? 35 : 50);
      const end = td ? (turnover || ['punt','kickoff'].includes(kind) ? 0 : 100)
        : sideOfField(b, team, start + number(p.statYardage));
      const kick = ['punt','kickoff','fieldgoal','extra'].includes(kind);
      const yards = kick ? number(text.match(/(?:punts |kicks )?(\d+) (?:yard field goal|yards (?:from|to))/i)?.[1], number(p.statYardage)) : end - start;
      const id = String(p.id);
      const nextTeam = teams.get(String(b.team?.id))?.abbr || '';
      const snap = {
        id, seq: number(p.sequenceNumber, number(id)), drive, team: team.abbr,
        kind, start, end, down: number(a.down), distance: number(a.distance), yards,
        side: text.match(/\b(left|middle|right)\b/i)?.[1].toLowerCase() || 'middle',
        td, good: scoring || /extra point good/i.test(type), scoring, turnover,
        period: number(p.period?.number), clock: p.clock?.displayValue || '', text,
        before: a.downDistanceText || '', after: b.downDistanceText || '',
        nextTeam, penalty: accepted ? p.penalty.type?.text || 'Penalty' : '',
        onDowns: !!nextTeam && nextTeam !== team.abbr && number(a.down) === 4 &&
          !kick && !scoring && !turnover && kind !== 'penalty',
        homeScore: number(p.homeScore, null), awayScore: number(p.awayScore, null),
        yac: number(p.yardsAfterCatch, null), wallclock: p.wallclock || ''
      };
      snap.summary = explain(snap, b.possessionText);
      if (/\bREVERSED\./i.test(text)) snap.summary = 'After review, ' + snap.summary;
      snaps.set(id, snap);
    }
  }
  const plays = [...snaps.values()].sort((a,b) => a.seq - b.seq);
  for (const [i, p] of plays.entries()) {
    p.homeScore ??= plays[i - 1]?.homeScore ?? 0;
    p.awayScore ??= plays[i - 1]?.awayScore ?? 0;
  }
  return {
    id: String(match.id), date: match.date || '', home, away, period: number(status.period), clock: status.displayClock || '',
    state: status.type?.state || 'pre', status: status.type?.shortDetail || status.type?.description || '',
    plays, driveStarts: Object.fromEntries(starts)
  };
}
