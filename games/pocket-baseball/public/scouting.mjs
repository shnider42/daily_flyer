/** Pregame and paused-match information, derived from the playable catalogs. */
import { PITCHES, PITCHERS } from './engine.mjs?v=0.16.0';
import { TEAM_ROSTERS, clubStyle, getRoster, getLineup } from './rosters.mjs?v=0.16.0';
import { getPark, getWallSegments, fieldRadius, FEET_TO_METRES } from './parks.mjs?v=0.16.0';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const average = (players, key) => players.reduce((sum, player) => sum + player[key], 0) / players.length;
const fastest = Math.max(...TEAM_ROSTERS.flatMap(club => club.lineup.map(player => player.speed)));
const realInterpretations = new Set(['fenway', 'wrigley', 'shea', 'yankee', 'pnc', 'oracle']);

export function matchupReport(game) {
  const clubs = [0, 1].map(side => {
    const club = getRoster(side, game.options), style = clubStyle(club.id), players = getLineup(game.state, side);
    const pitcher = game.getBullpen(side).find(person => person.active) || game.getBullpen(side)[0];
    const profile = PITCHERS[pitcher.profileId] || PITCHERS[pitcher.id] || pitcher;
    const rating = (key, scale) => clamp(Math.round(average(players, key) * scale), 1, 99);
    return {
      id: club.id, name: club.name, abbrev: club.abbrev, style, side,
      description: style.description,
      players: club.lineup.length + club.bench.length + club.pitchers.length,
      ratings: [
        { label: 'Contact', value: rating('contact', 80) },
        { label: 'Power', value: rating('power', 80) },
        { label: 'Speed', value: rating('speed', 99 / fastest) },
        { label: 'Glove', value: rating('fielding', 99) },
      ],
      pitcher: {
        name: pitcher.name, hand: pitcher.throws || 'R', label: profile.label || pitcher.label,
        description: profile.description || pitcher.description,
        pitches: pitcher.pitches.map(id => {
          const pitch = PITCHES[id];
          return { id, label: pitch.label, family: pitch.family || 'Pitch', description: pitch.description || '',
            mph: Math.round(pitcher.velocity?.[id] || pitch.mph) };
        }),
      },
    };
  });
  const park = getPark(game.options.park), walls = getWallSegments(park.id);
  return {
    clubs,
    park: {
      ...park,
      kind: realInterpretations.has(park.id) ? 'Ballpark interpretation' : 'Original ballpark',
      distances: [-Math.PI / 4, 0, Math.PI / 4].map((angle, index) => ({
        label: ['Left field', 'Center field', 'Right field'][index],
        feet: Math.round(fieldRadius(angle, park.id) / FEET_TO_METRES),
      })),
      lowWall: Math.round(Math.min(...walls.map(wall => wall.height)) / FEET_TO_METRES * 10) / 10,
      highWall: Math.round(Math.max(...walls.map(wall => wall.height)) / FEET_TO_METRES * 10) / 10,
    },
  };
}

const node = (tag, className, value) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (value !== undefined) element.textContent = value;
  return element;
};
const heading = (card, club) => {
  const top = node('header', 'scout-card-heading'), mark = node('span', 'scout-club-mark', club.style.mark);
  mark.style.backgroundColor = club.style.cap; mark.style.color = club.style.trim;
  mark.setAttribute('aria-hidden', 'true');
  const title = node('div');
  title.append(node('small', 'scout-eyebrow', club.side ? 'HOME CLUB' : 'VISITING CLUB'), node('h3', '', club.name));
  top.append(mark, title); card.append(top);
};

export function renderMatchupReport(container, section, report) {
  const fragment = document.createDocumentFragment();
  if (section === 'clubs') {
    const grid = node('div', 'scout-clubs');
    for (const club of report.clubs) {
      const card = node('article', 'scout-card'); heading(card, club);
      card.append(node('p', 'scout-description', club.description));
      const ratings = node('dl', 'scout-ratings');
      for (const rating of club.ratings) {
        const row = node('div'), label = node('dt', '', rating.label), value = node('dd');
        const meter = node('meter'); meter.min = 0; meter.max = 99; meter.value = rating.value;
        meter.setAttribute('aria-label', `${club.name} ${rating.label.toLowerCase()}`);
        value.append(meter, node('b', '', rating.value)); row.append(label, value); ratings.append(row);
      }
      card.append(ratings, node('p', 'scout-footnote', `${club.players} players · 9 starters, 3 reserves, 8 pitchers`));
      grid.append(card);
    }
    fragment.append(grid, node('p', 'scout-footnote', 'Ratings summarize each club’s current batting lineup on the game’s 1–99 scale. Individual speed, throwing arm, accuracy and glove work still decide each play.'));
  } else if (section === 'pitches') {
    for (const club of report.clubs) {
      const pitcher = club.pitcher, card = node('article', 'scout-card scout-pitcher');
      card.append(node('p', 'scout-eyebrow', club.name), node('h3', '', pitcher.name),
        node('p', 'scout-pitcher-style', `${pitcher.hand === 'L' ? 'Left' : 'Right'}-handed · ${pitcher.label} · ${pitcher.pitches.length} pitches`),
        node('p', 'scout-description', pitcher.description));
      const list = node('dl', 'scout-pitches');
      for (const pitch of pitcher.pitches) {
        const row = node('div'), title = node('dt');
        title.append(node('b', '', pitch.label), node('span', '', `${pitch.mph} mph`));
        const detail = node('dd'); detail.append(node('small', 'scout-pitch-family', pitch.family), document.createTextNode(pitch.description));
        row.append(title, detail); list.append(row);
      }
      card.append(list); fragment.append(card);
    }
    fragment.append(node('p', 'scout-footnote', 'Arm-side means toward the throwing-arm side; glove-side means the opposite. Movement mirrors for left-handers. Speeds are the pitcher’s base values; execution and fatigue affect the actual delivery. Change starters in setup, or open Rosters & bullpen for the full staff.'));
  } else {
    const park = report.park, card = node('article', 'scout-card scout-park');
    card.append(node('p', 'scout-eyebrow', [park.kind, park.city].filter(Boolean).join(' · ')), node('h3', '', park.label),
      node('p', 'scout-description', park.description));
    const dimensions = node('dl', 'scout-dimensions');
    for (const distance of park.distances) {
      const item = node('div'); item.append(node('dt', '', distance.label), node('dd', '', `${distance.feet} ft`)); dimensions.append(item);
    }
    card.append(dimensions, node('p', 'scout-wall', `Wall height: ${park.lowWall === park.highWall ? park.lowWall : `${park.lowWall}–${park.highWall}`} ft`));
    if (park.character) card.append(node('p', 'scout-description', park.character));
    if (park.landmarks?.length) {
      card.append(node('h4', '', 'AROUND THE PARK'));
      const landmarks = node('ul', 'scout-landmarks'); for (const landmark of park.landmarks) landmarks.append(node('li', '', landmark)); card.append(landmarks);
    }
    card.append(node('p', 'scout-footnote', `${park.dimensionSummary}. Distances and wall heights describe this playable field. Outfield shape, caroms and running room make the same contact play differently here.`));
    fragment.append(card);
  }
  container.replaceChildren(fragment);
}
