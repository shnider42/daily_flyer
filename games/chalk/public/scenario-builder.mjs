import { DEFAULT_SCENARIO_CONFIG, normalizeScenarioConfig, generateScenario, SCENARIO_PRESETS, SCENARIO_MAP_LAYOUTS } from './scenario-generator.mjs';
import { SQUAD_ROLES } from './squad-roles.mjs';
import { VEHICLE_PROFILES } from './vehicle-profiles.mjs';
import { VEHICLE_DIFFICULTY_HELP, VEHICLE_DIFFICULTY_LABELS } from './vehicle-console.mjs';
import { traceTerrainShape } from './terrain-geometry.mjs';
import { traceBattlefieldRoad } from './battlefield-rendering.mjs';

const STORAGE = 'dfe-chalk-random-operations-v1';
const $ = id => document.getElementById(id);
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const MAPS = { urban:'Town', rural:'Farmland', industrial:'Industrial district', river:'River country' };
const LAYOUTS = { auto:'Choose for this terrain', ...Object.fromEntries(SCENARIO_MAP_LAYOUTS.map(layout => [layout.id, layout.label])) };
const MODES = { elimination:'Elimination', sectors:'Sector control', recovery:'Recover & extract', survival:'Hold the line', demolition:'Demolition' };
const LIGHT = { dawn:'Dawn', day:'Day', dusk:'Dusk', night:'Night' };
const GOALS = {
  elimination:'Eliminate the opposing playable squad. Downed soldiers can still be recovered when revival is enabled.',
  sectors:'Control the marked sectors to earn points. The first team to the score limit wins.',
  recovery:'Collect the contested case and bring it to your team’s extraction. The carrier must make it home.',
  survival:'Blue defends the marked position until the clock runs out. Red must overrun the defense or eliminate the defenders.',
  demolition:'Blue must destroy the marked structure or plant a charge with Assist. Red protects the building and can defuse planted charges.'
};
const seed = () => { const values = new Uint32Array(1); if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(values); else values[0] = Date.now() ^ Math.floor(Math.random()*0xffffffff); return values[0] || 1; };
const optionList = (items, value) => Object.entries(items).map(([id,label]) => `<option value="${escape(id)}" ${id === String(value) ? 'selected' : ''}>${escape(label)}</option>`).join('');
const select = (id,label,items,help='') => `<label class="scenario-field" for="sc-${id}"><span>${label}</span><select id="sc-${id}" data-scenario-field="${id}">${optionList(items)}</select>${help ? `<small>${help}</small>` : ''}</label>`;
const slider = (id,label,min,max,step=1,help='') => `<label class="scenario-field scenario-range" for="sc-${id}"><span>${label}<output id="sc-out-${id}" for="sc-${id}"></output></span><input type="range" id="sc-${id}" data-scenario-field="${id}" min="${min}" max="${max}" step="${step}">${help ? `<small>${help}</small>` : ''}</label>`;
const toggle = (id,label,help='') => `<label class="scenario-toggle" for="sc-${id}"><span><strong>${label}</strong>${help ? `<small>${help}</small>` : ''}</span><span class="scenario-switch"><input type="checkbox" id="sc-${id}" data-scenario-field="${id}"><span aria-hidden="true">YES</span></span></label>`;

export function encodeScenario(config) {
  const text = JSON.stringify({version:1,config:normalizeScenarioConfig(config)});
  return btoa(text).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
export function decodeScenario(value) {
  if (typeof value !== 'string' || value.length > 12000) throw new Error('That setup is too long.');
  let code = value.trim();
  if (/^https?:/i.test(code)) code = new URL(code).searchParams.get('scenario') || '';
  let parsed;
  try { parsed = JSON.parse(atob(code.replace(/-/g,'+').replace(/_/g,'/'))); } catch { throw new Error('Paste a Chalk setup link or setup code.'); }
  if (parsed?.version !== 1 || !parsed.config || typeof parsed.config !== 'object' || Array.isArray(parsed.config)) throw new Error('This setup version is not supported.');
  return normalizeScenarioConfig(parsed.config);
}

export class ScenarioBuilder {
  constructor({onDeploy,onHost,onJoin,onOpen,onClose}={}) {
    this.callbacks = {onDeploy,onHost,onJoin,onOpen,onClose};
    this.config = normalizeScenarioConfig(DEFAULT_SCENARIO_CONFIG);
    try { const saved=JSON.parse(localStorage.getItem(STORAGE)||'null'); if(saved) this.config=normalizeScenarioConfig(saved); } catch {}
    this.frame = null; this.generated = null;
    this.mount(); this.sync();
  }
  mount() {
    const dialog = document.createElement('dialog'); dialog.id='scenarioDialog'; dialog.className='scenario-dialog';
    dialog.setAttribute('aria-labelledby','scenarioTitle');
    const presets = Array.isArray(SCENARIO_PRESETS) ? SCENARIO_PRESETS : Object.entries(SCENARIO_PRESETS || {}).map(([id,preset])=>({id,...preset}));
    this.presets = presets;
    dialog.innerHTML = `<header class="scenario-header"><div><p class="eyebrow">STANDALONE / RANDOM OPERATIONS</p><h2 id="scenarioTitle">Build a battle.</h2><p>Choose the rules. Roll the map. Keep a setup you want to play again.</p></div><button type="button" class="close-button" id="scenarioClose" aria-label="Close random operations">×</button></header>
      <div class="scenario-body"><section class="scenario-controls" aria-label="Scenario settings">
      <div class="scenario-starter"><label class="scenario-field" for="scenarioPreset"><span>Start with a preset</span><select id="scenarioPreset"><option value="">Custom operation</option>${presets.map((p,i)=>`<option value="${i}">${escape(p.label||p.name||p.title||p.id)}</option>`).join('')}</select></label><button type="button" id="scenarioSurprise" class="scenario-button">Surprise me</button></div>
      <fieldset><legend>Battle & teams</legend><div class="scenario-grid">
      ${select('playMode','Who is playing?',{solo:'Solo with computer teammates',coop:'Online co-op · civilians welcome',versus:'Online room · teams, civilians & spectators',spectate:'Computers only · watch the battle'},'Online rooms hold 8 people total, with up to 4 soldiers per side. Each person chooses soldier, civilian or spectator in the room.')}
      ${select('observerMode','Observer perspective',{free:'Free camera · see the whole battle',civilian:'Civilian · survive in the battle'},'Move and Run with personal sight and hearing. Death returns you to the free camera. Play with friends creates a room where everyone chooses their own role.')}
      ${select('gameType','Game type',MODES)}
      ${select('team','Your team',{blue:'Blue team',red:'Red team'})}
      ${slider('humansPerTeam','Human soldiers per team',1,4,1,'This limits soldiers on each side. Civilians and spectators use the shared 8-person room capacity instead.')}
      ${toggle('aiFill','Computer teammates','Fill unused playable positions with AI.')}
      ${toggle('revives','Revive wounded soldiers','A teammate must reach the casualty and provide aid.')}
      ${slider('alliedSquads','Additional Blue squads',0,3,1,'Independent computer squads support Blue.')}
      ${slider('enemySquads','Additional Red squads',0,3,1,'Independent computer squads support Red.')}
      </div></fieldset>
      <fieldset><legend>Map & atmosphere</legend><div class="scenario-grid">
      ${select('mapType','Terrain & buildings',MAPS)}
      ${select('mapLayout','Map layout',LAYOUTS,'Choose the road network and geography independently from the terrain and building style.')}
      <p id="scenarioLayoutHelp" class="scenario-vehicle-help"></p>
      ${slider('mapSize','Map size',1800,4200,200,'Bigger maps take longer to cross and use more processing power.')}
      ${select('timeOfDay','Time of day',LIGHT)}
      ${toggle('fogOfWar','Fog of war','Enemies need a clear line of sight to be seen.')}
      ${toggle('civilians','Computer civilians','Residents flee combat and can be caught in crossfire or collapses. Human civilians can join online even when this is off.')}
      ${slider('civilianCount','Computer civilian population',0,24,1)}
      ${toggle('dynamicEvents','Changing battlefield','Periodic battlefield events interrupt the fighting.')}
      ${toggle('suppression','Suppression','Incoming fire affects a soldier’s fighting ability.')}
      </div></fieldset>
      <fieldset><legend>Armor & equipment</legend><div class="scenario-grid">
      ${toggle('vehicles','Vehicles','Armored vehicles can be crewed and destroyed. Forces without human soldiers use computer crews.')}
      ${select('vehicleType','Vehicle type',{mixed:'Mixed armor',tank:'Tanks',apc:'APCs'})}
      ${select('vehicleClass','Armor class',{mixed:'Varied force',recon:'Recon',light:'Light tank',medium:'Medium tank',heavy:'Heavy tank',apc:'Armored personnel carrier'},'Each side has a different chassis for every class. A mixed force draws from the available roster.')}
      ${select('vehicleDifficulty','Vehicle controls',VEHICLE_DIFFICULTY_LABELS,'Crew complexity is separate from the strength of the enemy.')}
      <p id="scenarioVehicleHelp" class="scenario-vehicle-help"></p>
      ${slider('vehicleCount','Vehicles per team',0,2,1)}
      ${select('loadoutPreset','Squad loadouts',{balanced:'Balanced',assault:'Assault',recon:'Recon',heavy:'Heavy weapons',random:'Random loadouts',custom:'Choose each soldier'})}
      ${toggle('friendlyFire','Friendly fire','Bullets and blast damage can hurt teammates.')}
      </div><details class="scenario-vehicle-roster"><summary>Vehicle roster · strengths and tradeoffs</summary><div id="scenarioVehicleRoster" class="vehicle-roster-list"></div></details><details id="scenarioLoadouts"><summary>Choose each soldier’s loadout</summary><div class="scenario-loadouts">${['blue','red'].map(team=>`<div><h4>${team==='blue'?'Blue':'Red'} team</h4>${Array.from({length:4},(_,i)=>`<label for="sc-role-${team}-${i}"><span>Soldier ${i+1}${i===0?' · Command':''}</span><select id="sc-role-${team}-${i}" data-scenario-role="${team}" data-slot="${i}">${optionList(Object.fromEntries(Object.entries(SQUAD_ROLES).map(([id,role])=>[id,role.label])))}</select></label>`).join('')}</div>`).join('')}</div></details></fieldset>
      <fieldset><legend>Goals & end conditions</legend><p id="scenarioGoalHelp" class="scenario-help"></p><div class="scenario-grid">
      ${slider('timeLimit','Time limit',0,3600,60,'0 means no time limit. The selected game type decides the outcome at the deadline.')}
      ${slider('scoreLimit','Sector score to win',5,300,5)}
      ${slider('tickets','Replacement lives per team',0,30,1,'0 means no replacement lives. Revivals use the original soldier’s life.')}
      </div></fieldset>
      <fieldset><legend>Destruction</legend><div class="scenario-grid">
      ${toggle('destruction','Destructible cover','Heavy hits can breach walls and break cover.')}
      ${toggle('buildingCollapse','Buildings can collapse','Repeated heavy impacts across structural bays can bring the building down. Anyone still inside is killed.')}
      ${slider('buildingDurability','Building durability',.5,2,.1,'A game balance multiplier. Supports need distributed explosive damage.')}
      </div></fieldset>
      <fieldset><legend>Off-map support</legend><div class="scenario-grid">
      ${toggle('artillery','Artillery call-ins','Request a delayed barrage at a map location.')}
      ${slider('artilleryBudget','Artillery missions per team',0,10,1,'Barrage requests are finite and have a cooldown.')}
      ${toggle('airSupport','Air support','Two airstrike requests per team, available in the support menu.')}
      ${toggle('reinforcements','Call reinforcements','Request another computer squad while reserves remain.')}
      ${slider('reinforcementLimit','Reserve squads per team',0,5,1)}
      </div></fieldset>
      <details class="scenario-sharing"><summary>Seeds & saved setup</summary><p class="scenario-help">The map seed fixes the terrain. The scenario seed varies the operation. The same setup recreates the starting battle.</p><div class="scenario-grid"><label class="scenario-field" for="sc-mapSeed"><span>Map seed</span><input id="sc-mapSeed" data-scenario-field="mapSeed" type="number" min="1" max="4294967295" inputmode="numeric"></label><label class="scenario-field" for="sc-seed"><span>Scenario seed</span><input id="sc-seed" data-scenario-field="seed" type="number" min="1" max="4294967295" inputmode="numeric"></label></div><div class="scenario-share-actions"><button type="button" id="scenarioCopy" class="scenario-button">Copy setup link</button><button type="button" id="scenarioImport" class="scenario-button">Load pasted setup</button></div><label class="scenario-field" for="scenarioCode"><span>Setup link or code</span><textarea id="scenarioCode" rows="2" maxlength="12000" spellcheck="false" placeholder="Paste a saved setup here"></textarea></label></details>
      </section><aside class="scenario-preview" aria-label="Battle preview"><div class="scenario-preview-sticky"><p class="eyebrow">RECON MAP / PREVIEW</p><canvas id="scenarioMapPreview" width="560" height="448" aria-label="Generated map, team insertions and objectives"></canvas><p class="scenario-map-key"><span>▰ Buildings</span><span>◇ Objective</span><span>B / R Insertions</span></p><h3 id="scenarioPreviewTitle"></h3><p id="scenarioPreviewSummary"></p><dl id="scenarioPreviewRules"></dl><div class="scenario-roll-actions"><button type="button" id="scenarioRerollMap" class="scenario-button">Reroll map</button><button type="button" id="scenarioRerollOrders" class="scenario-button">Reroll orders</button></div><p class="scenario-help">Rerolling orders keeps this terrain. Your yes/no modifiers stay in place.</p><p id="scenarioSizeNote" class="scenario-size-note" hidden>Large battles can cost frame rate on a phone. Start at 2,600 with one extra squad per side.</p></div></aside></div>
      <footer class="scenario-footer"><p id="scenarioMessage" role="status" aria-live="polite">Your setup is saved on this device.</p><div><button type="button" id="scenarioJoin" class="scenario-button">Join room</button><button type="button" id="scenarioHost" class="scenario-button">Play with friends</button><button type="button" id="scenarioDeploy" class="primary-button">DEPLOY SOLO</button></div></footer>`;
    document.getElementById('game').append(dialog); this.dialog=dialog;
    $('scenarioClose').addEventListener('click',()=>this.close());
    dialog.addEventListener('close',()=>this.callbacks.onClose?.());
    dialog.addEventListener('change',event=>{
      if(event.target.dataset.scenarioRole){
        const team=event.target.dataset.scenarioRole,slot=Number(event.target.dataset.slot);
        const loadouts=structuredClone(this.config.loadouts);
        loadouts[team][slot]=event.target.value; this.set({...this.config,loadoutPreset:'custom',loadouts});
      } else if(event.target.dataset.scenarioField) this.readField(event.target);
    });
    dialog.addEventListener('input',event=>{if(event.target.type==='range')this.readField(event.target);});
    $('scenarioPreset').addEventListener('change',event=>{const p=this.presets[Number(event.target.value)];if(event.target.value!==''&&p)this.set({...DEFAULT_SCENARIO_CONFIG,...(p.config||p.settings||p),seed:seed(),mapSeed:seed()});});
    $('scenarioSurprise').addEventListener('click',()=>{
      const p=this.presets[Math.floor(Math.random()*this.presets.length)];
      this.set({...DEFAULT_SCENARIO_CONFIG,...(p?.config||p?.settings||{}),mapType:Object.keys(MAPS)[seed()%4],mapLayout:SCENARIO_MAP_LAYOUTS[seed()%SCENARIO_MAP_LAYOUTS.length].id,timeOfDay:Object.keys(LIGHT)[seed()%4],seed:seed(),mapSeed:seed()});
    });
    $('scenarioRerollMap').addEventListener('click',()=>this.set({...this.config,mapSeed:seed()}));
    $('scenarioRerollOrders').addEventListener('click',()=>this.set({...this.config,seed:seed(),gameType:Object.keys(MODES)[seed()%5],timeOfDay:Object.keys(LIGHT)[seed()%4]}));
    $('scenarioDeploy').addEventListener('click',()=>{
      this.close();
      if(['coop','versus'].includes(this.config.playMode))this.callbacks.onHost?.(this.getConfig());
      else this.callbacks.onDeploy?.(this.getConfig());
    });
    $('scenarioHost').addEventListener('click',()=>{
      const watching=this.config.playMode==='spectate';
      const choice=watching?(this.config.observerMode==='civilian'?'civilian':'spectator'):this.config.team;
      const config=normalizeScenarioConfig({...this.getConfig(),playMode:watching?'versus':'coop',...(watching?{aiFill:true}:{})});
      this.close();this.callbacks.onHost?.(config,choice);
    });
    $('scenarioJoin').addEventListener('click',()=>{this.close();this.callbacks.onJoin?.(this.getConfig());});
    $('scenarioCopy').addEventListener('click',async()=>{
      const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('scenario',encodeScenario(this.config));
      $('scenarioCode').value=url.href;
      try{await navigator.clipboard.writeText(url.href);this.message('Setup link copied. It includes both seeds and every modifier.');}catch{$('scenarioCode').focus();$('scenarioCode').select();this.message('Your setup link is ready in the box. Copy it to save or share.');}
    });
    $('scenarioImport').addEventListener('click',()=>{try{this.set(decodeScenario($('scenarioCode').value));this.message('Saved setup loaded.');}catch(error){this.message(error.message);}});
  }
  readField(field){
    const key=field.dataset.scenarioField,value=field.type==='checkbox'?field.checked:['range','number'].includes(field.type)?Number(field.value):field.value;
    const next={...this.config,[key]:value};
    // The broad legacy type and the new class chooser describe one force.
    // Changing either must not leave an apparently contradictory selection.
    if(key==='vehicleType')next.vehicleClass=value==='apc'?'apc':'mixed';
    if(key==='vehicleClass')next.vehicleType=value==='apc'?'apc':value==='mixed'?'mixed':'tank';
    this.set(next);
  }
  getConfig(){return structuredClone(this.config);}
  set(config){this.config=normalizeScenarioConfig(config);try{localStorage.setItem(STORAGE,JSON.stringify(this.config));}catch{}this.sync();}
  message(value){$('scenarioMessage').textContent=value;}
  open(config){if(config)this.set(config);this.callbacks.onOpen?.();this.dialog.showModal();this.sync();$('scenarioPreset').focus({preventScroll:true});}
  close(){this.dialog.close();}
  sync(){
    for(const field of this.dialog.querySelectorAll('[data-scenario-field]')){
      const key=field.dataset.scenarioField,value=this.config[key];
      if(field.type==='checkbox')field.checked=!!value;else field.value=value??'';
      const output=$(`sc-out-${key}`);
      if(output)output.textContent=key==='timeLimit'?value?`${Math.round(value/60)} min`:'Unlimited':key==='buildingDurability'?`${Number(value).toFixed(1)}×`:key==='mapSize'?`${Number(value).toLocaleString()} × ${Math.round(Number(value)*.8).toLocaleString()}`:String(value);
      if(field.type==='checkbox')field.nextElementSibling.textContent=field.checked?'YES':'NO';
    }
    for(const field of this.dialog.querySelectorAll('[data-scenario-role]'))field.value=this.config.loadouts?.[field.dataset.scenarioRole]?.[Number(field.dataset.slot)]||'rifleman';
    const disable=(id,value)=>{$(`sc-${id}`).disabled=!!value;$(`sc-${id}`).closest('label').classList.toggle('unavailable',!!value);};
    disable('humansPerTeam',!['coop','versus'].includes(this.config.playMode));
    disable('team',this.config.playMode==='spectate');
    disable('observerMode',this.config.playMode!=='spectate');
    disable('aiFill',this.config.playMode==='spectate');
    disable('civilianCount',!this.config.civilians);
    disable('vehicleCount',!this.config.vehicles);disable('vehicleType',!this.config.vehicles);disable('vehicleClass',!this.config.vehicles);disable('vehicleDifficulty',!this.config.vehicles);
    $('scenarioVehicleHelp').textContent = this.config.vehicles ? VEHICLE_DIFFICULTY_HELP[this.config.vehicleDifficulty] || '' : 'Enable vehicles to use armor, transport and team supply depots.';
    const profiles = Object.values(VEHICLE_PROFILES).filter(profile => this.config.vehicleClass === 'mixed' || !this.config.vehicleClass || profile.class === this.config.vehicleClass);
    const roster = profiles.map(profile => `<article class="vehicle-roster-card" data-team="${escape(profile.faction)}"><h4>${profile.faction === 'blue' ? 'Blue' : 'Red'} · ${escape(profile.name)} · ${escape(profile.role || profile.class)}</h4><p>${escape(profile.trait)}</p><p>${profile.caliber} mm gun · ${profile.gears} forward gears${profile.passengerCount ? ` · ${profile.passengerCount} passengers` : ''}</p><p>Armor front / side / rear: ${profile.armor.front} / ${profile.armor.side} / ${profile.armor.rear} mm · ${profile.mass} t</p><p>${escape(profile.weakness)}</p></article>`).join('');
    if ($('scenarioVehicleRoster').innerHTML !== roster) $('scenarioVehicleRoster').innerHTML = roster;
    disable('destruction',this.config.gameType==='demolition');
    disable('buildingCollapse',!this.config.destruction||this.config.gameType==='demolition');disable('buildingDurability',!this.config.destruction);
    disable('artilleryBudget',!this.config.artillery);
    disable('reinforcementLimit',!this.config.reinforcements);
    disable('scoreLimit',this.config.gameType!=='sectors');
    $('scenarioGoalHelp').textContent=`${GOALS[this.config.gameType]} A team also loses when none of its playable soldiers can return to the fight.${this.config.gameType==='demolition'?' Destruction and collapse stay enabled for this objective.':this.config.gameType==='survival'?' Survival requires a timer of at least one minute.':''}`;
    $('scenarioDeploy').textContent=this.config.playMode==='spectate'&&this.config.observerMode==='civilian'?'ENTER AS CIVILIAN':{solo:'DEPLOY SOLO',coop:'CREATE CO-OP ROOM',versus:'CREATE TEAM ROOM',spectate:'WATCH BATTLE'}[this.config.playMode];
    $('scenarioHost').hidden=['coop','versus'].includes(this.config.playMode);
    $('scenarioSizeNote').hidden=this.config.mapSize<3400&&this.config.alliedSquads+this.config.enemySquads<5;
    if(this.frame!==null)cancelAnimationFrame(this.frame);
    this.frame=requestAnimationFrame(()=>{this.frame=null;this.preview();});
  }
  preview(){
    try{
      this.generated=generateScenario(this.config);
      const {world,spawns,objectives}=this.generated,c=$('scenarioMapPreview'),ctx=c.getContext('2d');
      ctx.clearRect(0,0,c.width,c.height);ctx.fillStyle='#1b241e';ctx.fillRect(0,0,c.width,c.height);
      const scale=Math.min(c.width/world.width,c.height/world.height);ctx.save();ctx.scale(scale,scale);
      for(const r of world.terrain||[]){ctx.fillStyle=({river:'#294958',bridge:'#838678',field:'#555a32',woodland:'#273e28',yard:'#4a4c3d',wall:'#9b987d',rock:'#777966'})[r.kind]||'#303c2c';traceTerrainShape(ctx,r);ctx.fill();}
      for(const r of world.water||world.waterways||[]){ctx.fillStyle='#294958';traceTerrainShape(ctx,r);ctx.fill();}
      ctx.lineCap='round';ctx.lineJoin='round';
      for(const r of world.roads||[]){
        const color=r.kind==='bridge'?'#9b9b83':r.footOnly?'#62654d':'#50564b';
        if(r.points?.length>1){ctx.strokeStyle=color;ctx.lineWidth=r.roadWidth;traceBattlefieldRoad(ctx,r);ctx.stroke();}
        else {ctx.fillStyle=color;ctx.fillRect(r.x,r.y,r.w,r.h);}
      }
      for(const b of world.buildings||[]){ctx.fillStyle=b.material==='wood'?'#776b49':'#777c6d';ctx.fillRect(b.x,b.y,b.w,b.h);}
      for(const wall of world.streetSolids||[]){ctx.fillStyle='#a6a38d';traceTerrainShape(ctx,wall);ctx.fill();}
      ctx.lineWidth=2/scale;ctx.font=`bold ${13/scale}px system-ui`;ctx.textAlign='center';ctx.textBaseline='middle';
      for(const team of ['blue','red']){
        const positions=spawns?.[team]||[],p=positions[0];if(!p)continue;
        ctx.fillStyle=team==='blue'?'#a9cce2':'#e7b6a1';ctx.beginPath();ctx.arc(p.x,p.y,13/scale,0,Math.PI*2);ctx.fill();ctx.fillStyle='#111713';ctx.fillText(team==='blue'?'B':'R',p.x,p.y);
      }
      for(const o of objectives||[]){if(!Number.isFinite(o.x)||!Number.isFinite(o.y))continue;ctx.strokeStyle='#e2d09b';ctx.beginPath();ctx.moveTo(o.x,o.y-7/scale);ctx.lineTo(o.x+7/scale,o.y);ctx.lineTo(o.x,o.y+7/scale);ctx.lineTo(o.x-7/scale,o.y);ctx.closePath();ctx.stroke();}
      ctx.restore();
      $('scenarioPreviewTitle').textContent=`${MODES[this.config.gameType]} / ${world.layout?.label || MAPS[this.config.mapType]}`;
      $('scenarioLayoutHelp').textContent=SCENARIO_MAP_LAYOUTS.find(layout=>layout.id===world.layout?.id)?.description || '';
      $('scenarioPreviewSummary').textContent=GOALS[this.config.gameType];
      const summary=this.generated.summary;
      if(summary)$('scenarioPreviewSummary').textContent=`${summary.goal} Win: ${summary.victory} Defeat: ${summary.defeat} A team with no recoverable playable soldier also loses.`;
      const rules=[['Play',this.config.playMode==='spectate'?'All computers':this.config.playMode==='versus'?`8-person room · up to ${this.config.humansPerTeam} soldiers / side`:this.config.playMode==='coop'?`8-person room · ${this.config.humansPerTeam} co-op soldiers`:'Solo'],['Time',this.config.timeLimit?`${Math.round(this.config.timeLimit/60)} minutes`:'No time limit'],['Light',LIGHT[this.config.timeOfDay]],['AI support',`${this.config.alliedSquads} Blue / ${this.config.enemySquads} Red squads`],['Lives',this.config.tickets?`${this.config.tickets} replacements / team`:'One life per soldier'],['Destruction',!this.config.destruction?'Off':this.config.buildingCollapse?'Breaching + collapse':'Breaching'],['Map seed',this.config.mapSeed],['Orders seed',this.config.seed]];
      if(this.config.vehicles)rules.splice(4,0,['Armor',`${VEHICLE_DIFFICULTY_LABELS[this.config.vehicleDifficulty] || 'Basic'} controls · ${this.config.vehicleClass || 'mixed'} · ${this.config.vehicleCount} / team`]);
      rules.splice(1,0,['Layout',world.layout?.label || MAPS[this.config.mapType]],['Terrain',MAPS[this.config.mapType]]);
      if(['coop','versus'].includes(this.config.playMode))rules.splice(1,0,['Room roles','Soldiers, civilians & spectators']);
      if(this.config.playMode==='spectate')rules.splice(1,0,['Observer',this.config.observerMode==='civilian'?'Civilian · personal sight and hearing':'Free camera · whole battlefield']);
      $('scenarioPreviewRules').innerHTML=rules.map(([label,value])=>`<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('');
    }catch(error){this.message(`This setup could not be generated: ${error.message}`);}
  }
}
