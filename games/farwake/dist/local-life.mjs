/** Personal requests flow through ordinary exchanges and paid crew watches.
 * The request is not inventory. Exactly one assignment can reserve it, and
 * only the validated work receipt closes it. Nothing advances on a UI read.
 */
const clock = game => Math.max(0, Number(game.state.stats?.time) || 0);
const chose = (game, flag) => game.state.flags?.includes(flag);
const choice = (game, prefix) => game.state.flags?.find(flag => flag.startsWith(prefix))?.slice(prefix.length);
const stories = game => game.state.warzoneStories;
const books = game => game.state.narrative?.localLife;
const silas = game => game.state.narrative?.relations?.['silas-voss'];
const held = (game, id) => game.state.missions?.some(m => m.lifeId === id && m.status !== 'completed')
  || !!(game.state.npcContract?.active && game.state.npcContract.assignment?.lifeId === id);
const names = {
  kettle: 'Kettle', morrow: 'Morrow', ward: 'Ward', bastion: 'Bastion Three',
  'crosswind-orsa': 'Orsa', 'crosswind-lorn': 'Lorn', 'crosswind-third-light': 'Third Light'
};
export function silasRefusal(game) {
  const q = game.state.narrative?.quests;
  if (q?.salt_debt?.status !== 'completed' || q.rusk_ledger || !(silas(game)?.trust < -4)) return null;
  const why = chose(game, 'people:kettle:unpaid-cup:publish')
    ? 'I read my tea bill on every wall of the dock. I won’t put your name beside Rusk’s yet.'
    : 'Rusk wants my word on you. Right now I can’t give it.';
  return why + ' Finish a paid panel shift here at Kettle, or bring the signed receipts from Morrow. Then we can talk.';
}

// Home is where the difference is felt. The same rules can supply freight,
// a local workshop, or a regular maintenance shift without another quest log.
const requests = [
  {
    id: 'carbon', system: 'hearth', from: 'morrow', home: 'kettle', faction: 'meridian',
    enabled: game => !!silasRefusal(game), contact: 'silas-voss', title: 'Both copies, signed',
    cargo: 'one envelope of signed receipts', quantity: 1, shift: true,
    ask: 'Silas wants the clinic and the consignee to keep matching receipts.',
    bench: 'Reconcile the freight desk meters for Silas.',
    done: 'Silas agreed to make the introduction. The old invoice stays in his book.',
    reply: 'Your figures match. The other signatures are there too. I’ll introduce you to Rusk. I’m keeping the old receipt.'
  },
  {
    id: 'bracket', system: 'hearth', from: 'kettle', home: 'morrow', faction: 'freewake',
    enabled: g => ['return','extend'].includes(choice(g, 'people:morrow:borrowed-bracket:')),
    contact: 'mara-reed', second: 'ada-finch', title: 'A bracket of her own', cargo: 'one gauge bracket', quantity: 1,
    ask: 'Mara needs her own fitting so Ada can keep the weather mast intact.', ore: 3,
    bench: 'Machine a gauge mount from local stock.', benefit: 'repair', label: 'Morrow workshop',
    done: 'The pump gauge holds still. Ada has every part of her mast back.',
    reply: 'I put both hands in my pockets during the reading. I haven’t done that in a year.',
    other: 'Mara returned the bracket. There’s a label on the new one. “Mara’s. Ask first.”'
  },
  {
    id: 'quiet', system: 'hearth', from: 'kettle', home: 'morrow', faction: 'lantern',
    enabled: g => ['weather','pump'].includes(choice(g, 'people:morrow:night-testing:')),
    contact: 'ada-finch', second: 'mara-reed', title: 'The next quiet night', cargo: 'two vibration dampers', quantity: 2,
    ask: 'Ada and Mara are sharing another night shift. Separate their test circuits.', shift: true,
    bench: 'Isolate the sensor and pump circuits.', benefit: 'repair', label: 'Joint night crew',
    done: 'Mara can run the pumps during Ada’s readings. Last night’s missed work stays on the sheet.',
    reply: 'The pump came on at three. I checked the trace twice. Flat as a table.',
    other: 'We finished while it was still dark. Ada stayed up and showed us what she measures.'
  },
  {
    id: 'relief', system: 'hearth', from: 'morrow', home: 'kettle', faction: 'freewake',
    enabled: g => ['boundary','freight'].includes(choice(g, 'people:kettle:late-watch:')),
    contact: 'len-vale', second: 'silas-voss', title: 'On the clock', cargo: 'one spare time recorder', quantity: 1,
    ask: 'Len wants relief watches recorded before anyone volunteers another unpaid evening.', shift: true,
    bench: 'Connect relief hours to the freight clock.', benefit: 'rest', label: 'Clerks’ night rota',
    done: 'The next relief watch is on payroll. Len and Silas signed the same sheet.',
    reply: 'Silas just asked me to cover supper. Then he told me the rate. I nearly missed the tram.',
    other: 'I’ve had three volunteers for the late desk. Turns out putting the rate in writing helps.'
  },
  {
    id: 'heater', system: 'nacre', from: 'ward', home: 'bastion', faction: 'concord',
    enabled: g => ['visitors','staff'].includes(choice(g, 'people:bastion:borrowed-heater:')),
    contact: 'earth-sef', second: 'doctor-sef', title: 'The second heater', cargo: 'one space heater', quantity: 1,
    ask: 'Nima has one heater for two rooms. The hospital carrier is due in 20 minutes of play.',
    ore: 3, bench: 'Rebuild a spare heater for Nima.', benefit: 'rest', label: 'Bastion night shift',
    supplierAfter: 1200, supplier: 'A hospital carrier brought the heater. Both rooms are warm now.',
    done: 'Both rooms have heat. The night shift moved back into the break room.',
    reply: 'The night crew got their room back. Somebody’s left a mug on the radiator already.',
    other: 'A woman in the waiting room fell asleep halfway through a sentence. I let her.'
  },
  {
    id: 'copies', system: 'nacre', from: 'ward', home: 'bastion', faction: 'lantern',
    enabled: g => !!choice(g,'people:bastion:orbital-picture:'),
    contact: 'doctor-sef', second: 'earth-sef', title: 'The pilots’ return cards', cargo: 'six blank return cards', quantity: 6,
    ask: 'Sef needs check-in cards for returning pilots. The original picture stays where you left it.',
    shift: true, bench: 'Wire a private check-in line for the pilots.', benefit: 'repair', label: 'Flight desk',
    done: 'The receiving desk now gets a return time before each pilot leaves.',
    reply: 'When a pilot misses the return time we know who to call. We used to ask around the canteen.',
    other: 'Six return times in the book. The pilots chose their own contacts. No image needed.'
  },
  {
    id: 'hauler', system: 'crosswind', from: 'crosswind-third-light', home: 'crosswind-lorn', faction: 'meridian',
    enabled: g => stories(g)?.dispatch.decision === 'relief', title: 'Six names on the sheet',
    cargo: 'four reconditioned starter cells', quantity: 4, ask: 'Orsa got the first shipment. Rafi needs a secondhand starter bank.',
    ore: 5, bench: 'Rebuild the cooperative’s starter bank.', benefit: 'repair', label: 'Rafi’s cooperative',
    done: 'Rafi’s hauler is running. Six drivers can work again. Their missed pay is still on the ledger.'
  },
  {
    id: 'heat', system: 'crosswind', from: 'crosswind-lorn', home: 'crosswind-orsa', faction: 'freewake',
    enabled: g => stories(g)?.dispatch.decision === 'hauler', title: 'Rafi’s reserved slot',
    cargo: 'three refurbished heating cells', quantity: 3, ask: 'The hauler took the first cells. Bren needs the next batch at Thawline.',
    ore: 4, bench: 'Rebuild the refuge’s spare cells.', benefit: 'rest', label: 'Thawline night crew',
    done: 'Bren retired the heat rota. The first cold night is still marked on it.'
  },
  {
    id: 'carrier', system: 'crosswind', from: 'crosswind-third-light', home: 'crosswind-orsa', faction: 'freewake',
    enabled: g => stories(g)?.evacuation.stage === 'done', title: 'Oren’s empty carrier',
    cargo: 'two folding animal pens', quantity: 2, ask: 'Oren’s neighbour found his cat. Reception needs room for animals off the next shuttle.',
    shift: true, bench: 'Set up the spare animal bays.', benefit: 'rest', label: 'Thawline reception',
    done: 'Oren put the empty carrier away. His cat is asleep on his good shirt.'
  }
];

const requestById = new Map(requests.map(r => [r.id, r]));
const relevant = (game, r) => r.system === game.state.systemId && (books(game)?.[r.id]?.via || r.enabled(game));
const forHere = game => requests.filter(r => relevant(game,r));
const atHome = (game,r) => r.home === (game.state.exploration?.bodyId || game.state.locationId);
const stamp = (game,r) => books(game)?.[r.id];
function result(game,r) {
  const record = stamp(game,r);
  if (record?.via) return record.via;
  if (r.supplierAfter && record && clock(game) >= record.opened + r.supplierAfter && !held(game,r.id)) return 'supplier';
  return null;
}
const free = (game,r) => !result(game,r) && !held(game,r.id);

export function initializeLife(game, raw = {}) {
  const records = game.state.narrative.localLife = {};
  for (const r of requests) {
    const item = raw?.[r.id];
    if (item && Number.isFinite(item.opened)) {
      const opened = Math.min(clock(game),Math.max(0,item.opened));
      const via = ['crew','delivery','work','mining'].includes(item.via) ? item.via : null;
      records[r.id] = via ? {opened, via} : {opened};
    } else if (r.enabled(game)) records[r.id] = {opened:clock(game)};
  }
}

export function openLifeRequests(game) {
  const records = books(game);
  if (records) for (const r of forHere(game)) records[r.id] ??= {opened:clock(game)};
}

function standing(game,r) {
  const sponsor = r.system === 'crosswind' ? game.warzoneFaction?.() : game.state.narrative?.pledge;
  return r.faction === sponsor || (game.state.rep?.[r.faction] || 0) >= 30;
}
function specialist(game) {
  return game.canUseOwnShipHere?.() && game.livingCrew?.find(c => c.role === 'engineer');
}
function close(game,r,via) {
  if (!books(game) || stamp(game,r)?.via) return;
  books(game)[r.id] = {opened: stamp(game,r)?.opened ?? clock(game), via};
  if (r.system === 'crosswind') {
    const s = stories(game);
    if (r.id === 'carrier') s.evacuation.pets = true;
    else s.dispatch.followup = via;
    s.revision++;
  }
  for (const id of [r.contact,r.second].filter(Boolean)) {
    const rel = game.state.narrative.relations[id] ??= {trust:0,memories:[]};
    // One introduction can be recovered. No unlimited reputation source.
    rel.trust = r.id === 'carbon' ? Math.max(-4,rel.trust) : Math.min(20,rel.trust+1);
    rel.memories = [...rel.memories,{text:r.done,at:Math.round(clock(game))}].slice(-6);
  }
  game._log?.(r.title,r.done,'job');
}

function handoff(game,r) {
  const destination = game.system.bodies.find(b => b.id === r.home);
  if (!destination || game.portAccess?.(destination)?.ok === false) return null;
  const bonus = standing(game,r) ? 20 : 0;
  const note = bonus ? ' Sponsor adds 20 cr to base pay.' : '';
  const description = r.ask + ' Deliver ' + r.cargo + ' to the exchange at ' + names[r.home] + '.' + note;
  return {lifeId:r.id, title:r.title, description, targetBody:r.home, targetSystem:r.system, faction:r.faction,
    goal:1, oreCost:0, reward:145+bonus, icon:'parcel', type:'delivery'};
}

// Reuse a shift only if it has not been signed. The local fallback stays
// free. Workshop orders are alternatives to freighting the same one-off item.
export function localJobs(game,body,definitions) {
  if (game.state.openingMission?.status === 'active') return definitions;
  const extras = [], work = definitions.find(d => d.type === 'work');
  for (const r of forHere(game).filter(r => free(game,r))) {
    if (body.id === r.from) {
      const load = handoff(game,r);
      if (load) extras.push({...load,id:'local:'+r.id+':delivery'});
    }
    if (body.id !== r.home) continue;
    if (r.shift && work && !work.lifeId && !game.state.missions.some(m => m.id === work.id)) {
      Object.assign(work,{lifeId:r.id,title:'An honest shift · '+r.title,faction:r.faction,
        description:r.bench+' Repair three service panels and return to the exchange. No ship or fee.'});
    } else if (r.ore && game.ownsShip) {
      const engineer = specialist(game), cost = r.ore - (engineer ? 1 : 0);
      extras.push({id:'local:'+r.id+':ore:'+cost, lifeId:r.id, type:'mining', goal:cost, oreCost:cost,
        title:r.title+' · workshop', reward:cost*20, faction:r.faction, targetBody:r.home, targetSystem:r.system, icon:'ore',
        description:r.bench+' Bring '+cost+' ore to this exchange.'+(engineer?' Your engineer can reuse one fitting.':'')});
    }
  }
  // Never replace or redirect signed work, even after relaunch or a new chapter.
  return [...extras,...definitions.map(d => game.state.missions.find(m => m.id === d.id) || d)];
}

export function completeLifeJob(game,job) {
  const r = requestById.get(job.lifeId);
  if (r && r.home === job.targetBody && r.system === job.targetSystem && job.status === 'completed') close(game,r,job.type);
}

// One freight slot on the employer board can carry this captain's request.
// A superseded quote gets a different ID, even at the same work serial.
export function localFreight(game,origin,ports,offer) {
  if (offer.familyId !== 'freight' || !origin || game.state.openingMission?.status === 'active') return offer;
  const r = forHere(game).find(r => r.from === origin.id && free(game,r) && ports.some(b => b.id === r.home));
  if (!r) return offer;
  const load = handoff(game,r), dest = ports.find(b => b.id === r.home);
  if (!load || !dest) return offer;
  const note = 'Check the manifest for '+r.cargo+' and sign the receipt at '+dest.name+'.';
  return {...offer, lifeId:r.id, offerId:offer.offerId+':'+r.id+':'+load.reward, seed:offer.seed+':'+r.id,
    title:r.title, cargo:r.cargo, quantity:r.quantity, destinationId:r.home, destinationName:dest.name,
    routeName:origin.name+' → '+dest.name+' → return', description:r.ask+' '+note, task:note,
    reward:Math.round(load.reward*(game.characterEffects?.jobRewards || 1))};
}

export function completeLifeFreight(game,contract) {
  const a = contract?.assignment, r = requestById.get(a?.lifeId);
  if (!game || !r || contract.outcome !== 'completed' || !a.visitedDestination || !a.delivered ||
      contract.origin.bodyId !== r.from || a.destinationId !== r.home || contract.origin.systemId !== r.system) return;
  close(game,r,'crew');
}

export function lifeServiceBenefit(game,action) {
  if (action !== 'repair' && action !== 'rest') return null;
  if (action === 'rest' && game.state.locationId === 'bastion' && chose(game,'people:bastion:borrowed-heater:second'))
    return {multiplier:.8,label:'Bastion night shift'};
  for (const r of forHere(game)) {
    const via = result(game,r);
    if (atHome(game,r) && via && via !== 'supplier' && r.benefit === action)
      return {multiplier:.8,label:r.label};
  }
  return null;
}

function direction(game,r) {
  if (held(game,r.id)) return r.title+' · Your assignment is on the books.';
  const source = names[r.from], home = names[r.home];
  if (!r.shift && game.ownsShip === false) return r.title+' · Take a freight watch at '+source+' for '+home+'.';
  const alt = r.shift ? 'a panel shift' : 'a workshop order';
  return r.title+' · Freight from '+source+' or '+alt+' at '+home+'.';
}
export function localLifeSummary(game) {
  if (!game.state.narrative || game.state.openingMission?.status === 'active') return [];
  const rows = [];
  for (const r of forHere(game)) {
    const via = result(game,r);
    if (!via) rows.unshift(direction(game,r));
    else if (via === 'supplier') rows.push(r.supplier);
    else rows.push(r.done+(r.benefit ? ' '+names[r.home]+(r.benefit === 'rest' ? ' infirmary' : ' repairs')+' −20%.' : ''));
  }
  if (game.state.systemId === 'nacre' && chose(game,'people:bastion:borrowed-heater:second'))
    rows.push('Both rooms have heat. Bastion Three infirmary −20%.');
  return rows;
}

export function localLifeNews(game,entity) {
  if (!game.state.narrative || game.state.openingMission?.status === 'active') return null;
  const id = entity?.data?.contactId || String(entity?.id || '').replace(/^quest:/,'');
  if (id === 'silas-voss' && silasRefusal(game)) return silasRefusal(game);
  const here = forHere(game);
  for (const r of here.filter(r => !result(game,r))) {
    if (r.contact === id || r.second === id) {
      if (held(game,r.id)) return 'I saw your name on the work order. We’ll keep the receiving desk open.';
      if (r.id==='heater') {
        const room=chose(game,'people:bastion:borrowed-heater:visitors')?'staff room':'waiting room';
        return 'We’re still passing blankets round the '+room+'. Ward has a heater on the freight list. The workshop here could rebuild one too.';
      }
      if (r.id==='bracket') return id===r.contact
        ? 'Kettle has the right bracket for the pump. Bring it over, or give the workshop here some metal to make one.'
        : 'I want my next reading and Mara wants a steady gauge. Kettle’s got a spare bracket on the freight board.';
      if (r.id==='quiet') return 'The next joint test is coming up. We could split the circuits on a panel shift here, or get dampers from Kettle.';
      if (r.id==='copies') return 'We need a way for returning pilots to check in. Blank cards from Ward will do. Or help wire the line on a shift here.';
      if (r.id==='relief') return 'The next person who covers supper should get paid for it. Help wire the clock on a panel shift, or bring a spare from Morrow.';
      return direction(game,r);
    }
    if (r.from === game.state.locationId && ['broker','dockworker','courier'].includes(entity?.role)) return direction(game,r);
  }
  for (const r of here) {
    if (id !== r.contact && id !== r.second) continue;
    const via = result(game,r);
    if (!via || (r.id === 'carbon' && game.state.narrative.quests?.rusk_ledger)) continue;
    if (via === 'supplier') return r.supplier;
    if (game.state.narrative.relations?.[id]?.memories?.at(-1)?.text !== r.done) continue;
    return id === r.second ? r.other : r.reply;
  }
  if (['earth-sef','doctor-sef'].includes(id) && chose(game,'people:bastion:borrowed-heater:second') && game.state.narrative.relations?.[id]?.memories?.at(-1)?.text?.includes('spare heater'))
    return 'Both rooms are warm. We stopped writing the heater’s name on the shift sheet.';
  return null;
}

// Presentation reads the same reservation and carrier clock as the boards.
export function heaterRooms(state) {
  if (!state) return [];
  const game={state}, side=choice(game,'people:bastion:borrowed-heater:');
  if (!side) return [];
  if (side==='second' || result(game,requestById.get('heater'))) return ['CLINIC','OFF WATCH'];
  return side==='staff' ? ['OFF WATCH'] : ['CLINIC'];
}
