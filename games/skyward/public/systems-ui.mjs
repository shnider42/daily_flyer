import {availableLoadouts,loadoutStores,getAircraftSystemStatus} from './aircraft-systems.mjs';
import {regionOf} from './theater-regions.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const percent=v=>Math.round(Math.max(0,Math.min(1,Number(v)||0))*100);
export function operationGroup(mission){return mission.crisis?'crisis':mission.bossEncounter?'bosses':mission.theater?'theater':mission.goal?.task==='passenger'?'passenger':'challenges';}
export function loadoutChoiceMarkup(aircraft,selected='balanced'){
  return availableLoadouts(aircraft).map(choice=>`<option value="${esc(choice.id)}"${choice.id===selected?' selected':''}>${esc(choice.label)} · ${esc(choice.role)}</option>`).join('');
}
export function loadoutDescription(aircraft,id){
  const options=availableLoadouts(aircraft),choice=options.find(o=>o.id===id)||options[0],stores=loadoutStores(aircraft,choice.id);
  const equipment=[stores.ammo?`${stores.ammo} cannon rounds`:'',stores.missiles?`${stores.missiles} missiles`:'',stores.bombs?`${stores.bombs} bombs`:''].filter(Boolean).join(' · ');
  return `${choice.summary}${equipment?' '+equipment+'.':''}`;
}
export function systemsReadoutMarkup(player,aircraft){
  const state=getAircraftSystemStatus(player,aircraft);
  return `<span class="systems-loadout">${esc(state.label)} <small>${esc(state.role)}</small></span><div class="systems-components">${state.components.map(c=>`<span data-state="${esc(c.status)}"><small>${esc(c.label)}</small><b>${c.percent}%</b><i style="--integrity:${c.percent}%"></i></span>`).join('')}</div>${state.warning?`<strong class="systems-warning">${esc(state.warning)}</strong>`:''}<small class="energy-status">${state.energy.afterburner?'AFTERBURNER · ':''}${esc(String(state.energy.trend||'steady').replace(/_/g,' ').toUpperCase())}${state.energy.heat>.35?' · ENGINE HEAT '+percent(state.energy.heat)+'%':''}</small>`;
}
export function theaterReadoutMarkup(sim){
  const battle=sim.battlefield,boss=(sim.bosses||[]).find(b=>!['escaped','destroyed'].includes(b.phase));
  let html='';
  if(battle){
    const units=(sim.targets||[]).filter(t=>t.battlefield&&t.friendly&&t.health>0&&t.role!=='carrier');
    html+=`<div class="battle-facts"><span>${units.length} ALLIED UNITS</span>${Number.isFinite(battle.convoyProgress)?`<span>CONVOY ${percent(battle.convoyProgress)}%</span>`:''}${battle.signalJammed?'<span class="jammed">SIGNAL DEGRADED</span>':''}${battle.airfieldCaptured?'<span>AIRFIELD SECURED</span>':''}</div>`;
    if(battle.outcome)html+=`<p class="battle-outcome">${esc(String(battle.outcome).replace(/_/g,' '))}</p>`;
  }
  if(boss){
    html+=`<div class="boss-heading"><strong>${esc(boss.label||'Heavy contact')}</strong><span>${esc(String(boss.phase||'engaging').replace(/_/g,' '))}</span></div><div class="boss-components">${(boss.components||[]).map(c=>{const dead=c.disabled||c.health<=0;return `<span data-disabled="${dead}" class="${sim.targetId===c.id?'selected':''}"><small>${esc(c.label)}</small><b>${dead?'OFFLINE':percent(c.health/Math.max(1,c.maxHealth))+'%'}</b></span>`;}).join('')}</div>`;
  }
  return html;
}
export function theaterBriefMarkup(mission){
  if(mission.crisis)return '';
  const region=regionOf(mission);if(!region)return '';
  return `<div class="theater-brief" data-region="${esc(region.id)}"><span class="theater-stamp">${esc(mission.bossEncounter?'HEAVY CONTACT':'LIVE OPERATION')}</span><h3>${esc(region.label)}</h3><p>${esc(region.description)}</p><p class="small-note">${mission.bossEncounter?'Target individual systems. Disabled weapons and engines change the encounter.':'The ground battle continues while you fly. Your priorities change its outcome.'}</p></div>`;
}
