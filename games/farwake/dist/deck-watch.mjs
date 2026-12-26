/** One person, one position and one job. Station specialists and boarding
 * actors share the same deck on defense. Assaults are on the other hull. */
import { isCabinWalkable } from './interior-layouts.mjs';
import { moveCrewMember, crewMovementStatus } from './crew-damage-control.mjs';

const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const living = person => person?.health > 0 && !person.dead && !person.down && !person.incapacitated
  && !['dead','reserve','released','missing','ashore','incapacitated','unconscious','captured'].includes(person.status);
export const crewMemberAvailable = member => living(member) && !member.compromised;
export function defenseWatch(game, context) {
  const { boarding, ship, npcContract } = game.state;
  return boarding?.phase === 'active' && boarding.kind === 'defense' && boarding.vesselId === (game.netVesselId || ship.id)
    && !npcContract?.active && !context.externalConflict && !game._navyCrewInCombat && ship.pvp?.phase !== 'active'
    && Array.isArray(boarding.allies) && Array.isArray(boarding.enemies);
}

export function clearInteriorShot(layout, a, b, range=Infinity) {
  const d = distance(a,b);
  if (!(d <= range)) return false;
  const steps = Math.max(1, Math.ceil(d/6));
  for (let i=1;i<steps;i++) if (!isCabinWalkable(layout,a.x+(b.x-a.x)*i/steps,a.y+(b.y-a.y)*i/steps,1)) return false;
  return true;
}

/** The boarding pose is authoritative between ticks, including on restore.
 * Nearby attackers interrupt jobs. A gunner with no external threat can
 * join the defenders instead of watching an empty radar. */
export function prepareDefense(game, layout, outside) {
  const { boarding, crew } = game.state, released = new Set();
  const actors = new Map(boarding.allies.map(actor => [actor.crewId,actor]));
  for (const member of crew) {
    const actor = actors.get(member.id);
    if (!actor || !crewMemberAvailable(member)) { released.add(member.id); continue; }
    member.x = actor.x; member.y = actor.y;
    if ((member.role === 'gunner' && !outside) || boarding.enemies.some(e => e.health > 0 && clearInteriorShot(layout, actor, e, 122))) released.add(member.id);
  }
  return released;
}

function setDuty(member, ship, label, ready, item) {
  member.crewDuty = { kind: member.role, active: true, vesselId: ship.id, label, ready };
  member.activity = label;
  member.life = { activity: member.moving ? 'walking' : ready ? 'working' : 'waiting', label, item, duty: 'deck-watch' };
}
function stopWatch(member) {
  if (member.life?.duty === 'deck-watch') {
    member.moving = false; member.activity = 'Standing by'; delete member.life;
    if (member.crewDuty) member.crewDuty.active = false;
  }
}
function goToPost(member,ship,post,dt,name,task,item) {
  const ready = moveCrewMember(member,ship,post,dt,{range:30});
  setDuty(member,ship,ready ? task : crewMovementStatus(member) === 'blocked' ? 'Route blocked' : 'Moving to '+name,ready,item);
}
function patients(game, layout) {
  const candidates = [];
  const add = (id, person, point, name) => {
    if (living(person) && person.health < (person.maxHealth || 100)*.8 && Number.isFinite(point?.x) && Number.isFinite(point?.y))
      candidates.push({ id, person, point, name, ratio: person.health/(person.maxHealth||100) });
  };
  for (const member of game.state.crew) add(member.id,member,member,member.name);
  for (const human of game._damageHumans ?? [game]) {
    const state = human.state;
    if (state.mode !== 'ship' && state.interior?.kind !== 'ship') continue;
    if (state.interior?.kind === 'ship' && state.interior.location?.vesselId && state.interior.location.vesselId !== game.state.ship.id) continue;
    add('human:'+human.playerId,state.person,state.mode === 'ship' ? layout.stations.helm : state.person,human._playerName || state.captainName || 'the captain');
  }
  return candidates;
}

/** Field aid stabilizes a casualty to 80%. Medical consoles and clinics
 * remain useful. Moving patients invalidate close contact and time on task. */
function tend(game, layout, medic, list, dt, report) {
  const {ship} = game.state;
  const score = p => (p.ratio < .4 ? -2 : 0) + p.ratio + Math.min(.4,distance(medic,p.point)/2000)
    + (p.person === medic ? .6 : 0) - (p.id === medic.fieldCare?.id ? .35 : 0);
  list.sort((a,b) => score(a)-score(b));
  const patient = list.shift();
  if (!patient) { delete medic.fieldCare; return false; }
  if (medic.fieldCare?.id !== patient.id) medic.fieldCare={ id: patient.id, time: 0 };
  const job = medic.fieldCare;
  // Chase a moving patient in short legs rather than rebuilding a route every frame.
  if (!job.goal || distance(job.goal,patient.point)>18 || clearInteriorShot(layout,medic,job.goal,27)) job.goal={ x:patient.point.x, y:patient.point.y };
  if (!clearInteriorShot(layout,medic,patient.point,34)) {
    job.time=0;
    moveCrewMember(medic,ship,job.goal,dt,{range:26,speed:58});
    setDuty(medic,ship,crewMovementStatus(medic)==='blocked'?'Route to casualty blocked':'Reaching '+patient.name,false,'medical');
    return true;
  }
  medic.moving=false;
  if (!(ship.energy>=4)) {
    setDuty(medic,ship,'Waiting for medkit charge',false,'medical');
    return true;
  }
  setDuty(medic,ship,'Treating '+patient.name,true,'medical');
  job.time = Math.min(2,(Number.isFinite(job.time)?Math.max(0,job.time):0)+dt);
  if (job.time < 2-1e-6) return true;
  const person=patient.person, before=person.health;
  person.health=Math.min((person.maxHealth||100)*.8,before+10);
  ship.energy-=2; job.time=0;
  if (!patient.id.startsWith('human:')) person.status='injured';
  report({key:'aid:'+medic.id+':'+patient.id,text:medic.name+' gave '+patient.name+' first aid.'});
  return true;
}

export function stepDeckWatch(game, layout, dt, {working, defending, released, report}) {
  const {crew, ship, boarding, npcContract} = game.state;
  let queue;
  for (const [i,member] of crew.entries()) {
    if (member.compromised) {
      const incident=ship.watchIncident;
      member.moving=false; delete member.fieldCare;
      member.activity=incident?.phase==='warning' && incident.memberId===member.id?'Bypassing the weapons bus':'Relieved of duty';
      member.life={activity:'waiting',label:member.activity,duty:'deck-watch'};
      if (member.crewDuty) member.crewDuty.active=false;
      continue;
    }
    if (!working || member.serviceCrew || npcContract?.active || !crewMemberAvailable(member) || released?.has(member.id)) {
      stopWatch(member); delete member.fieldCare; continue;
    }
    if (member.role==='medic') {
      queue ??= patients(game,layout);
      if (tend(game,layout,member,queue,dt,report)) continue;
    }
    if (defending) { stopWatch(member); continue; }
    switch(member.role) {
      case 'medic': goToPost(member,ship,layout.stations.medical,dt,'medical','Infirmary watch','medical'); break;
      case 'security': {
        const atLock = Math.floor((game.state.stats.time+i*29)/120)%2===0;
        goToPost(member,ship,atLock?layout.spawn:layout.stations.security,dt,atLock?'the airlock':'security',atLock?'Checking the airlock':'Security watch','scanner');
        break;
      }
      case 'scientist': goToPost(member,ship,layout.stations.navigation||layout.stations.helm,dt,'navigation','Comparing sensor returns','scanner'); break;
      case 'quartermaster': goToPost(member,ship,layout.manifest||layout.spawn,dt,'the manifest','Checking cargo and berths','ledger'); break;
    }
  }
  if (!defending) {
    // The last human may disconnect mid-fight. Station assistance stops
    // immediately and the existing boarding simulation owns these poses.
    if (boarding?.phase==='active' && boarding.kind==='defense') {
      for (const actor of boarding.allies||[]) { actor.post=null; actor.postItem=null; actor.treating=false; }
    }
    return;
  }
  const roster = new Map(crew.map(m=>[m.id,m]));
  const receiving = new Set(crew.filter(m=>m.role==='medic' && m.crewDuty?.active && m.fieldCare).map(m=>m.fieldCare.id));
  for (const actor of boarding.allies) {
    const m=roster.get(actor.crewId);
    actor.post=null; actor.postItem=null; actor.treating=false;
    if (!crewMemberAvailable(m) || released.has(m.id)) continue;
    const workingJob=m.damageControlJob && ['working','traveling'].includes(m.damageControlJob.phase);
    // A seriously wounded defender waits for the approaching medic unless
    // under direct attack. Working specialists can still hold a safe post.
    if (!(m.crewDuty?.active || workingJob)) {
      if (m.health < (m.maxHealth||100)*.4 && receiving.has(m.id)) {
        actor.post='Waiting for field care'; actor.moving=false; actor.path=[]; actor.pathTimer=0;
      }
      continue;
    }
    actor.x=m.x; actor.y=m.y; actor.moving=m.moving; actor.facing=m.facing||actor.facing;
    actor.post=m.activity; actor.postItem=m.life?.activity==='working'?m.life.item:null; actor.treating=m.role==='medic' && m.crewDuty?.ready;
    actor.path=[]; actor.pathTimer=0;
  }
}

export function deckWatchReport(game, crew) {
  const b=game.state.boarding, defense=b?.kind==='defense'&&b.phase==='active';
  const staff=crew.filter(m=>living(m)&&(m.compromised||['medic','security','scientist','quartermaster'].includes(m.role))).slice(0,12);
  const lines=staff.map(m=>{
    const actor=defense && b.allies?.find(a=>a.crewId===m.id);
    const incident=game.state.ship.watchIncident;
    const relieved=incident?.phase==='warning' && incident.memberId===m.id ? 'Bypassing the weapons bus' : 'Relieved of duty';
    const text=m.compromised?relieved:actor?.post||actor?.assignment||(m.crewDuty?.active?m.crewDuty.label:'Standing by');
    return m.name+' · '+text;
  });
  const threat=defense&&b.enemies?.find(e=>e.health>0 && e.intrusion);
  if(threat)lines.unshift(threat.intrusion);
  return lines;
}

/** Only one intruder can attempt an objective, only while someone covers
 * them. A visible nearby defender interrupts it. No forced outcome. */
export function breachAttempt(game, actor, targets, layout, dt) {
  const {boarding:b,ship} = game.state;
  actor.intrusion=null; actor.tampering=false;
  if (b.kind!=='defense'||actor!==b.enemies[0]||actor.breachDone||b.enemies.every(other=>other===actor||other.health<=0)) return false;
  const military=actor.role==='marine', hijack=actor.role==='hijacker';
  const station=military?'security':hijack?'helm':'engineering', goal=layout.stations[station];
  const name=military?'gunnery':hijack?'the bridge':'engineering';
  if(!goal || b.elapsed>30 || targets.some(person=>clearInteriorShot(layout,actor,person,90))) {
    actor.breachTime=0;return false;
  }
  actor.intrusion='Intruder heading to '+name;
  if(!clearInteriorShot(layout,actor,goal,32)) {
    game._advanceBoardingActor(actor,goal,layout,dt); return true;
  }
  actor.tampering=true;
  actor.intrusion='Stop the intruder at '+name;
  if(!actor.breachWarned) {
    actor.breachWarned=true;
    game._event('crew-duty',{vesselId:ship.id,category:'defense',text:actor.intrusion+'. Get close to interrupt.'});
  }
  actor.breachTime=(actor.breachTime||0)+dt;
  if(actor.breachTime<3.5)return true;
  actor.breachDone=true;actor.tampering=false;actor.intrusion=null;
  if(military) {
    ship.gunneryCooldowns ||= {};
    ship.gunneryCooldowns.fore=Math.max(6,ship.gunneryCooldowns.fore||0);
  } else if(hijack) {
    ship.shield=Math.max(0,ship.shield-20);
  } else ship.energy=Math.max(0,ship.energy-25);
  game._event('crew-duty',{vesselId:ship.id,category:'defense',text:military?'Fore battery jammed for six seconds.':hijack?'Hijacker cut shield power.':'Raider vented the reactor reserve.'});
  return true;
}

export function defenseTarget(ally,enemies,layout) {
  const score = e => distance(e,ally) - (clearInteriorShot(layout,ally,e,150)?140:0) - (ally.role==='security'&&e.intrusion?(e.tampering?320:125):0);
  return enemies.filter(e=>e.health>0).sort((a,b)=>score(a)-score(b))[0];
}
