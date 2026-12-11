import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {normalizeSettings,resetSettingsSection,SETTINGS_TABS,SETTINGS_FIELDS} from '../public/settings.js';
import {normalizeBindings} from '../public/input.js';
import {renderPreferences,mountPreferenceNavigation} from '../public/dfe-ui/preferences.mjs';
import {frameStepPlan} from '../public/frame-timing.js';

test('old settings keep custom bindings, zero volumes, touch preferences and disabled training',()=>{
  const old={brightness:1.5,volume:0,shake:0,tutorials:false,muted:true,touch:{opacity:.72,lookSize:150,moveDeadZone:.22},bindings:{reload:['KeyZ',null],fire:['Mouse4',null],stasis:[null,null]}};
  const next=normalizeSettings(old);
  assert.equal(next.brightness,1.5);assert.equal(next.volume,0);assert.equal(next.shake,0);
  assert.equal(next.guidance,'moderate');assert.equal(next.tutorials,false);
  assert.equal(next.touch.opacity,.72);assert.equal(next.touch.lookSize,150);assert.equal(next.touch.moveDeadZone,.22);
  assert.deepEqual(next.bindings.reload,['KeyZ',null]);assert.deepEqual(next.bindings.fire,['Mouse4',null]);assert.deepEqual(next.bindings.stasis,[null,null]);
  assert.equal(next.quality,'auto');assert.equal(next.gore,'full');
  assert.deepEqual(normalizeSettings(JSON.parse(JSON.stringify(next))),next);
});

test('malformed preferences recover per field without accepting nonfinite numbers or fake booleans',()=>{
  const next=normalizeSettings({brightness:'',volume:Infinity,hudScale:9,subtitleScale:.01,effectsVolume:.34,quality:'ultra',gore:'nope',muted:'false',subtitles:0,touch:null,bindings:null},{reducedMotion:true});
  assert.equal(next.brightness,1.15);assert.equal(next.volume,.55);assert.equal(next.hudScale,1.4);assert.equal(next.subtitleScale,.85);
  assert.equal(next.effectsVolume,.34);assert.equal(next.quality,'auto');assert.equal(next.gore,'full');
  assert.equal(next.muted,false);assert.equal(next.subtitles,true);assert.equal(next.reducedMotion,true);
  assert.deepEqual(next.bindings,normalizeBindings());
  for(const invalid of [null,false,[],7])assert.equal(normalizeSettings(invalid).quality,'auto');
});

test('section reset retains independent mix, touch and controls and never mutates its input',()=>{
  const current=normalizeSettings({quality:'high',volume:.2,effectsVolume:.4,hudScale:1.3,touch:{opacity:.8},bindings:{reload:['KeyZ',null]}});
  const original=JSON.stringify(current);
  const audio=resetSettingsSection(current,'audio');
  assert.equal(audio.volume,.55);assert.equal(audio.effectsVolume,1);
  assert.equal(audio.hudScale,1.3);assert.equal(audio.touch.opacity,.8);assert.equal(audio.quality,'high');
  assert.deepEqual(audio.bindings.reload,['KeyZ',null]);
  const display=resetSettingsSection(current,'display',{reducedMotion:true});
  assert.equal(display.reducedMotion,true);assert.equal(display.quality,'auto');assert.equal(display.volume,.2);
  const keyboard=resetSettingsSection(current,'keyboard');assert.deepEqual(keyboard.bindings,normalizeBindings());assert.equal(keyboard.touch.opacity,.8);
  assert.equal(JSON.stringify(current),original);
});

test('every schema field has one labeled control and panels retain clear accessible ownership',()=>{
  const html=renderPreferences({tabs:SETTINGS_TABS,active:'audio',settings:normalizeSettings()});
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(ids.length,new Set(ids).size,'no duplicated controls or label targets');
  for(const field of SETTINGS_FIELDS){assert.ok(field.note,field.key);assert.ok(html.includes(`for="setting-${field.key}"`),field.key);assert.ok(html.includes(`aria-describedby="setting-${field.key}-note"`),field.key);}
  assert.match(html,/id="settings-tab-audio"[^>]+aria-selected="true"[^>]+tabindex="0"/);
  assert.match(html,/id="settings-panel-audio"[^>]+role="tabpanel"[^>]+aria-labelledby="settings-tab-audio" >/);
  assert.match(html,/id="settings-panel-display"[^>]+ hidden/);
});

test('shared navigation switches panels in place and keeps native input nodes mounted',()=>{
  const listeners=new Map(),makeTab=(id)=>({dataset:{tab:id},attrs:{},events:{},tabIndex:-1,focus(){this.focused=true;},setAttribute(key,value){this.attrs[key]=value;},addEventListener(key,fn){this.events[key]=fn;}});
  const tabs=['display','audio','touch'].map(makeTab),panels=tabs.map(tab=>({dataset:{settingsPanel:tab.dataset.tab},hidden:tab.dataset.tab!=='display'}));
  const nativeInput={value:.55};let changed;
  const root={querySelectorAll(selector){return selector==='[data-tab]'?tabs:panels;},querySelector(){return{addEventListener(type,fn){listeners.set(type,fn);}};},nativeInput};
  mountPreferenceNavigation(root,tab=>changed=tab);
  tabs[1].events.click();assert.equal(changed,'audio');assert.equal(panels[1].hidden,false);assert.equal(panels[0].hidden,true);
  let prevented=false;listeners.get('keydown')({target:tabs[1],key:'ArrowRight',preventDefault(){prevented=true;}});
  assert.equal(prevented,true);assert.equal(changed,'touch');assert.equal(tabs[2].focused,true);assert.equal(tabs[2].tabIndex,0);
  assert.equal(root.nativeInput,nativeInput,'navigation never reconstructs a field');
});

test('ordinary refresh jitter uses one world update while stalls stay within the bounded update contract',()=>{
  for(const interval of [1/144,1/120,1/60,.017,.021,.031]){const plan=frameStepPlan(interval);assert.equal(plan.steps,1,interval);assert.equal(plan.step,interval);}
  for(const interval of [.033,.05,.1,.16,1,Infinity,NaN,-1]){
    const plan=frameStepPlan(interval);assert.ok(plan.steps<=5);assert.ok(plan.step>=0&&plan.step<=.032);assert.ok(plan.elapsed<=.16);
    assert.ok(Math.abs(plan.steps*plan.step-plan.elapsed)<1e-10);
  }
  assert.equal(frameStepPlan(1).elapsed,.16,'a long stall cannot create an unbounded catch-up loop');
});

test('live presentation updates the body-owned skin variables inherited by both previews and HUD',async()=>{
  // Execute the actual integration function against a small document fixture.
  // The skin has explicit body defaults, so writing only :root must fail this test.
  const source=await readFile(new URL('../public/main.js',import.meta.url),'utf8');
  const apply=source.match(/function applyPresentation\(\)\{[\s\S]*?\n\}/)?.[0];assert.ok(apply);
  const rootValues={},bodyValues={},skin={'--hud-scale':'1.1','--subtitle-scale':'1.1','--hud-panel-bg':'rgba(6,15,20,.5)'};
  const style=target=>({setProperty(name,value){target[name]=String(value);}});
  const document={documentElement:{style:style(rootValues)},body:{style:style(bodyValues),classList:{toggle(){}}}};
  const settings=normalizeSettings({hudScale:1.4,subtitleScale:1.5,hudOpacity:.85,textScale:1.3});
  const context={document,settings,$:()=>({hidden:false}),clearSubtitles(){},audio:{setVolume(){},setEnabled(){},configure(){}},renderDirty:false};
  runInNewContext(`${apply}; applyPresentation();`,context);
  const inherited=name=>bodyValues[name]??skin[name]??rootValues[name];
  for(const surface of ['preview','live HUD']){
    assert.equal(inherited('--hud-scale'),'1.4',surface);
    assert.equal(inherited('--subtitle-scale'),'1.5',surface);
    assert.equal(inherited('--hud-panel-bg'),'rgba(6,15,20,0.85)',surface);
  }
  assert.equal(rootValues['--dfe-ui-scale'],'1.3');
  settings.hudScale=.9;settings.subtitleScale=1;settings.hudOpacity=.2;
  runInNewContext('applyPresentation();',context);
  assert.equal(inherited('--hud-scale'),'0.9');assert.equal(inherited('--subtitle-scale'),'1');assert.equal(inherited('--hud-panel-bg'),'rgba(6,15,20,0.2)');
});

test('packaged shared game interface is byte-identical to canonical source',async()=>{
  for(const name of ['preferences.mjs','game-ui.css']){
    const [source,served]=await Promise.all([readFile(new URL(`../../../shared/game-ui/${name}`,import.meta.url),'utf8'),readFile(new URL(`../public/dfe-ui/${name}`,import.meta.url),'utf8')]);
    assert.equal(served,source,name);
  }
});
