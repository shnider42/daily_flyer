// A theme belongs to every package that fits. Reference the canonical project
// ID, even when a package highlights just one of its modes or launch links.
export const PACKAGES = [
  {
    id: 'motors', name: 'Race & Garage',
    description: 'Race a circuit, take a dirt trail or get to know the cars in your garage.',
    ids: [
      'pocket-racing', 'c4-cup', 'total-chaos', 'pocket-atv', 'northline',
      'garage', 'nissan-z-daily', 'last-exit',
    ],
  },
  {
    id: 'sports', name: 'Game Day',
    description: 'Play a match, run a practice or watch the Patriots drive downfield.',
    ids: [
      'pocket-baseball', 'gridiron', 'pocket-golf', 'hockey', 'soccer',
      'pocket-basketball', 'pocket-indoor-football', 'sunday-broadcast',
      'volleyball', 'pocket-boxing', 'corner-pocket', 'shenanigans-golf',
      'pocket-broadcast', 'throwscope', 'roster-radar', 'huddle', 'huddle-soccer',
    ],
  },
  {
    id: 'stories', name: 'Worlds & Quests',
    description: 'Hire a starship crew, hunt for island treasure or follow a branching campaign.',
    ids: [
      'farwake', 'suncoast', 'saltbound', 'gravebloom', 'farwake-lost-expeditions',
      'skyward', 'the-long-reckoning', 'breach', 'rising-earth', 'last-exit', 'rift-city',
    ],
  },
  {
    id: 'forecasts', name: 'Forecast Lab',
    description: 'Check predictions against real results or test how a different hand might play.',
    ids: ['weather-lab', 'stock-lab', 'duelist-lab', 'magic-quadratic', 'plant-plot'],
  },
  {
    id: 'online', name: 'Online Multiplayer',
    description: 'Race friends, challenge a rival or share a world in an online room.',
    ids: [
      'pocket-racing', 'total-chaos', 'c4-cup', 'pocket-atv', 'pocket-indoor-football',
      'gridiron', 'pocket-baseball', 'sunday-broadcast', 'hockey', 'soccer', 'volleyball',
      'corner-pocket', 'northline', 'tight-lines', 'farwake', 'skyward', 'skybreak',
      'breach', 'chalk', 'suncoast', 'gravebloom', 'riftline', 'allston-christmas',
      'midnight-wire', 'night-transfer', 'lockstep', 'the-long-reckoning',
    ],
  },
  {
    id: 'coop', name: 'Co-op Missions',
    description: 'Split up the clues, fly a shared aircraft or take a squad into battle.',
    ids: [
      'chalk', 'suncoast', 'skyward', 'gravebloom', 'breach', 'midnight-wire',
      'saltbound', 'night-transfer', 'lockstep', 'claim-denied', 'dsl', 'the-long-reckoning',
    ],
  },
  {
    id: 'football', name: 'Football & Fantasy',
    description: 'Call plays, watch a Patriots classic or check the waiver wire.',
    ids: ['gridiron', 'pocket-indoor-football', 'sunday-broadcast', 'pocket-broadcast',
      'huddle', 'roster-radar', 'soph-slump', 'total-chaos'],
  },
  {
    id: 'daily', name: 'Daily Editions',
    description: 'Read a field briefing or explore a different piece of history every day.',
    ids: ['irish-today', 'nissan-z-daily', 'birthday', 'galaxy-granite', 'hll-daily', 'passages-daily'],
  },
  {
    id: 'local', name: 'Couch Play',
    description: 'Pass the device, share a keyboard or grab two controllers for a local match.',
    ids: ['pocket-indoor-football', 'pocket-golf', 'volleyball', 'corner-pocket', 'pocket-boxing'],
  },
  {
    id: 'coverage', name: 'Scores & Replays',
    description: 'Replay a game, check standings, scout the waiver wire or compare player stats.',
    ids: ['pocket-broadcast', 'huddle', 'huddle-soccer', 'roster-radar', 'soph-slump', 'rlcs', 'throwscope'],
  },
  {
    id: 'action', name: 'Action Sports',
    description: 'Link tricks at the skate park, draft a cycling pack or chase a downhill time.',
    ids: [
      'pocket-skate', 'pocket-downhill', 'pocket-pow', 'pocket-wingsuit',
      'pocket-atv', 'pocket-peloton', 'total-chaos',
    ],
  },
  {
    id: 'flight', name: 'Flight & Space',
    description: 'Fly with a crew, skim the terrain or explore a distant station.',
    ids: ['skyward', 'farwake', 'riftburn', 'pocket-wingsuit', 'farwake-lost-expeditions', 'hollow-reach'],
  },
  {
    id: 'squads', name: 'Tactical Action',
    description: 'Lead a squad through missions, defend a base or practice at the range.',
    ids: [
      'chalk', 'breach', 'the-long-reckoning', 'iron-cathedral', 'claim-denied',
      'skybreak', 'riftline', 'downsight', 'dsl', 'hll-daily',
    ],
  },
  {
    id: 'strategy', name: 'Strategy Table',
    description: 'Plan a campaign, negotiate a treaty or decide when to harvest the grapes.',
    ids: ['dsl', 'midnight-wire', 'vineyard', 'empires', 'iron-cathedral', 'magic-duel', 'magic-quadratic'],
  },
  {
    id: 'mysteries', name: 'Mystery & Horror',
    description: 'Find a way out of a locked room, piece together clues or survive a zombie siege.',
    ids: [
      'further-in', 'lockstep', 'night-transfer', 'low-water', 'farwake-lost-expeditions',
      'hollow-reach', 'breach', 'claim-denied',
    ],
  },
  {
    id: 'arcade', name: 'Arcade Break',
    description: 'Try a quick round of trivia, chase a high score or cause a little trouble.',
    ids: [
      'ball-knowledge', 'kirby-no', 'you-are-traffic', 'allston-christmas',
      'battlezone', 'arcade-classics', 'pocket-boxing', 'pocket-indoor-football',
    ],
  },
  {
    id: 'outdoors', name: 'Pets & Outdoors',
    description: 'Raise a creature, go fishing, tend a garden or plan a day on the trails.',
    ids: [
      'dewdrop-garden', 'pocket-grove', 'kirby-no', 'tight-lines', 'plant-plot',
      'trailmark', 'weather-lab', 'relay-fieldguide',
    ],
  },
  {
    id: 'boston', name: 'Boston Streets',
    description: 'Cruise Cambridge, dodge your own traffic or move a couch down Storrow Drive.',
    ids: ['last-exit', 'allston-christmas', 'you-are-traffic'],
  },
  {
    id: 'cards', name: 'Cards & Decks',
    description: 'Play a duel, test a Commander deck or review your Rogue Duelist picks.',
    ids: ['magic-duel', 'magic-quadratic', 'magic-catch-up', 'duelist-lab'],
  },
  {
    id: 'guides', name: 'Player Guides',
    description: 'Catch up on patches, tournament rosters and card formats between sessions.',
    ids: ['infierno', 'hll-daily', 'rlcs', 'magic-catch-up', 'duelist-lab', 'magic-quadratic'],
  },
  {
    id: 'music', name: 'Music Room',
    description: 'Trace album credits, find a show, care for a guitar or run the party queue.',
    ids: ['sleeve-notes', 'afterglow', 'loudsource', 'first-riff', 'instrument-journey'],
  },
  {
    id: 'planning', name: 'Work & Money',
    description: 'Organize tasks, follow up on interviews, plan bills or try a paper portfolio.',
    ids: [
      'dayboard', 'moneyboard', 'next-chapter', 'mayhem-managed', 'stock-lab',
      'plant-plot', 'scrum-daily', 'first-riff',
    ],
  },
  {
    id: 'people', name: 'People & Care',
    description: 'Check in with family, remember birthdays or work with a mentor.',
    ids: ['herewith', 'birthday', 'passages-daily', 'mypassages', 'lmw', 'next-chapter'],
  },
  {
    id: 'reading', name: 'Reading Room',
    description: 'Settle into a novel or read about Irish history, music, cars and home projects.',
    ids: [
      'when-ants-stare', 'irish-today', 'nissan-z-daily', 'galaxy-granite',
      'sleeve-notes', 'farwake-lost-expeditions', 'birthday',
    ],
  },
];

// Editorial scope picks based on the catalog and release notes. Look for a
// substantial campaign, progression across sessions, or unusually broad
// simulation and mode choices. This does not change weekly feature weights.
export const DEEP_GAMES = [
  'farwake', 'skyward', 'suncoast', 'saltbound', 'chalk', 'dsl', 'breach',
  'pocket-racing', 'total-chaos', 'pocket-atv', 'northline', 'pocket-downhill',
  'pocket-skate', 'pocket-golf', 'pocket-baseball', 'gridiron', 'hockey',
  'dewdrop-garden', 'tight-lines', 'downsight',
];

// Explicitly identified as prototypes, early builds or pilots in the listing
// or release history. Newness or a low feature weight alone is insufficient.
export const PROTOTYPES = [
  'rift-city', 'rising-earth', 'arcade-classics', 'the-long-reckoning', 'pocket-boxing',
  'throwscope', 'magic-quadratic', 'relay-fieldguide', 'trailmark', 'lmw', 'scrum-daily',
];

export const packSections=[
  ['Play together',['online','coop','local','strategy']],
  ['Sports & racing',['motors','sports','action','football','coverage']],
  ['Adventure & arcade',['stories','flight','squads','mysteries','arcade','boston']],
  ['Guides & discovery',['forecasts','guides','cards','outdoors','reading','daily']],
  ['Life & work',['planning','people','music']]
];

export const DEPTH_LABELS = {deep:'In-depth games',early:'Early builds'};
export const packagesFor = id => PACKAGES.filter(pack=>pack.ids.includes(id));
export const depthFor = id => DEEP_GAMES.includes(id)?'deep':PROTOTYPES.includes(id)?'early':'';

export function validatePackages(catalog) {
  const projects=new Map(catalog.map(p=>[p.id,p]));
  const names=new Set(), ids=new Set(), covered=new Set();
  for (const pack of PACKAGES) {
    if (!/^[a-z0-9-]+$/.test(pack.id)||ids.has(pack.id)||!pack.name||names.has(pack.name)||
        !pack.description||!pack.ids.length||new Set(pack.ids).size!==pack.ids.length)
      throw new Error('Invalid or duplicate package: '+pack.id);
    ids.add(pack.id);
    names.add(pack.name);
    for (const id of pack.ids) {
      if (!projects.has(id)) throw new Error('Missing project in '+pack.id+': '+id);
      covered.add(id);
    }
  }
  const gallery=packSections.flatMap(([,group])=>group);
  if (gallery.length!==ids.size||new Set(gallery).size!==ids.size||gallery.some(id=>!ids.has(id)))
    throw new Error('Include every package exactly once in the gallery');
  for (const id of projects.keys()) if(!covered.has(id)) throw new Error('Assign a package to '+id);
  const marked=[...DEEP_GAMES,...PROTOTYPES];
  if(new Set(marked).size!==marked.length||marked.some(id=>!projects.has(id))||
    DEEP_GAMES.some(id=>projects.get(id).type!=='games'))throw new Error('Invalid scope selection');
  return catalog;
}
