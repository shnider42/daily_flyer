/** Shared disputes are chosen once, when the director opens the incident.
 * Allegiance belongs to the viewing captain. It can affect quotes, local
 * reactions and boarding interest without rerolling the fleet. */
import { FACTIONS } from './content.mjs';
import { portProfile } from './port-traffic.mjs';

const names = new Map(FACTIONS.map(f => [f.id, f.name]));
const known = id => names.has(id) ? id : null;
const name = id => names.get(id) || 'Independent';
const short = id => id === 'concord' ? 'Continuity' : name(id).split(' ')[0];
const armed = event => event?.type === 'clash' || event?.type === 'raid';

// Port-specific claims. The same incident can involve different challengers,
// each with a reason to be there. Claiming a lane does not transfer ownership.
const disputes = {
  cinder: ['foundry wrecks', 'concord', 'meridian'],
  hush: ['sealed relay orders', 'concord', 'cinder'],
  sable: ['refinery shipments', 'freewake', 'cinder'],
  farwake: ['settlement supplies', 'meridian', 'concord'],
  witness: ['approach records', 'concord', 'meridian'],
  afterlight: ['storm market cargo', 'meridian', 'freewake'],
  chorus: ['translation records', 'concord', 'meridian'],
  umbra: ['observatory tenders', 'cinder', 'concord'],
  ravel: ['debt warrants', 'concord', 'freewake'],
  cairnsea: ['winter fuel', 'freewake', 'cinder'],
  brassfall: ['furnace parts', 'freewake', 'cinder'],
  lacuna: ['shelter heaters', 'cinder', 'meridian'],
  greenwake: ['garden freight', 'lantern', 'meridian'],
  'epsilon-eridani': ['mineral rights', 'cinder', 'freewake'],
  sirius: ['transfer berths', 'concord', 'meridian']
};
const claims = {
  concord: 'demands registry checks before anyone passes',
  freewake: 'wants the workers to vote before another load leaves',
  meridian: 'insists the freight contract gives it first passage',
  lantern: 'wants an independent witness on every crossing',
  cinder: 'claims the abandoned cargo as salvage'
};
const partners = [
  ['nacre','ward'], ['hearth','morrow'], ['brindle','orchard'], ['meridian','serein'],
  ['vesper','lilt'], ['cinder','patchwork'], ['kindred','kindred-port'], ['voltage','voltage-crown']
];

export function setPoliticalStakes(event, systems, state, draw) {
  const host = short(event.factionId);
  if (armed(event)) {
    const [issue, ...sides] = disputes[event.systemId] || ['passage rights', event.rivalFactionId];
    const candidates = sides.filter(id => id !== event.factionId);
    // A faction gaining leverage in previous incidents presses more claims.
    // Keep both possible even after a long series of uncontested outcomes.
    const [a, b] = candidates, pressure = state.factionPressure;
    const chance = .5 + Math.max(-.25, Math.min(.25, ((pressure[a] || 0) - (pressure[b] || 0)) / 40));
    event.rivalFactionId = b && draw('claim') >= chance ? b : a || event.rivalFactionId;
    const rival = short(event.rivalFactionId);
    event.politics = { kind: event.type, issue };
    event.title = event.type === 'raid' ? 'Convoy raid · ' + issue : 'Patrol dispute · ' + issue;
    const action = event.type === 'raid' ? 'Cutters have orders to seize the next convoy' : 'Both patrols have orders to hold the crossing';
    event.text = rival + ' ' + claims[event.rivalFactionId] + '. ' + host + ' refuses. ' + action + ' near ' + event.bodyName + '.';
    event.objective = 'Disable the marked ' + rival + ' ships or fly patients. Independent doctors can triage at ' + event.bodyName + '.';
    return;
  }

  // Ordinary emergencies still happen. Some open a joint clinic rota at
  // a named public desk elsewhere, without creating a second emergency.
  if (event.systemId === 'crosswind' || event.systemId === 'sol' || draw('agreement') >= .58) return;
  const available = [];
  for (const [systemId, bodyId] of partners) {
    if (event.systemId === systemId || (state.systemCooldowns[systemId] || 0) > event.startAt) continue;
    if (state.events.some(e => e.politics?.partner?.systemId === systemId) ||
        state.history.some(e => e.politics?.partner?.systemId === systemId && e.resolvedAt + 1800 > event.startAt)) continue;
    const system = systems.find(s => s.id === systemId), body = system?.bodies.find(b => b.id === bodyId);
    const port = body && portProfile(system, body);
    if (!port || port.restricted || port.faction === event.factionId) continue;
    available.push({ systemId, bodyId, bodyName: body.name, systemName: system.name, factionId: port.faction });
  }
  if (!available.length) return;
  const partner = available[Math.floor(draw('clinic') * available.length)];
  event.politics = { kind: 'accord', partner };
  event.title = (event.type === 'rescue' ? 'Rescue pact' : 'Shared isolation wards') + ' · ' + host + ' and ' + short(partner.factionId);
  event.text += event.type === 'rescue'
    ? ' ' + partner.bodyName + ' will take overflow cases while both sides suspend residency checks.'
    : ' ' + partner.bodyName + ' offered staff in return for anonymous case records. Both councils agreed to keep names off the wire.';
  event.objective = 'Work a clinic shift at ' + event.bodyName + ' or ' + partner.bodyName + ' in ' + partner.systemName + '. Local patient transfers at ' + event.bodyName + ' also count.';
}

export function politicalResult(event, success) {
  if (!event.politics) return null;
  const partner = event.politics.partner;
  if (partner) return success
    ? short(event.factionId) + ' and ' + short(partner.factionId) + ' kept the wards open. Both ports cut service prices for half an hour.'
    : 'The shared shift with ' + partner.bodyName + ' ended short of staff. Port services cost more at ' + event.bodyName + '.';
  const rival = short(event.rivalFactionId);
  if (!success) return 'The dispute with ' + rival + ' over ' + event.politics.issue + ' is still open. Extra inspections raised service costs.';
  if (event.neutralized.length < event.required) return 'Medical crews reached the civilians. Both sides accepted a temporary crossing for relief ships.';
  return 'The ' + rival + ' interceptors were stopped. Local crews reopened the lane for civilian freight.';
}

function affiliations(state) {
  const careers = state.professions?.careers;
  // Default careers have placeholder faction IDs. Only enrolled careers
  // count. Volunteering and sponsorship never provide base clearance.
  return [
    ['military', careers?.military?.enlisted && careers.military.factionId],
    ['law', careers?.law?.enlisted && careers.law.factionId],
    ['pledge', state.narrative?.pledge],
    ['sponsor', state.alliance],
    ['volunteer', state.warzone?.side]
  ].filter(([, id]) => known(id));
}

function identity(state, links) {
  const [source, id] = links[0] || [];
  if (!id) return 'Independent captain';
  const branch = state.militaryCareer?.factionId === id && state.militaryCareer.branchId;
  const role = { military: branch === 'army' ? 'Army' : branch === 'navy' ? 'Navy' : 'military',
    law: 'law officer', pledge: 'pledge', sponsor: 'expedition sponsor', volunteer: 'Crosswind volunteer' };
  return short(id) + ' ' + role[source];
}

export function politicalContext(game, systemId = game.state.systemId) {
  const state = game.state, links = affiliations(state), [source, allegiance] = links[0] || ['independent', null];
  const director = game.worldDirector || state.worldDirector;
  const open = (director?.events || []).filter(e => e.politics && (e.status === 'warning' || e.status === 'active'));
  const event = open.find(e => e.systemId === systemId) || open.find(e => e.politics.partner?.systemId === systemId);
  const system = game.galaxy?.find(s => s.id === systemId) || (systemId === state.systemId && game.currentSystem);
  const partner = event?.politics.partner, atPartner = partner?.systemId === systemId;
  const bodyId = atPartner ? partner.bodyId : event?.bodyId || (systemId === state.systemId && (state.exploration?.bodyId || state.locationId)) || null;
  const factionId = (atPartner ? partner.factionId : event?.factionId) || known(system?.bodies?.find(b => b.id === bodyId)?.faction) || known(system?.faction);
  const rivalFactionId = armed(event) ? event.rivalFactionId : null;
  const alignment = allegiance && (allegiance === factionId || allegiance === partner?.factionId || allegiance === event?.factionId)
    ? 'supporter' : allegiance && allegiance === rivalFactionId ? 'opponent' : 'neutral';
  return { systemId, bodyId, factionId, rivalFactionId, alignment, factionStanding: state.rep?.[factionId] || 0, allegiance, source,
    identity: identity(state, links), independent: !links.length, armed: armed(event), active: event?.status === 'active' && event.progress < event.required,
    kind: event?.politics.kind || null, eventId: event?.id || null, until: event?.expiresAt || null };
}

/** Computed from the real incident at acceptance. No changes to wages, rank,
 * landing permission or the cost of a previously accepted assignment. */
export function dispatchTerms(game, event, professionId, cost) {
  if (!event?.politics) return null;
  const captain = politicalContext(game), military = professionId === 'military';
  const goodStanding = captain.factionStanding >= 15;
  const independent = !military && captain.independent;
  let support = '';
  if (captain.eventId === event.id && captain.factionStanding > -15) {
    if (independent) support = 'Independent relief fund';
    else if (goodStanding) support = 'Local service credit';
    else if (captain.alignment === 'supporter') support = 'Faction support';
  }
  const text = military ? event.text : 'This shift counts toward “' + event.title + '” at ' + event.bodyName + ' while the dispatch is live.';
  return { cost: support ? Math.max(0, cost - 4) : cost, text: text + (support ? ' ' + support + ' · 4 cr off supplies.' : '') };
}

export function politicalSummary(game) {
  const state = game.state, director = game.worldDirector || state.worldDirector;
  const c = politicalContext(game), lines = [c.identity + (c.factionId ? ' · ' + short(c.factionId) + ' standing ' + c.factionStanding : '')];
  for (const e of (director?.events || []).filter(e => e.politics).slice(-2)) {
    const time = e.status === 'warning' ? 'Incoming' : Math.max(1, Math.ceil((e.expiresAt - director.time) / 60)) + ' min';
    const p = e.politics.partner;
    const detail = p ? 'Clinic shifts also count at ' + p.bodyName + ' in ' + p.systemName
      : short(e.rivalFactionId) + ' challenges ' + short(e.factionId) + '. ' +
        (c.independent ? 'Neutral doctors can triage' : 'Patrol or fly patients');
    lines.push(time + ' · ' + e.bodyName + ', ' + e.systemName + ' · ' + e.title + '. ' + detail + '.');
  }
  if (lines.length === 1) {
    const prior = director?.history?.findLast(e => e.politics && e.resultText && director.time - e.resolvedAt < 1800);
    if (prior) lines.push(prior.bodyName + ' · ' + prior.resultText);
  }
  return lines;
}

function voice(key) {
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function politicalNews(game, entity) {
  const s = game.state, data = entity?.data || {};
  if (!entity?.id || data.automated || data.socialOnly || data.techLevel === 'preflight' || s.locationId === 'reedbank' ||
      data.systemId && data.systemId !== s.systemId || s.openingMission?.status === 'active') return null;
  const c = politicalContext(game), d = game.worldDirector || s.worldDirector;
  const event = d?.events?.find(e => e.id === c.eventId);
  const pick = voice(s.seed + ':' + entity.id + ':' + (d?.cycle ?? -1));
  const variant = (...lines) => lines[(pick >>> 8) % lines.length];
  if (event && event.politics?.partner) {
    const p = event.politics.partner, other = p.systemId === s.systemId ? event.bodyName : p.bodyName;
    const local = p.systemId === s.systemId ? p.bodyName : event.bodyName;
    if (!c.active) return local + ' and ' + other + ' are putting together a shared clinic shift.';
    return variant(
      'The clinics at ' + local + ' and ' + other + ' are sharing a waiting list. Both desks need doctors.',
      event.type === 'rescue' ? 'They dropped the residency check at ' + other + '. One form less between a patient and a bed.'
        : 'The doctors at ' + other + ' asked for case numbers. The names stay here. That was the deal.',
      c.independent && c.factionStanding > -15 ? 'Independent doctors can get help with supplies at ' + local + '. Ask at public services.'
        : 'Two councils arguing over a bill. Meanwhile, a doctor at ' + other + ' is taking our calls.');
  }
  if (event && c.armed) {
    if (c.alignment === 'opponent') return variant(
      'Those are ' + short(c.rivalFactionId) + ' colors out there. Think your people will let the ambulances through?',
      'You have ties to ' + short(c.rivalFactionId) + '. Is anyone there counting the crews still waiting to cross?');
    if (c.alignment === 'supporter') return variant(
      'Your side wants the lane open at ' + event.bodyName + '. We need patient flights as much as guns.',
      short(c.factionId) + ' wants another patrol. Ask public services whose shift it was to get the patients home.');
    if (c.independent && pick % 2) return 'No colors? Good. The clinic at ' + event.bodyName + ' needs independent doctors while those patrols argue.';
    return short(c.rivalFactionId) + ' and ' + short(c.factionId) + ' are arguing over ' + event.politics.issue + '. Leave room for the ambulances.';
  }
  // Keep routine voices in rotation. A new speaker or a later director cycle
  // may take a different view, but reopening a menu never rolls a new line.
  if (pick % 3 !== 0) return null;
  const home = short(c.factionId);
  if (c.factionStanding <= -15) return home + ' has a long memory. Even so, the clinic still takes patients.';
  if (c.factionStanding >= 15) return 'The ' + home + ' desk knows your name. Ask what they need before you buy your own supplies.';
  if (c.independent) return variant(
    'No faction colors? Good. Some passengers would rather stay off a company list.',
    'Independent? The clinic needs people who can cross a picket line without taking sides.',
    'You fly for yourself. When two patrols argue over a shipping lane, the clinic can still put you on triage.',
    'Nobody signed your papers for you. I like that. Means I know who to ask when something goes missing.');
  if (c.source === 'sponsor') return short(c.allegiance) + ' backed your expedition. Did they ask who gets to keep the records?';
  if (c.source === 'volunteer') return 'You volunteered for ' + short(c.allegiance) + ' in Crosswind. Is there still room for civilian flights?';
  if (c.source === 'pledge') return 'You pledged to ' + short(c.allegiance) + '. ' + ({
    freewake: 'Who gets a vote when the shift crew comes from three systems?',
    meridian: 'Will they cover a freight crew when the contract runs out?',
    concord: 'What happens to someone without a registry number?',
    lantern: 'Can someone take their testimony back after you publish it?',
    cinder: 'How long do you wait before you call a ship salvage?'
  })[c.allegiance];
  if (c.source === 'law') return short(c.allegiance) + ' law, is it? Ask the crew who signed the manifest before you take the broker’s word.';
  return c.factionId === c.allegiance ? c.identity + '? Tell dispatch the relief crews still need a berth.' :
    c.identity + '? Here the ' + home + ' desk sets the rules, even for someone in uniform.';
}
