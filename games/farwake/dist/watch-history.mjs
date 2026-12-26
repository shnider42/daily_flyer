/** A watch belongs to a physical vessel. Keep its rare incidents on that hull.
 * Nothing below rolls once per frame, spends a reward, or creates a hostile. */
import { getShipClass } from './fleet.mjs';
import { getGunneryBatteries } from './gunnery-batteries.mjs';
import { clearInteriorShot } from './deck-watch.mjs';
import { cabinLayout } from './interior-layouts.mjs';
import { moveCrewMember } from './crew-damage-control.mjs';
import { politicalContext } from './politics.mjs';

const fraction = key => {
  let n=2166136261;
  for (const c of key) n=Math.imul(n^c.charCodeAt(0),16777619);
  n=Math.imul(n^(n>>>16),0x7feb352d); n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
};
const available = m => m?.health>0 && !m.down && !m.incapacitated && !m.dead && !m.serviceCrew &&
  !['reserve','dead','missing','released','ashore','unconscious','captured','incapacitated'].includes(m.status);
const names={freewake:'Freewake',meridian:'Meridian',lantern:'Lantern',cinder:'Cinder',concord:'Continuity'};
const factionIds=Object.keys(names);
const stories = game => game._watchCaptain?.state || game.state;
const close = (a,b,range) => Math.hypot(a.x-b.x,a.y-b.y)<range;
const alive = e => e.hp>0&&!e.disabled&&!e.surrendered&&!e.capturedBy&&!e.promotedVesselId&&!e.canonicalVesselId;
function suspend(m,h){m.compromised=true;m.bypassHull=h.id;}
function release(m){delete m.compromised;delete m.bypassHull;}
const guard = crew => crew.find(m=>available(m)&&m.role==='security'&&!m.compromised);
const ties = (s,member) => factionIds[Math.floor(fraction(s.seed+'|first-employer|'+member.id)*factionIds.length)];
const spoken = (s,m) => s.conversations?.people?.find(p=>p.id==='crew:'+m.id)?.count || 0;
const firstEmployer = {
  freewake:'My first pay came from a Freewake co-op. We voted on wages. The night shift always lost.',
  meridian:'I learned this job on a Combine packet boat. Every minute at the dock went on somebody’s bill.',
  lantern:'Lantern paid for my first crossing. I still have to stop myself logging every little sound.',
  cinder:'I apprenticed with a Cinder salvage crew. The captain kept the first bolt off every wreck.',
  concord:'My first shift was on a Continuity tender. People were still waiting at the ramp when we ran out of bunks.'
};
export function shipmateNews(game,entity) {
  if(entity?.type!=='crew'||!entity.data?.crewId)return null;
  const s=game.state, m=(s.interior?.location?.crew || s.crew || []).find(x=>x.id===entity.data.crewId);
  if(!available(m))return null;
  const caseFile=s.ship.watchIncident;
  if(caseFile?.memberId===m.id){
    if(caseFile.phase==='warning')return 'The bypass is mine. I couldn’t let us keep shooting at that ship.';
    if(caseFile.phase==='tripped'||caseFile.phase==='isolated')return 'I knew people on the other side of that fight. I should have told you before we took the job.';
  }
  const home=ties(s,m);
  if(!spoken(s,m))return firstEmployer[home];
  if(s.systemId==='crosswind'){
    const side=game.warzoneFaction?.();
    if(!side)return 'No colors on our hull. That buys us some room here. It won’t stop a stray shot.';
    if(side!==home&&['freewake','meridian'].includes(home))return 'I used to work that route for '+names[home]+'. Give them a chance to pull away if you can.';
    if(s.warzoneStories?.dispatch?.decision==='relief')return 'I heard the sleeping hall on Orsa has heat again. That was our load.';
    if(s.warzoneStories?.dispatch?.decision==='hauler')return 'Rafi got the hauler moving. He’s keeping space on the next run for the refuge.';
  }
  if(s.ship.lastDefense?.witnesses?.includes(m.id))return 'That last boarding at '+s.ship.lastDefense.place+' stayed with me. I check the inner hatch twice now.';
  if(m.role==='quartermaster' && m.crewDuty?.ready)return (s.cargo?.ore||0)<1?'No spare ore in the hold. We can put out a fire, but a breach will need a patch.':'I’ve set aside the patch tools. We have '+s.cargo.ore+' ore in the hold.';
  return null;
}
// A stable appetite for risk per raider and hull. A genuine target has to be
// within range with its shields down for the entire warned approach.
export function wantsPrize(game,enemy) {
  if(!enemy.id?.includes(':raider:')&&!enemy.directorEventId)return true;
  const s=stories(game),hull=game.state.ship,party=game.state.crew||[];
  if(game._watchAttended===false||game.state.npcContract?.navy?.training)return false;
  let chance=.29;
  if(getShipClass(hull.classId).berths>=9)chance-=.07;
  if(guard(party))chance-=.09;
  if((game.state.cargo?.ore||0)>=6||game.state.cargo?.crystal>0)chance+=.14;
  if(hull.hull<hull.maxHull*.5)chance+=.09;
  if((s.rep?.[enemy.faction]||0)>15)chance-=.12;
  if((s.rep?.[enemy.faction]||0)<-15)chance+=.09;
  if(s.narrative?.pledge===enemy.faction)chance-=.12;
  if(enemy.directorEventId){
    const event=politicalContext(game._watchCaptain||game);
    if(event?.active&&event.armed&&event.eventId===enemy.directorEventId)
      chance+=event.allegiance===enemy.faction?-.18:event.alignment==='supporter'?.12:0;
  }
  return fraction([s.seed,hull.id,enemy.id,'take-prize'].join('|'))<Math.min(.68,Math.max(.035,chance));
}

export function grappleFactor(game,enemy){
  if(!game?.state?.ship)return 1;
  const s=stories(game),crew=game.state.crew||[],relation=s.narrative?.relations||{};
  let factor=getShipClass(game.state.ship.classId).berths>=9?.80:1;
  if(guard(crew))factor*=.72;
  if(s.warzoneStories?.evacuation?.stage==='done')factor*=.82;
  if((s.rep?.[enemy.faction]||0)<-20)factor*=1.24;
  if((relation['commissioner-ryn']?.trust||0)>=3&&enemy.faction==='meridian')factor*=.78;
  if(s.warzone?.hostileFactions?.includes(enemy.faction))factor*=1.2;
  return Math.min(1.5,factor);
}

const report = (game,text) => game._event('crew-duty',{category:'security',vesselId:game.state.ship.id,text});
function resolve(game,phase,reason){
  const h=game.state.ship, incident=h.watchIncident;
  if(incident?.phase!=='warning')return false;
  const member=game.state.crew.find(m=>m.id===incident.memberId);
  incident.phase=phase; incident.standDown=60;incident.text=reason;delete incident.remaining;delete incident.travelLeft;
  if(member)suspend(member,h);
  if(phase==='tripped'){
    h.energy=Math.min(h.energy,Math.max(8,h.energy-32));
    h.gunneryCooldowns||={};
    for(const b of getGunneryBatteries(h))h.gunneryCooldowns[b.id]=Math.max(h.gunneryCooldowns[b.id]||0,6);
  }
  report(game,reason);
  game._log('Engineering review',reason,'boarding');
  return true;
}
export function isolateBypass(game) {
  const s=game.state,h=s.ship;
  if(s.person.down||s.person.health<=0||s.npcContract?.active||h.hull<=0||h.impoundedBy||
    !(s.mode==='ship'||s.interior?.kind==='ship'&&s.interior.location?.vesselId===h.id))return game._fail('Reach the affected ship first.','location');
  if(!resolve(game,'isolated','You isolated the bypass. '+h.watchIncident?.name+' has been relieved of duty for one minute.'))return game._fail('There is no open bypass on this ship.','inactive');
  return game._ok({text:h.watchIncident.text});
}

// Only a real opposing ship currently targeting the player or on their deck.
// Neutral passage and mere proximity to fleets never select a disloyal crewman.
function opponent(game,source){
  const {ship,systemId,boarding}=game.state;
  if(systemId!=='crosswind')return null;
  const side=game.warzoneFaction?.();
  if(!['meridian','freewake'].includes(side))return null;
  const rival=side==='freewake'?'meridian':'freewake';
  return game.system.enemies.find(e=>e.warzone&&e.faction===rival&&alive(e)&&
    ((source && e.id===source && close(ship,e,1200))||
    (boarding?.phase==='active'&&boarding.kind==='defense'&&e.id===boarding.targetId)||
    (e.targetVesselId===(game.netVesselId||ship.id)&&e.warzoneTargetKind==='player'&&close(ship,e,850))));
}
function volunteer(game,enemy){
  const s=stories(game),h=game.state.ship;
  // One test for the whole hull per side, independent of crew size or time
  // spent fighting. The cutoff is an upper bound, not a per-tick probability.
  const n=fraction([s.seed,h.id,enemy.faction,'divided-watch'].join('|'));
  if(n>=.014)return null;
  let threshold=.010;
  if(s.warzoneStories?.evacuation?.stage==='done')threshold*=.35;
  if((s.rep?.[enemy.faction]||0)<-24)threshold+=.004;
  if(s.narrative?.quests?.cold_chain_aftercare?.status==='completed')threshold*=.5;
  const crew=game.state.crew.filter(m=>available(m)&&!m.compromised);
  if(crew.length<4||h.hull<h.maxHull*.25)return null;
  return crew.find(m=>['quartermaster','engineer','scientist'].includes(m.role)&&!m.damageControlJob&&
    ties(s,m)===enemy.faction&&m.health>=m.maxHealth*.7&&n<threshold/(1+spoken(s,m))) || null;
}
export function stepWatch(game,dt,ctx={}){
  const s=game.state,h=s.ship,c=h.watchIncident;
  const aboard=ctx.crewPresent??(s.mode==='ship'||s.interior?.kind==='ship'&&s.interior.location?.vesselId===h.id);
  // Changing hulls or re-embarking after a stand-down must never strand a
  // reassigned specialist in a suspended state.
  for(const m of s.crew)if(m.bypassHull&&(m.bypassHull!==h.id||m.id!==c?.memberId||!(c.phase==='warning'||c.standDown>0)))release(m);
  if(!aboard || h.hull<=0 || h.unowned || h.impoundedBy || s.npcContract?.active || ctx.externalConflict)return;
  if(c&&c.phase!=='warning'){
    if(c.standDown>0){
      c.standDown=Math.max(0,c.standDown-dt);
      if(!c.standDown){
        for(const m of [...s.crew,...(h.casualCrew?.records||[])])if(m.id===c.memberId&&m.bypassHull===h.id)release(m);
        report(game,c.name+' is cleared for supervised work. The engineering report stays on file.');
      }
    }
    return;
  }
  if(!c){
    if(s.boarding?.phase==='active' && s.boarding.kind!=='defense')return;
    if(s.systemId!=='crosswind'||s.crew.length<4||ctx.docked||game.isTestMode||game._sharedWorld&&!game._watchCaptain)return;
    game._nextWatchCheck=(game._nextWatchCheck||0)-dt;
    if(game._nextWatchCheck>0)return;
    game._nextWatchCheck=1;
    const enemy=opponent(game),member=enemy&&volunteer(game,enemy);
    if(!member)return;
    suspend(member,h);
    h.watchIncident={phase:'warning',source:enemy.id,memberId:member.id,name:member.name,faction:enemy.faction,remaining:18,travelLeft:48,
      text:member.name+' is bypassing the weapons bus for '+names[enemy.faction]+'. Cut the bypass in Crew & comms.'};
    report(game,h.watchIncident.text);
    return;
  }
  const m=s.crew.find(m=>m.id===c.memberId);
  if(!available(m)||ctx.docked||s.boarding?.phase==='active'&&s.boarding.kind!=='defense'||s.systemId!=='crosswind'||!opponent(game,c.source)){
    resolve(game,'aborted',c.name+' abandoned the bypass. No systems were lost.');return;
  }
  suspend(m,h);
  const layout=cabinLayout(h.classId),dest=layout.stations.engineering;
  const reached=moveCrewMember(m,h,dest,dt,{range:36});
  m.activity=reached?'Rerouting weapons power':'Heading for the power bus';
  const body=s.boarding?.kind==='defense'&&s.boarding.phase==='active'&&s.boarding.allies.find(a=>a.crewId===m.id);
  if(body)Object.assign(body,{x:m.x,y:m.y});
  // Decks vary in size. Allow the operator to reach engineering, leaving
  // at least six seconds at the panel and eighteen seconds overall.
  c.travelLeft=Math.max(0,(c.travelLeft??48)-dt);
  c.remaining=Math.max(reached?0:6,c.remaining-dt);
  if(!reached&&c.travelLeft<=0){
    resolve(game,'aborted',c.name+' failed to reach the controls. The bypass is closed.');return;
  }
  const security=guard(s.crew);
  if(c.remaining<8&&security&&clearInteriorShot(layout,security,m,60)&&s.boarding?.phase!=='active'){
    resolve(game,'isolated',security.name+' intercepted '+c.name+' at the power bus. Weapons remain online.');return;
  }
  if(c.remaining<=0)resolve(game,'tripped',c.name+' drained the weapons bus. Batteries reset in six seconds.');
}

// Physical stations produce brief, optional reports. No auto-scanning,
// evidence credit, or names from undiscovered sites.
export function workingWatch(game){
  const s=game.state,ship=s.ship,lines=[];
  if(s.mode!=='ship'&&s.interior?.kind!=='ship'||s.npcContract?.active)return lines;
  const roster=s.interior?.location?.crew||s.crew||[];
  const atPost=role=>roster.find(m=>m.role===role&&available(m)&&!m.compromised&&m.crewDuty?.active&&m.crewDuty.ready&&m.crewDuty.vesselId===ship.id);
  const science=atPost('scientist'),stores=atPost('quartermaster');
  if(science){
    const near=game.system?.signals?.filter(t=>!t.scanned&&!t.hidden&&!t.earthCampaign&&close(t,ship,ship.scanRange||235)).length||0;
    const dangerous=game.system?.enemies?.filter(t=>alive(t)&&t.targetVesselId===ship.id&&close(t,ship,850)).length||0;
    lines.push(science.name+' · '+(dangerous?dangerous+' ship'+(dangerous===1?' is':'s are')+' targeting us nearby.':near?near+' unread signal'+(near===1?'':'s')+' in scan range.':'No new signal in immediate scan range.'));
  }
  if(stores){
    const holes=(ship.damageControl?.sections||[]).filter(s=>s.breach>0).length;
    const ore=s.cargo?.ore||0;
    lines.push(stores.name+' · '+ore+' ore in the hold. '+(holes>ore?'Short '+(holes-ore)+' ore for the current breaches.':holes?'Enough material for the current breaches.':ore?'One unit per hull patch.':'Get ore before we need to patch a breach.'));
  }
  return lines;
}
