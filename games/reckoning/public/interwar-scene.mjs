import { CivilianWorld, INTERWAR_MAP } from './interwar-model.mjs';
import { CivilianRenderer } from './interwar-renderer.mjs';
import { CivilianInput } from './civilian-input.mjs';
import { normalizeBindings, primaryBindings, actionLabel, bindingLabel } from './control-bindings.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const human=value=>String(value||'').replaceAll('-',' ');
const portNames={N:'top',E:'right',S:'bottom',W:'left'};
const portPoints={N:[50,0],E:[100,50],S:[50,100],W:[0,50]};

function wireMarkup(tile){
  const path=(tile.connections||[]).map(port=>`M50 50L${portPoints[port]?.join(' ')||'50 50'}`).join(' ');
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="4" y="4" width="92" height="92" rx="5" fill="#403c31"/><path d="${path}" fill="none" stroke="#171d1a" stroke-width="20"/><path d="${path}" fill="none" stroke="#cda96b" stroke-width="10" stroke-linecap="round"/><circle cx="50" cy="50" r="10" fill="#8c7957" stroke="#dfc58d" stroke-width="2"/><path d="M46 46L54 54" stroke="#34352c" stroke-width="3"/></svg>`;
}

/** Civilian presentation owns its input and dialogs; campaign choices stay in app.mjs. */
export class InterwarScene {
  constructor(root,{settings={},bindings={},audio,onSave=()=>{},onComplete=()=>{},onExit=()=>{},onSettings=()=>{},onHistory=()=>{},checkpoint=null,seed}={}){
    this.root=root;this.settings=settings;this.audio=audio;this.callbacks={onSave,onComplete,onExit,onSettings,onHistory};
    this.active=false;this.panelOverride='';this.panelKey='';this.noticeTime=0;this.stepDistance=0;this.lastAmbience='';this.lastAudioPause=null;
    root.innerHTML=`<canvas id="civilian-world" tabindex="0" aria-label="Karl's neighborhood. Walk with the movement controls or select a point on the ground. Use Interact near people and objects."></canvas><div class="civilian-vignette" aria-hidden="true"></div><header class="civilian-hud"><button class="civilian-note" id="civilian-note-button" aria-haspopup="dialog"><span><b id="civilian-date">1926</b><i>Work note</i></span><strong id="civilian-objective"></strong></button><button class="civilian-pause" id="civilian-pause-button" aria-label="Pause neighborhood"><i class="pause-icon" aria-hidden="true"></i></button></header><div class="civilian-notice" id="civilian-notice" role="status" hidden></div><div class="civilian-pocket"><span id="civilian-location"></span><span id="civilian-kit"></span></div><div class="civilian-desktop-hint" id="civilian-desktop-hint"></div><div id="civilian-controls"></div><dialog class="civilian-dialog" id="civilian-dialog" aria-labelledby="civilian-panel-title"><div id="civilian-panel"></div></dialog>`;
    this.$=id=>root.querySelector('#'+id);this.canvas=this.$('civilian-world');this.dialog=this.$('civilian-dialog');
    this.renderer=new CivilianRenderer(this.canvas,{settings});
    this.input=new CivilianInput(this.canvas,{touchRoot:this.$('civilian-controls'),settings,bindings,
      onInteract:()=>this.interact(),onPause:()=>this.openPause(),onJournal:()=>this.openNote(),onMap:()=>this.openMap(),
      onDestination:p=>{if(!this.active||this.dialog.open)return;const point=this.renderer.screenToWorld(p.clientX,p.clientY);if(!this.world.setDestination?.(point))this.notice('Choose a clear point on the path.');}
    });
    this.world=new CivilianWorld({seed:seed??Math.floor(Math.random()*0x7fffffff),checkpoint,
      onEvent:event=>this.event(event),onChange:value=>onSave(value),onComplete:()=>{this.panelOverride='complete';}
    });
    this.$('civilian-note-button').onclick=()=>this.openNote();this.$('civilian-pause-button').onclick=()=>this.openPause();
    this.dialog.addEventListener('cancel',event=>{event.preventDefault();if(this.panelOverride==='pause')this.resume();else this.openPause();});
    this.$('civilian-panel').addEventListener('click',event=>this.panelAction(event));
    this.setBindings(settings.keyBindings||bindings);this.refresh();
  }
  setBindings(bindings){
    this.bindings=normalizeBindings(bindings);this.input.setBindings(bindings);
    const first=primaryBindings(this.bindings);
    this.$('civilian-desktop-hint').textContent=`Move: ${['moveUp','moveLeft','moveDown','moveRight'].map(k=>bindingLabel(first[k])).join(' ')} · ${actionLabel('interact',this.bindings)} interact · Click ground to walk · Esc pause`;
  }
  setSettings(settings){this.settings=settings;this.input.setSettings(settings);this.renderer.setSettings(settings);if(settings.keyBindings)this.setBindings(settings.keyBindings);}
  setActive(active){
    this.active=!!active;
    if(this.active)this.lastAudioPause=null;
    if(!this.active){this.input.setEnabled(false);this.world.setPaused(true);if(this.dialog.open)this.dialog.close();this.panelKey='';}
    this.refresh();
    if(this.active)this.resize();
  }
  resize(){this.renderer.resize();if(this.active)this.render(0);}
  update(dt){
    if(!this.active)return;
    const before=this.world.snapshot().player;
    this.world.update(dt,this.input.sample());
    const after=this.world.snapshot().player;
    this.stepDistance+=Math.hypot(after.x-before.x,after.y-before.y);
    if(this.stepDistance>30){this.stepDistance%=30;this.audio?.sound('civilian-footstep',.32,{surface:/workshop|room|customer/i.test(this.world.snapshot().location)?'wood':'stone'});}
    if(this.noticeTime>0){this.noticeTime-=dt;if(this.noticeTime<=0)this.$('civilian-notice').hidden=true;}
    this.refresh();
  }
  render(dt){if(this.active)this.renderer.render(this.world.snapshot(),this.dialog.open?0:dt);}
  interact(){if(!this.active||this.dialog.open)return;this.world.interact();this.refresh();}
  notice(text){if(!text)return;this.$('civilian-notice').textContent=text;this.$('civilian-notice').hidden=false;this.noticeTime=3.6;}
  event(event){
    const cues={'order-read':'paper','kit-collected':'workshop','repair-turn':'repair-turn','repair-complete':'lamp-switch','knock':'courtyard-knock','delivery-answered':'paper','year-transition':'paper','episode-complete':'pencil'};
    if(cues[event.type])this.audio?.sound(cues[event.type],.5);
    if(event.message)this.notice(event.message);
    if(event.type==='knock')this.notice('A knock from the courtyard.');
  }
  refresh(){
    const s=this.world.snapshot();
    for(const [id,value] of [['civilian-date',s.date||s.year],['civilian-objective',s.objective],['civilian-location',s.location],['civilian-kit',(s.inventory||[]).map(v=>typeof v==='string'?human(v):v.label||v.name).join(' · ')]]){
      if(this.$(id).textContent!==String(value||''))this.$(id).textContent=value||'';
    }
    const action=s.actionLabel||s.nearestTarget?.label||'Look around';
    if(action!==this.lastAction||!!s.nearestTarget!==this.lastActionEnabled){this.input.setAction(action,!!s.nearestTarget);this.lastAction=action;this.lastActionEnabled=!!s.nearestTarget;}
    if(!this.active)return;
    this.syncPanel(s);
    const pauseWorld=['pause','note','map','complete'].includes(this.panelOverride);
    if(this.world.paused!==pauseWorld)this.world.setPaused(pauseWorld);
    this.input.setEnabled(!this.dialog.open);
    const ambience=/workshop/i.test(s.location)?'workshop':/room|customer/i.test(s.location)?'kitchen':'street';
    if(ambience!==this.lastAmbience){if(this.lastAmbience&&ambience!=='street')this.audio?.sound('door',.28);this.audio?.setAmbience(ambience);this.lastAmbience=ambience;}
    const pauseSound=['pause','note','map'].includes(this.panelOverride);
    if(pauseSound!==this.lastAudioPause){this.audio?.pause(pauseSound);this.lastAudioPause=pauseSound;}
  }
  syncPanel(s){
    const type=this.panelOverride||(s.dialogue?'dialogue':s.repair?'repair':s.complete?'complete':'');
    if(!type){if(this.dialog.open){this.dialog.close();this.canvas.focus({preventScroll:true});}this.panelKey='';return;}
    const key=type+JSON.stringify(type==='dialogue'?s.dialogue:type==='repair'?s.repair:{year:s.year,phase:s.phase});
    if(key!==this.panelKey){
      const focused=this.dialog.contains(document.activeElement)?document.activeElement?.dataset?.rotate:null;
      this.panelKey=key;this.$('civilian-panel').innerHTML=this.panelMarkup(type,s);this.dialog.dataset.view=type;
      if(!this.dialog.open)this.dialog.showModal();
      if(focused!==null&&focused!==undefined&&type==='repair'&&!s.repair.connected)this.$('civilian-panel').querySelector(`[data-rotate="${focused}"]`)?.focus({preventScroll:true});
      else this.$('civilian-panel').querySelector('button:not([disabled])')?.focus({preventScroll:true});
      this.dialog.scrollTop=0;
    }else if(!this.dialog.open)this.dialog.showModal();
  }
  panelMarkup(type,s){
    if(type==='dialogue'){
      const d=s.dialogue;
      return `<p class="civilian-speaker">${esc(d.speaker||'Karl')} <span>${esc(s.year)}</span></p><h2 id="civilian-panel-title">${esc(d.title||'A moment in the street')}</h2><p class="civilian-dialogue-copy">${esc(d.text)}</p><div class="civilian-choices">${d.choices.map(c=>`<button data-choice="${esc(c.id)}">${esc(c.label)}<span aria-hidden="true">→</span></button>`).join('')}</div><button class="civilian-small" data-scene-action="pause">Pause / leave this visit</button>`;
    }
    if(type==='repair'){
      const r=s.repair,tiles=new Map(r.tiles.map(t=>[t.row*r.cols+t.col,t]));
      return `<p class="civilian-speaker">ON THE BENCH <span>${esc(s.year)}</span></p><h2 id="civilian-panel-title">A light for the table</h2><p class="civilian-repair-instruction">Turn the brass contact plates to join the left mark to the right. Matching edges must touch.</p><div class="civilian-repair-board ${r.connected?'is-connected':''}"><span class="repair-terminal repair-source" aria-hidden="true">●</span><div class="repair-grid" style="--repair-cols:${r.cols}" role="group" aria-label="Lamp contact puzzle">${Array.from({length:r.rows*r.cols},(_,i)=>{const t=tiles.get(i);return t?`<button class="repair-tile" data-rotate="${t.index}" aria-label="Turn plate ${t.index+1} clockwise. Connects ${(t.connections||[]).map(p=>portNames[p]).join(' and ')}" ${r.connected?'disabled':''}>${wireMarkup(t)}<span>${t.index+1} ↻</span></button>`:'<div class="repair-blank" aria-hidden="true"><span>ADLER<br>WERKSTATT</span></div>';}).join('')}</div><span class="repair-terminal repair-sink ${r.connected?'is-lit':''}" aria-hidden="true">◉</span></div><p class="repair-feedback" role="status">${r.connected?'The contacts meet. Try the lamp.':'The lamp is dark. Rotate a plate to continue the path.'}</p><div class="civilian-choices repair-actions"><button data-scene-action="test-lamp" ${r.connected?'':'disabled'}>Switch lamp on <span aria-hidden="true">→</span></button><button data-scene-action="close-repair">Step away from the bench</button></div><button class="civilian-small" data-scene-action="reset-repair">Reset the plates</button><p class="civilian-fineprint">A simplified fictional mechanism. Take your time; there is no countdown.</p>`;
    }
    if(type==='complete')return `<p class="civilian-speaker">TWO VISITS <span>1926 — 1930</span></p><h2 id="civilian-panel-title">The same address.</h2><p class="civilian-dialogue-copy">Once, there was a repair to finish. On the later visit, there was work the customer could no longer afford. Karl returns to the same bench with a different entry for the ledger.</p><div class="civilian-completion-mark"><span aria-hidden="true">✓</span> Visit recorded</div><p>The chapter continues to the veterans’ table in 1932. Your response to Ernst remains yours to choose.</p><div class="civilian-choices"><button data-scene-action="complete">Return to the chapter <span aria-hidden="true">→</span></button></div>`;
    if(type==='note')return `<p class="civilian-speaker">KARL’S WORK NOTE <span>${esc(s.year)}</span></p><h2 id="civilian-panel-title">${esc(s.objective)}</h2><p class="civilian-dialogue-copy">${esc(s.year===1926?'A customer across the courtyard has asked Karl to mend a table lamp. Read the order, take the tool case, and visit the room. Enter the completed job in the workshop ledger.':'Return to the same customer. The appointment has changed. Listen, then bring the work note back to the workshop.')}</p><p><strong>With you:</strong> ${esc((s.inventory||[]).map(v=>typeof v==='string'?human(v):v.label||v.name).join(', ')||'An empty pair of hands.')}</p><p class="civilian-fineprint">Walk with the stick or keyboard, or tap a clear point on the ground. Interact when close to a person or object. The visit saves as you go.</p><div class="civilian-choices"><button data-scene-action="resume">Back to the street <span aria-hidden="true">→</span></button><button data-scene-action="map">Look at the district</button></div>`;
    if(type==='map')return `<p class="civilian-speaker">A FAMILIAR DISTRICT <span>${esc(s.year)}</span></p><h2 id="civilian-panel-title">Across the courtyard.</h2><div class="civilian-map"><svg viewBox="0 0 1760 1160" role="img" aria-label="Workshop west, courtyard in the middle, customer room east, street to the south."><rect width="1760" height="1160" fill="#303b32"/><path d="M70 830H1690M830 830V440" stroke="#898773" stroke-width="170"/><rect x="100" y="300" width="460" height="380" fill="#aa9271"/><rect x="580" y="300" width="520" height="380" fill="#748167"/><rect x="1120" y="300" width="500" height="380" fill="#a6a088"/><g fill="#171e19" font-size="54" text-anchor="middle" font-family="system-ui"><text x="330" y="490">Workshop</text><text x="840" y="490">Courtyard</text><text x="1370" y="490">Customer</text></g><text x="880" y="1020" fill="#d4d3bd" font-size="50" text-anchor="middle" font-family="system-ui">Street</text><circle cx="${s.player.x}" cy="${s.player.y}" r="26" fill="#fff4ca" stroke="#17201b" stroke-width="9"/></svg></div><p>You are the pale dot. The rooms open toward the courtyard.</p><div class="civilian-choices"><button data-scene-action="resume">Return to the visit <span aria-hidden="true">→</span></button></div>`;
    return `<p class="civilian-speaker">VISIT PAUSED <span>${esc(s.year)}</span></p><h2 id="civilian-panel-title">Lights in the windows.</h2><p class="civilian-dialogue-copy">${esc(s.objective)}</p><div class="civilian-choices"><button data-scene-action="resume">Resume the visit <span aria-hidden="true">→</span></button><button data-scene-action="note">Read the work note</button><button data-scene-action="map">District sketch</button><button data-scene-action="settings">Settings & controls</button><button data-scene-action="history">Historical context</button><button data-scene-action="exit">Return to the chapter</button></div><p class="civilian-fineprint">This is a fictional district in Germany. The visit is saved separately from personal decisions. You can continue the story from the chapter without finishing this activity.</p>`;
  }
  panelAction(event){
    const button=event.target.closest('button');if(!button||button.disabled)return;
    if(button.dataset.choice){this.world.choose(button.dataset.choice);this.panelKey='';this.refresh();return;}
    if(button.dataset.rotate!==undefined){this.world.rotateRepair(Number(button.dataset.rotate));this.refresh();return;}
    switch(button.dataset.sceneAction){
      case 'resume':this.resume();return;
      case 'pause':this.openPause();return;
      case 'note':this.openNote();return;
      case 'map':this.openMap();return;
      case 'reset-repair':this.world.resetRepair();break;
      case 'close-repair':this.world.closeRepair();break;
      case 'test-lamp':this.world.finishRepair();break;
      case 'settings':this.setActive(false);this.callbacks.onSettings();return;
      case 'history':this.setActive(false);this.callbacks.onHistory();return;
      case 'exit':this.callbacks.onSave(this.world.serialize());this.callbacks.onExit();return;
      case 'complete':this.callbacks.onSave(this.world.serialize());this.callbacks.onComplete();return;
    }
    this.refresh();
  }
  openPause(){if(!this.active)return;this.panelOverride='pause';this.panelKey='';this.refresh();}
  openNote(){if(!this.active)return;this.panelOverride='note';this.panelKey='';this.refresh();}
  openMap(){if(!this.active)return;this.panelOverride='map';this.panelKey='';this.refresh();}
  resume(){this.panelOverride='';this.panelKey='';this.refresh();}
  checkpoint(){return this.world.serialize();}
  destroy(){this.setActive(false);this.input.destroy();this.renderer.destroy?.();this.root.innerHTML='';}
}
