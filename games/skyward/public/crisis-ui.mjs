const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const count=value=>Math.max(0,Math.trunc(Number(value)||0));
const remaining=value=>Math.max(0,Math.ceil(Number(value)||0));

export function crisisBriefMarkup(mission){
  if(!mission.crisis)return '';
  return `<section class="crisis-brief"><span>A QUIET HORIZON · CHAPTER ${count(mission.crisis.chapter)}/8</span><p>Fly the chapters in order to follow the operation, or select any sortie to practise it. Objectives can change while you are airborne; the current order and urgent countdown stay on the flight view.</p><p class="small-note">Crown Array salvos have a visible warning volume. Leave that volume before it fires. Look away from a bright blast and keep flying toward your escape marker. Flash strength is adjustable in Setup → Sound &amp; view.</p></section>`;
}

export function crisisAlertModel(sim){
  const state=sim?.crisisState;
  if(!state||sim.status!=='flying')return null;
  if(state.alert?.title)return {title:state.alert.title,detail:state.alert.detail||'',kind:state.alert.kind||'info',
    seconds:Number.isFinite(state.alert.seconds)?remaining(state.alert.seconds):null};
  const salvo=(state.hazards||[]).filter(h=>h.phase==='charging').sort((a,b)=>a.remaining-b.remaining)[0];
  if(salvo)return {title:'CROWN ARRAY · EVADE',detail:'Leave the marked volume before the salvo arrives.',kind:'array',seconds:remaining(salvo.remaining)};
  const launch=(state.launches||[]).filter(l=>l.status==='in-flight'||l.status==='waiting').sort((a,b)=>(a.status==='in-flight'?a.impactIn:a.launchIn)-(b.status==='in-flight'?b.impactIn:b.launchIn))[0];
  if(launch){const airborne=launch.status==='in-flight';return {title:airborne?'MISSILE IN FLIGHT':'LAUNCH WINDOW',detail:launch.label||'Follow the current objective.',kind:airborne?'impact':'launch',seconds:remaining(airborne?launch.impactIn:launch.launchIn)};}
  return null;
}

export function crisisReadoutMarkup(sim){
  const state=sim?.crisisState;if(!state)return '';
  const launches=state.launches||[];
  return `<div class="crisis-readout"><strong>A QUIET HORIZON · ${count(sim.mission.crisis.chapter)}/8</strong>${launches.length?`<ul>${launches.map(l=>`<li><span>${esc(l.label||l.id)}</span><b>${esc(l.status==='waiting'?`LAUNCH ${remaining(l.launchIn)}s`:l.status==='in-flight'?`IMPACT ${remaining(l.impactIn)}s`:String(l.status).toUpperCase())}</b></li>`).join('')}</ul>`:''}<p>${esc(state.summary||sim.hint||'Follow flight orders.')}</p></div>`;
}

export function crisisDebriefMarkup(crisis){
  if(!crisis)return '';
  const counts=crisis.counts||crisis,launches=crisis.launches||[];
  const total=key=>Number.isFinite(counts[key])?count(counts[key]):launches.filter(l=>l.status===key).length;
  const names={full:'Objectives secured',partial:'Partial success',escaped:'Aircraft escaped',failed:'Operation incomplete'};
  const counters=[['Prevented launches',total('prevented')],['Missiles intercepted',total('intercepted')],['Detonations',total('detonated')]];
  return `<section class="crisis-debrief"><h3>${esc(names[crisis.outcome]||'Crisis campaign')}</h3>${crisis.summary?`<p>${esc(crisis.summary)}</p>`:''}${counters.some(([,n])=>n)?`<dl>${counters.map(([label,n])=>`<div><dt>${label}</dt><dd>${n}</dd></div>`).join('')}</dl>`:''}</section>`;
}
