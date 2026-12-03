/**
 * Rising Earth — save format and deterministic RPG progression.
 * All public operations are pure. dispatchEvent / spendSkill return a NEW state.
 * The rendering/input adapter owns HP, ki, combat, persistence and the clock.
 */

import {normalizeSideStories,getSideStories,getSideStoryBonuses,dispatchSideStoryEvent} from './side-stories.mjs';
export {SIDE_OBJECTS,SIDE_JOBS,WORKSHOP_UPGRADES,normalizeSideStories,getSideStories,getSideStoryObjective,getNpcJobs,getWorkshopUpgrades,getSideStoryUnlocks} from './side-stories.mjs';

export const SAVE_VERSION = 2;
export const SAVE_KEY = 'dfe:rising-earth:save:v2';
export const MAX_LEVEL = 50;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const number = (v, fallback = 0, lo = 0, hi = 1e7) => Number.isFinite(Number(v)) && v !== null && v !== '' ? clamp(Number(v), lo, hi) : fallback;
const integer = (v, fallback = 0, lo = 0, hi = 1e7) => Math.floor(number(v, fallback, lo, hi));
const object = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const uniqueStrings = (v, limit = 300) => [...new Set(Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.length > 0 && x.length < 120) : [])].slice(0, limit);
const safeName = v => String(v || 'Akira').replace(/[<>&\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) || 'Akira';
const skillKeys = ['body', 'ki', 'spirit'];
const killKinds = ['dummy', 'saibaman', 'piccolo', 'raditz', 'scout'];
const talkIds = ['roshi', 'piccolo', 'capsule', 'bulma', 'dende', 'elder', 'kingkai', 'krillin'];
const worlds = ['earth', 'namek', 'kaio'];

export const WORLD_DESTINATIONS = Object.freeze([
  {id: 'earth', name: 'Earth', subtitle: 'The beginning of everything', description: 'Coastal paths, mountain forests and the quiet before the Saiyan storm.', requirement: 'Available', spawn: {x: 10, z: 60}},
  {id: 'kaio', name: "King Kai’s World", subtitle: 'Small world. Immense gravity.', description: 'A tranquil training ground above the clouds. Refine your body, ki and spirit.', requirement: 'Reach level 4 or complete Piccolo’s trial', spawn: {x: 0, z: 20}},
  {id: 'namek', name: 'Namek', subtitle: 'Beneath an alien sky', description: 'Explore blue-grass islands, protect a village and find its scattered Dragon Balls.', requirement: 'Defeat Raditz on Earth', spawn: {x: 0, z: 65}},
]);

export const QUESTS = Object.freeze([
  {id: 'first-lesson', title: 'A place to begin', chapter: 'Turtle School', description: 'A quiet coast. An old master. Every great fighter starts somewhere.', objective: 'Speak with Master Roshi by Kame House.', kind: 'talk', npc: 'roshi', count: 1, world: 'earth', x: 0, z: 42, xp: 30, zeny: 0},
  {id: 'steady-feet', title: 'Feet in the sand', chapter: 'Turtle School', description: 'Roshi wants balance before strength. Follow through on each strike.', objective: 'Break the three training dummies near Kame House.', kind: 'defeat', enemy: 'dummy', count: 3, world: 'earth', x: 24, z: 26, xp: 80, zeny: 60},
  {id: 'return-to-roshi', title: 'More than muscle', chapter: 'Turtle School', description: 'The dummies have seen better days. Roshi has another lesson for you.', objective: 'Return to Master Roshi to learn a basic ki blast.', kind: 'talk', npc: 'roshi', count: 2, world: 'earth', x: 0, z: 42, xp: 30, zeny: 40, unlock: 'kiBlast'},
  {id: 'seeds-of-trouble', title: 'Seeds of trouble', chapter: 'A changing Earth', description: 'Unnatural green creatures have appeared beyond the coast. Clear a safe path inland.', objective: 'Defeat three Saibamen in the valley.', kind: 'defeat', enemy: 'saibaman', count: 3, world: 'earth', x: 55, z: -20, xp: 100, zeny: 120},
  {id: 'mountain-master', title: 'The mountain’s shadow', chapter: 'A changing Earth', description: 'A powerful presence waits in the northern wasteland. He has noticed your training.', objective: 'Find Piccolo in the rocky highlands.', kind: 'talk', npc: 'piccolo', count: 1, world: 'earth', x: -65, z: -65, xp: 30, zeny: 0},
  {id: 'quiet-force', title: 'The quiet inside', chapter: 'Piccolo’s trial', description: 'Control is what separates a flare of energy from a technique. Gather ki, then release it deliberately.', objective: 'Charge ki for four seconds and fire three ki blasts.', kind: 'ki-practice', world: 'earth', x: -65, z: -65, xp: 90, zeny: 60},
  {id: 'piccolo-trial', title: 'Above your limits', chapter: 'Piccolo’s trial', description: 'Piccolo will hold back only so much. Watch his wind-up, block or dodge, then answer.', objective: 'Challenge Piccolo and win the sparring match.', kind: 'defeat', enemy: 'piccolo', count: 1, world: 'earth', x: -65, z: -65, xp: 180, zeny: 180, unlock: 'flight'},
  {id: 'saiyan-arrival', title: 'A visitor from the stars', chapter: 'Saiyan arrival', description: 'An impact scar cuts the eastern plateau. An unfamiliar power waits at its center.', objective: 'Defeat Raditz at the impact crater.', kind: 'defeat', enemy: 'raditz', count: 1, world: 'earth', x: 90, z: -115, xp: 260, zeny: 300, unlock: 'namek'},
  {id: 'another-sky', title: 'Another sky', chapter: 'The road to Namek', description: 'A Capsule survey route is ready. A whole new world lies beyond the blue.', objective: 'Travel to Namek from the Worlds menu.', kind: 'travel', destination: 'namek', count: 1, world: 'earth', x: 75, z: 35, xp: 60, zeny: 0},
  {id: 'namek-welcome', title: 'A voice among the reeds', chapter: 'Namek', description: 'A young Namekian watches the horizon. This world is beautiful, but it is not at peace.', objective: 'Speak with Dende near the landing site.', kind: 'talk', npc: 'dende', count: 1, world: 'namek', x: 5, z: 50, xp: 30, zeny: 0},
  {id: 'namek-scouts', title: 'Keep the village standing', chapter: 'Namek', description: 'Scouts have occupied the waterways around the village. Give its people room to breathe.', objective: 'Defeat four scouts on Namek.', kind: 'defeat', enemy: 'scout', count: 4, world: 'namek', x: 45, z: -20, xp: 160, zeny: 220},
  {id: 'namek-elder', title: 'What strength is for', chapter: 'Namek', description: 'The village elder has heard what you have done. There is more here than another fight.', objective: 'Visit the Elder beyond the northern pools.', kind: 'talk', npc: 'elder', count: 1, world: 'namek', x: 0, z: -65, xp: 120, zeny: 100},
  {id: 'namek-balls', title: 'Treasures of a quiet world', chapter: 'Namek', description: 'Three of the village’s Dragon Balls were scattered during the raids. Search the islands and bring them back.', objective: 'Find the three scattered Namekian Dragon Balls.', kind: 'namek-balls', count: 3, world: 'namek', x: 0, z: -65, xp: 160, zeny: 250},
]);

export function xpForLevel(level) { return 100 + (clamp(integer(level, 1), 1, MAX_LEVEL) - 1) * 45; }

export function createNewState(name = 'Akira') {
  return {
    version: SAVE_VERSION, name: safeName(name), outfit: 'turtle',
    level: 1, xp: 0, skillPoints: 0, allocations: {body: 0, ki: 0, spirit: 0}, training: {body: 0, ki: 0, spirit: 0},
    questIndex: 0, questProgress: {current: 0, target: 1}, completedQuests: [],
    world: 'earth', position: {x: 10, z: 60},
    inventory: {senzu: 2, zeny: 0, dragonballs: [], namekDragonballs: []},
    unlocks: {kiBlast: false, flight: false, beam: false, disc: false, kaio: false, namek: false},
    discoveries: [], collected: [], defeatedBosses: [], defeatedEnemies: [],
    destroyedScenery: {earth: [], namek: [], kaio: []},
    sideStories: normalizeSideStories(),
    totals: {kills: {dummy: 0, saibaman: 0, piccolo: 0, raditz: 0, scout: 0}, talks: {}, chargeSeconds: 0, blasts: 0, travels: ['earth'], trainingSessions: 0},
    wishes: 0, playTime: 0,
  };
}

function updateUnlocks(state) {
  const q = state.questIndex;
  state.unlocks.kiBlast ||= q > 2;
  state.unlocks.flight ||= q > 6;
  state.unlocks.namek ||= q > 7;
  state.unlocks.beam ||= q > 7 || (state.level >= 5 && state.allocations.ki >= 2);
  state.unlocks.kaio ||= state.level >= 4 || state.unlocks.flight;
}

/** Tolerates invalid JSON, old saves, missing nested keys, and nonfinite numbers. */
export function normalizeState(raw) {
  if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch { return createNewState(); } }
  raw = object(raw);
  const state = createNewState(raw.name);
  state.outfit = ['turtle', 'crane', 'wanderer'].includes(raw.outfit) ? raw.outfit : 'turtle';
  state.level = integer(raw.level, 1, 1, MAX_LEVEL);
  state.xp = integer(raw.xp, 0, 0, 100000);
  state.skillPoints = integer(raw.skillPoints, 0, 0, 999);
  for (const key of skillKeys) {
    state.allocations[key] = integer(object(raw.allocations)[key], 0, 0, 5);
    state.training[key] = integer(object(raw.training)[key], 0, 0, 10);
  }
  state.questIndex = integer(raw.questIndex, 0, 0, QUESTS.length);
  state.completedQuests = QUESTS.slice(0, state.questIndex).map(q => q.id);
  const inv = object(raw.inventory);
  state.inventory = {
    senzu: integer(inv.senzu, 2, 0, 99), zeny: integer(inv.zeny, 0, 0, 999999),
    dragonballs: uniqueStrings(inv.dragonballs, 7), namekDragonballs: uniqueStrings(inv.namekDragonballs, 3),
  };
  state.discoveries = uniqueStrings(raw.discoveries);
  state.collected = uniqueStrings([...(Array.isArray(raw.collected) ? raw.collected : []), ...state.inventory.dragonballs, ...state.inventory.namekDragonballs]);
  state.defeatedBosses = uniqueStrings(raw.defeatedBosses).filter(id => ['piccolo', 'raditz'].includes(id));
  state.defeatedEnemies = uniqueStrings(raw.defeatedEnemies, 500);
  for (const world of worlds) state.destroyedScenery[world] = uniqueStrings(object(raw.destroyedScenery)[world], 200);
  state.sideStories = normalizeSideStories(raw.sideStories);
  const totals = object(raw.totals);
  for (const kind of killKinds) state.totals.kills[kind] = integer(object(totals.kills)[kind], state.defeatedBosses.includes(kind) ? 1 : 0, 0, 99999);
  for (const id of talkIds) state.totals.talks[id] = integer(object(totals.talks)[id], 0, 0, 9999);
  state.totals.chargeSeconds = number(totals.chargeSeconds, 0, 0, 99999);
  state.totals.blasts = integer(totals.blasts, 0, 0, 99999);
  state.totals.travels = uniqueStrings(totals.travels).filter(id => worlds.includes(id));
  if (!state.totals.travels.includes('earth')) state.totals.travels.unshift('earth');
  state.totals.trainingSessions = integer(totals.trainingSessions, 0, 0, 99999);
  for (const key of Object.keys(state.unlocks)) state.unlocks[key] = object(raw.unlocks)[key] === true;
  state.wishes = integer(raw.wishes, 0, 0, 1);
  state.playTime = number(raw.playTime, 0, 0, 1e8);
  // Recover overflow XP without losing it, including saves made at a level-up boundary.
  while (state.xp >= xpForLevel(state.level) && state.level < MAX_LEVEL) {
    state.xp -= xpForLevel(state.level); state.level++; state.skillPoints++;
  }
  if (state.level === MAX_LEVEL) state.xp = Math.min(state.xp, xpForLevel(MAX_LEVEL) - 1);
  updateUnlocks(state);
  state.world = worlds.includes(raw.world) && canTravel(state, raw.world) ? raw.world : 'earth';
  const spawn = WORLD_DESTINATIONS.find(w => w.id === state.world).spawn;
  const pos = object(raw.position), radius = state.world === 'kaio' ? 62 : 177;
  state.position = {x: number(pos.x, spawn.x, -radius, radius), z: number(pos.z, spawn.z, -radius, radius)};
  // A locked-world save must not reuse coordinates from a different world.
  if (raw.world && raw.world !== state.world) state.position = {...spawn};
  refreshQuestProgress(state);
  return state;
}

export function getStats(state) {
  const level = state.level || 1, a = state.allocations || {}, t = state.training || {}, wish = state.wishes ? 1 : 0;
  const workshop = getSideStoryBonuses(state);
  return {
    maxHp: 120 + (level - 1) * 22 + (a.body || 0) * 20 + (t.body || 0) * 3 + wish * 50 + workshop.maxHp,
    maxKi: 70 + (level - 1) * 8 + (a.ki || 0) * 18 + (t.ki || 0) * 3 + wish * 25 + workshop.maxKi,
    melee: 18 + (level - 1) * 4 + (a.body || 0) * 4 + (t.body || 0),
    blast: 24 + (level - 1) * 5 + (a.ki || 0) * 6 + (t.ki || 0),
    speed: 6.8 + Math.min(1.4, (level - 1) * .08) + (a.spirit || 0) * .14 + (t.spirit || 0) * .025,
    chargeRate: 22 + (a.spirit || 0) * 3 + (a.ki || 0) + workshop.chargeRate,
    kiRegen: 2 + (a.spirit || 0) * .65 + workshop.kiRegen,
    guardReduction: Math.min(.8, .6 + (a.body || 0) * .025 + (a.spirit || 0) * .015),
    dodgeCost: Math.max(5, 12 - (a.spirit || 0)),
    power: Math.round(24 * Math.pow(1.44, level - 1) + (a.body || 0) * 13 + (a.ki || 0) * 16 + (a.spirit || 0) * 10 + wish * 100),
    nextXp: xpForLevel(level),
    radarRange: workshop.radarRange, radarPrecision: workshop.radarPrecision,
    radarUnlocked: workshop.radarUnlocked, workshopUnlocked: workshop.workshopUnlocked,
  };
}

function questProgress(state, quest) {
  if (!quest) return {current: 0, target: 0, ratio: 1, done: true};
  let current = 0, target = quest.count || 1, extra = {};
  if (quest.kind === 'talk') current = state.totals.talks[quest.npc] || 0;
  if (quest.kind === 'defeat') current = state.totals.kills[quest.enemy] || 0;
  if (quest.kind === 'travel') current = state.totals.travels.includes(quest.destination) ? 1 : 0;
  if (quest.kind === 'namek-balls') current = state.inventory.namekDragonballs.length;
  if (quest.kind === 'ki-practice') {
    target = 7;
    const chargeSeconds = Math.min(4, state.totals.chargeSeconds), blasts = Math.min(3, state.totals.blasts);
    current = chargeSeconds + blasts;
    extra = {chargeSeconds, blasts, detail: `Charge ${Math.floor(chargeSeconds)}/4 sec · Ki blasts ${blasts}/3`};
  }
  // The second Roshi conversation should read 0/1, rather than 1/2.
  if (quest.id === 'return-to-roshi') { current = Math.max(0, current - 1); target = 1; }
  return {current: Math.min(current, target), target, ratio: Math.min(1, current / target), done: current >= target, ...extra};
}

function refreshQuestProgress(state) { state.questProgress = questProgress(state, QUESTS[state.questIndex]); }

export function getActiveQuest(state) {
  const quest = QUESTS[state.questIndex];
  if (!quest) return {
    id: 'open-skies', title: 'The journey continues', chapter: 'Open world',
    description: 'Explore the worlds, finish your training, and seek the seven Dragon Balls on Earth.',
    objective: 'Explore, train, and choose your own path.', world: state.world, x: state.position.x, z: state.position.z,
    progress: 0, target: 0, ratio: 1, complete: true,
  };
  const p = questProgress(state, quest);
  return {...quest, progress: p.current, target: p.target, ratio: p.ratio, detail: p.detail, chargeSeconds: p.chargeSeconds, blasts: p.blasts, complete: false};
}

export function getJournal(state) {
  return QUESTS.map((q, index) => ({...q, status: index < state.questIndex ? 'complete' : index === state.questIndex ? 'active' : 'locked', ...(index === state.questIndex ? {progress: questProgress(state, q)} : {})}));
}

export function canTravel(state, world) {
  return world === 'earth' || (world === 'namek' && state.unlocks?.namek === true) || (world === 'kaio' && state.unlocks?.kaio === true);
}

function gainXP(state, amount, notices, rewards) {
  if (amount <= 0) return;
  state.xp += amount;
  rewards.push({type: 'xp', amount, label: `+${amount} XP`});
  while (state.xp >= xpForLevel(state.level) && state.level < MAX_LEVEL) {
    state.xp -= xpForLevel(state.level); state.level++; state.skillPoints++;
    notices.push(`Level ${state.level} · One training point earned`);
    rewards.push({type: 'level', amount: 1, level: state.level, label: `Level ${state.level}`});
  }
  if (state.level === MAX_LEVEL) state.xp = Math.min(state.xp, xpForLevel(MAX_LEVEL) - 1);
}

function completeEligibleQuests(state, notices, rewards) {
  while (QUESTS[state.questIndex] && questProgress(state, QUESTS[state.questIndex]).done) {
    const quest = QUESTS[state.questIndex];
    state.completedQuests.push(quest.id); state.questIndex++;
    notices.push(`Complete · ${quest.title}`);
    rewards.push({type: 'quest', id: quest.id, label: quest.title});
    gainXP(state, quest.xp, notices, rewards);
    state.inventory.zeny += quest.zeny;
    if (quest.zeny) rewards.push({type: 'zeny', amount: quest.zeny, label: `+${quest.zeny} Zeny`});
    if (quest.id === 'return-to-roshi') { state.inventory.senzu++; notices.push('Learned · Ki blast'); }
    if (quest.id === 'piccolo-trial') { state.inventory.senzu++; notices.push('Learned · Flight'); }
    if (quest.id === 'saiyan-arrival') { state.inventory.senzu += 2; notices.push('New world · Namek', 'Learned · Kamehameha'); }
    if (quest.id === 'namek-balls') { state.skillPoints += 2; notices.push('The village is safe · Two training points earned'); }
    updateUnlocks(state);
  }
}

/**
 * Recognized events: talk, defeat, charge, blast, collect, discover, train,
 * travel, use-senzu, buy-senzu, position, playtime, rename, outfit,
 * side-accept / side-turn-in / side-track {id}, side-collect / side-scan /
 * side-checkpoint {id,world}, side-technique-hit {id,world,technique},
 * workshop-buy {id}. Optional jobs use their own progress and rewards.
 * Combat events should describe actual resolved game actions, not input presses.
 */
export function dispatchEvent(input, event = {}) {
  const state = normalizeState(input), notices = [], rewards = [];
  const beforeUnlocks = {...state.unlocks};
  const beforeReady = new Set(getSideStories(state).filter(job => job.status === 'ready').map(job => job.id));
  let success = true;
  const type = event.type;
  const sideResult = dispatchSideStoryEvent(state,event);
  if (sideResult) {
    state.sideStories = sideResult.sideStories;
    success = sideResult.success; notices.push(...sideResult.notices); rewards.push(...sideResult.rewards);
    if (success) {
      const grant = sideResult.grant;
      state.inventory.zeny = Math.min(999999,Math.max(0,state.inventory.zeny + grant.zeny - sideResult.cost));
      state.inventory.senzu = Math.min(99,state.inventory.senzu + grant.senzu);
      state.skillPoints = Math.min(999,state.skillPoints + grant.skillPoints);
      gainXP(state,grant.xp,notices,rewards);
      if(grant.zeny)rewards.push({type:'zeny',amount:grant.zeny,label:`+${grant.zeny} Zeny`});
      if(grant.senzu)rewards.push({type:'senzu',amount:grant.senzu,label:`+${grant.senzu} Senzu`});
      if(grant.skillPoints)rewards.push({type:'skill-point',amount:grant.skillPoints,label:`+${grant.skillPoints} training point`});
    }
  } else if (type === 'talk') {
    let id = String(event.id || '').toLowerCase().replace(/[-_ ]/g, '');
    if (id === 'masterroshi') id = 'roshi';
    if (id === 'kingkai') id = 'kingkai';
    if (id === 'namekcapsule') id = 'bulma';
    if (talkIds.includes(id)) {
      // Returning for the ki lesson is an action after the dummy exercise.
      // Repeated conversations during that exercise cannot pre-complete it.
      const count = state.totals.talks[id] || 0;
      if (id === 'krillin' && state.unlocks.kiBlast && !state.unlocks.disc) {
        state.unlocks.disc = true; notices.push('Learned · Destructo Disc', 'A precise cutting technique. Line up your throw; the disc will not home in.');
        rewards.push({type: 'technique', id: 'disc', label: 'Destructo Disc'});
      }
      state.totals.talks[id] = id === 'roshi' && state.questIndex === 1 ? Math.min(1, count + 1) : count + 1;
    }
    else success = false;
  } else if (type === 'destroy-scenery') {
    const id = typeof event.id === 'string' && event.id.length > 0 && event.id.length < 120 ? event.id : '';
    if (!worlds.includes(event.world) || !id || state.destroyedScenery[event.world].includes(id)) success = false;
    else state.destroyedScenery[event.world] = [...state.destroyedScenery[event.world], id].slice(-200);
  } else if (type === 'defeat') {
    const kind = event.kind, boss = ['piccolo', 'raditz'].includes(kind);
    const id = typeof event.id === 'string' && event.id.length < 120 ? event.id : '';
    if (!killKinds.includes(kind) || (boss && state.defeatedBosses.includes(kind)) || (id && state.defeatedEnemies.includes(id))) success = false;
    else {
      state.totals.kills[kind]++;
      if (boss) state.defeatedBosses.push(kind);
      if (id) state.defeatedEnemies.push(id);
      const xp = {dummy: 14, saibaman: 25, piccolo: 100, raditz: 180, scout: 45}[kind];
      gainXP(state, xp, notices, rewards);
      state.inventory.zeny += {dummy: 3, saibaman: 12, piccolo: 40, raditz: 100, scout: 25}[kind];
    }
  } else if (type === 'charge') {
    if (state.unlocks.kiBlast) state.totals.chargeSeconds += number(event.seconds, 0, 0, 5);
    else success = false;
  } else if (type === 'blast') {
    if (state.unlocks.kiBlast) state.totals.blasts++;
    else success = false;
  } else if (type === 'collect') {
    const id = typeof event.id === 'string' && event.id.length > 0 && event.id.length < 120 ? event.id : '';
    if (!id || state.collected.includes(id)) success = false;
    else if (event.kind === 'dragonball' || event.kind === 'dragon-ball') {
      const namek = event.world === 'namek' || state.world === 'namek' || id.startsWith('namek-');
      const list = namek ? state.inventory.namekDragonballs : state.inventory.dragonballs;
      if (list.length >= (namek ? 3 : 7)) success = false;
      else {
        state.collected.push(id); list.push(id);
        notices.push(`${namek ? 'Namekian Dragon Ball' : 'Dragon Ball'} found · ${list.length}/${namek ? 3 : 7}`);
        gainXP(state, namek ? 35 : 30, notices, rewards);
        if (!namek && list.length === 7 && !state.wishes) {
          state.wishes = 1; state.skillPoints += 2; state.inventory.senzu += 3;
          notices.push('Seven gathered · The wish of a stronger tomorrow', '+50 maximum health · +25 maximum ki · Two training points');
          rewards.push({type: 'wish', amount: 1, label: 'A wish fulfilled'});
        }
      }
    } else if (['senzu', 'herb'].includes(event.kind)) {
      state.collected.push(id); state.inventory.senzu = Math.min(99, state.inventory.senzu + 1); notices.push('Senzu bean found');
    } else if (event.kind === 'ki') {
      state.collected.push(id);
      gainXP(state, 12, notices, rewards);
      rewards.push({type: 'restore-ki', amount: 35, label: '+35 ki'});
      notices.push('Gravity training orb · +35 ki');
    } else success = false;
  } else if (type === 'discover') {
    const id = typeof event.id === 'string' && event.id.length < 120 ? event.id : '';
    if (id && !state.discoveries.includes(id)) {
      state.discoveries.push(id); gainXP(state, 20, notices, rewards);
      if (event.name) notices.push(`Discovered · ${String(event.name).slice(0, 80)}`);
    } else success = false;
  } else if (type === 'train') {
    const stat = event.stat;
    if (!skillKeys.includes(stat)) success = false;
    else if (state.inventory.zeny < 35) { notices.push('Training costs 35 Zeny'); success = false; }
    else if (state.training[stat] >= 10) { notices.push('This training discipline is complete'); success = false; }
    else {
      state.inventory.zeny -= 35; state.training[stat]++; state.totals.trainingSessions++;
      gainXP(state, state.world === 'kaio' ? 45 : 25, notices, rewards);
      notices.push(`${stat === 'body' ? 'Body conditioning' : stat === 'ki' ? 'Ki control' : 'Spirit focus'} improved`);
    }
  } else if (type === 'travel') {
    if (!canTravel(state, event.world)) { notices.push('Keep training to unlock this world'); success = false; }
    else {
      state.world = event.world;
      state.position = {...WORLD_DESTINATIONS.find(w => w.id === event.world).spawn};
      if (!state.totals.travels.includes(event.world)) state.totals.travels.push(event.world);
    }
  } else if (type === 'use-senzu') {
    if (state.inventory.senzu > 0) { state.inventory.senzu--; rewards.push({type: 'restore', amount: 1, label: 'Health and ki restored'}); notices.push('Senzu bean · Health and ki restored'); }
    else { notices.push('No Senzu beans remaining'); success = false; }
  } else if (type === 'buy-senzu') {
    if (state.inventory.zeny >= 60 && state.inventory.senzu < 99) { state.inventory.zeny -= 60; state.inventory.senzu++; notices.push('Senzu bean purchased'); }
    else { notices.push(state.inventory.senzu >= 99 ? 'Senzu pouch is full' : 'A Senzu bean costs 60 Zeny'); success = false; }
  } else if (type === 'position') {
    const radius = state.world === 'kaio' ? 62 : 177;
    state.position = {x: number(event.x, state.position.x, -radius, radius), z: number(event.z, state.position.z, -radius, radius)};
  } else if (type === 'playtime') {
    state.playTime += number(event.seconds, 0, 0, 60);
  } else if (type === 'rename') state.name = safeName(event.name);
  else if (type === 'outfit' && ['turtle', 'crane', 'wanderer'].includes(event.outfit)) state.outfit = event.outfit;
  else success = false;

  completeEligibleQuests(state, notices, rewards);
  updateUnlocks(state);
  if (!beforeUnlocks.kaio && state.unlocks.kaio) notices.push('New world · King Kai’s World');
  if (!beforeUnlocks.beam && state.unlocks.beam && !notices.includes('Learned · Kamehameha')) notices.push('Learned · Kamehameha');
  for(const job of getSideStories(state))if(job.status==='ready'&&!beforeReady.has(job.id))notices.push(`Ready to return · ${job.title}`);
  refreshQuestProgress(state);
  return {state, notices, rewards, success};
}

export function getSkills(state) {
  const definitions = [
    {id: 'body', name: 'Body', subtitle: 'Stand your ground', description: '+20 maximum health, +4 strike damage, stronger guard per rank.', icon: 'fist'},
    {id: 'ki', name: 'Ki', subtitle: 'Give energy purpose', description: '+18 maximum ki and +6 ki-blast damage per rank. Rank 2 at level 5 unlocks Kamehameha.', icon: 'spark'},
    {id: 'spirit', name: 'Spirit', subtitle: 'Move without hesitation', description: 'Faster charging, faster recovery, cheaper dodges and more movement speed per rank.', icon: 'wind'},
  ];
  return definitions.map(s => ({...s, rank: state.allocations[s.id], maxRank: 5, cost: 1, available: state.skillPoints >= 1 && state.allocations[s.id] < 5}));
}

export function spendSkill(input, id) {
  const state = normalizeState(input), notices = [], rewards = [];
  if (!skillKeys.includes(id)) return {state, notices: ['Unknown training discipline'], rewards, success: false};
  if (state.allocations[id] >= 5) return {state, notices: ['This discipline is mastered'], rewards, success: false};
  if (state.skillPoints < 1) return {state, notices: ['Earn a training point by leveling up'], rewards, success: false};
  const oldBeam = state.unlocks.beam;
  state.skillPoints--; state.allocations[id]++; updateUnlocks(state);
  notices.push(`${id[0].toUpperCase() + id.slice(1)} · Rank ${state.allocations[id]}`);
  if (!oldBeam && state.unlocks.beam) notices.push('Learned · Kamehameha');
  return {state, notices, rewards: [{type: 'skill', id, amount: 1, label: `${id} rank ${state.allocations[id]}`}], success: true};
}

/** Adapter-friendly original dialogue; call before dispatching the talk event. */
export function getDialogue(state, npc) {
  const rawId = String(npc || '').toLowerCase().replace(/[-_ ]/g, '');
  const id = ['capsule','namekcapsule'].includes(rawId) ? 'bulma' : rawId;
  const q = getActiveQuest(state);
  const base = {
    roshi: {speaker: 'Master Roshi', subtitle: 'Turtle School', lines: ['Big power is no use if your feet cannot keep up. Train properly, eat well, and leave a little time for living.'], actionLabel: 'Keep training'},
    krillin: {speaker: 'Krillin', subtitle: 'A little ingenuity', lines: ['You do not have to be the biggest fighter here. Shape your energy carefully and make the opening count.'], actionLabel: 'Keep training'},
    piccolo: {speaker: 'Piccolo', subtitle: 'The highland warrior', lines: ['Your energy gives away every move. Learn to keep it quiet until the moment you strike.'], actionLabel: 'Understood'},
    bulma: {speaker: 'Bulma', subtitle: 'Capsule Corporation', lines: ['If you are going to investigate alien energy readings, take supplies. Bravery is not a replacement for a working capsule.'], actionLabel: 'View worlds', action: 'worlds'},
    dende: {speaker: 'Dende', subtitle: 'A friend on Namek', lines: ['The scouts came across the water. The villagers are hiding, and our Dragon Balls are scattered. Will you help us?'], actionLabel: 'I will help'},
    elder: {speaker: 'Village Elder', subtitle: 'Keeper of a quiet place', lines: ['Strength can break a mountain. Choosing what to protect asks something more of you. Our three Dragon Balls are still out among the islands.'], actionLabel: 'I will search'},
    kingkai: {speaker: 'King Kai', subtitle: 'Master of tenfold gravity', lines: ['Welcome! The view is excellent, the gravity is terrible, and the training works. Pick a discipline and make every step count.'], actionLabel: 'Train', action: 'training'},
  };
  const dialogue = {...(base[id] || {speaker: 'Traveler', subtitle: 'A world worth exploring', lines: ['There is always something beyond the next ridge.'], actionLabel: 'Continue'})};
  if (id === 'krillin') {
    if (!state.unlocks.kiBlast) dialogue.lines = ['Roshi will teach you to release ki after the dummy exercise. Come back then; I have a technique that rewards a steady aim.'];
    else if (!state.unlocks.disc) { dialogue.lines = ['A blast pushes. This technique cuts. Gather a thin disc above your hand, then send it straight through the opening.', 'Try those pale boulders by the training clearing. It takes a moment to form, costs 24 ki, and does not chase your target.']; dialogue.actionLabel = 'Learn Destructo Disc'; }
    else dialogue.lines = ['Line up your throw before you commit. The disc can pass through two opponents and scenery it breaks, but solid cover still stops it.', 'Try a dodge to find a clear angle. A clever opening is worth more than throwing everything at a wall.'];
  }
  if (id === 'roshi' && q.id === 'first-lesson') dialogue.lines = [`So, ${state.name}. You want to get stronger? Start with those three training dummies. Keep your stance, and strike through the target.`, 'Come back when they are down. We will talk about the energy you have been feeling.'];
  if (id === 'roshi' && q.id === 'steady-feet') dialogue.lines = ['Three dummies, just inland. Let each strike land before throwing the next. Strength starts with control.'];
  if (id === 'roshi' && q.id === 'return-to-roshi') dialogue.lines = ['That will do. Now breathe. Gather that warmth into your hands, and give it a direction.', 'A small ki blast is enough. Charge when you need energy, and do not empty yourself with every attack.'];
  if (id === 'roshi' && state.unlocks.flight) dialogue.lines = ['Look at you. Hardly keeping your feet on the ground now! Just remember what kept you standing in the first place.'];
  if (id === 'piccolo' && q.id === 'mountain-master') dialogue.lines = ['Roshi sent you? Fine. Show me you can gather ki without losing focus.', 'Charge for four seconds. Then release three controlled blasts. After that, we spar.'];
  if (id === 'piccolo' && q.id === 'quiet-force') dialogue.lines = ['Keep charging until the energy settles. Four seconds, three blasts. There is no reward for rushing.'];
  if (id === 'piccolo' && q.id === 'piccolo-trial') { dialogue.lines = ['You have enough control. Now use it under pressure.', 'Watch my shoulders. Move before the strike lands. Show me you can think while fighting.']; dialogue.actionLabel = 'Begin sparring'; dialogue.action = 'spar'; }
  if (id === 'piccolo' && state.unlocks.flight) dialogue.lines = ['Keep the energy beneath you steady and the rest will follow. You can fly now.', 'Something landed to the east. If you go, stay alert. That power is nothing like the creatures in the valley.'];
  if (id === 'dende' && state.totals.kills.scout >= 4) dialogue.lines = ['The paths are quiet again. Thank you. Our elder is waiting beyond the northern pools.'];
  if (id === 'elder' && state.questIndex >= QUESTS.length) dialogue.lines = ['The three Dragon Balls are safe. You gave this village a peaceful tomorrow.', 'The world is open to you. May you keep finding reasons to use your strength kindly.'];
  return {...dialogue, npc: id, quest: q.id};
}

/** A deterministic combat helper: defense applies after scaling, damage stays readable. */
export function calculateDamage({base = 1, multiplier = 1, defense = 0, blocking = false, guardReduction = .6, dodging = false} = {}) {
  if (dodging) return 0;
  const raw = Math.max(1, number(base, 1) * number(multiplier, 1, 0, 10) - number(defense, 0));
  return Math.max(1, Math.round(raw * (blocking ? 1 - clamp(number(guardReduction, .6), 0, .9) : 1)));
}
