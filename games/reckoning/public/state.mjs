import { normalizeInterwarCheckpoint } from './interwar-model.mjs';
import { createDefaultBindings, normalizeBindings, LEGACY_CONTROLS_KEY } from './control-bindings.mjs';
export const SAVE_KEY='dfe-reckoning-campaign-v1';
export const SETTINGS_KEY='dfe-reckoning-settings-v1';
export const INTERWAR_PREVIEW_KEY='dfe-reckoning-neighborhood-preview-v1';
const frozenBindings = Object.freeze(Object.fromEntries(Object.entries(createDefaultBindings()).map(([key, slots]) => [key, Object.freeze(slots)])));
export const DEFAULT_SETTINGS=Object.freeze({
  difficulty:'story',storyMode:'full',casualtyDetail:'full',
  volume:.48,muted:false,weaponVolume:1,explosionVolume:.85,ambienceVolume:.75,voiceVolume:.85,uiVolume:.6,
  graphicsQuality:'balanced',renderScale:'auto',frameLimit:60,cameraZoom:1,mobileCameraZoom:1,cameraLookahead:0,
  fogDensity:.68,reducedMotion:false,reducedFlashes:false,showFPS:false,
  hudScale:1,mobileHudScale:.85,hudDetail:'standard',mobileHudDetail:'compact',textSize:1,
  crosshairStyle:'cross',crosshairScale:1,aimColor:'amber',aimLine:false,
  touchOpacity:.38,touchScale:1,leftHanded:false,showTouch:false,aimSensitivity:.65,touchFireThreshold:.88,
  aimAssist:true,autoReload:true,crouchMode:'toggle',keyBindings:frozenBindings,
});
const SETTINGS_ENUMS = Object.freeze({
  difficulty:['story','standard','veteran'],storyMode:['full','brief'],casualtyDetail:['full','reduced'],
  graphicsQuality:['performance','balanced','high'],hudDetail:['standard','compact'],mobileHudDetail:['standard','compact'],
  crosshairStyle:['cross','ring','dot'],aimColor:['white','amber','teal'],crouchMode:['toggle','hold'],
});
const SETTINGS_RANGES = Object.freeze({
  volume:[0,1],weaponVolume:[0,1],explosionVolume:[0,1],ambienceVolume:[0,1],voiceVolume:[0,1],uiVolume:[0,1],
  cameraZoom:[.8,1.4],mobileCameraZoom:[.6,1.25],cameraLookahead:[0,1],fogDensity:[.35,1],
  hudScale:[.85,1.3],mobileHudScale:[.75,1.15],textSize:[.9,1.25],crosshairScale:[.75,1.5],
  touchOpacity:[.12,.9],touchScale:[.7,1.35],aimSensitivity:[.2,1.5],touchFireThreshold:[.72,.96],
});
const SETTINGS_BOOLEANS = Object.freeze(['muted','leftHanded','reducedMotion','reducedFlashes','showTouch','showFPS','aimAssist','autoReload','aimLine']);
const settingsRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const settingsNumber = value => typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;

export function freshCampaign(){return {version:1,chapterIndex:0,phase:'reading',completed:[],flags:{},decisions:[],encounters:[],visited:[],storyPositions:{},interwarEpisodes:{},finished:false,startedAt:new Date().toISOString(),updatedAt:new Date().toISOString()};}
export function normalizeSave(raw,chapterCount=30){
  if(!raw||raw.version!==1||typeof raw!=='object')return null;
  const s=freshCampaign();
  s.chapterIndex=Math.max(0,Math.min(chapterCount-1,Number.isInteger(raw.chapterIndex)?raw.chapterIndex:0));
  s.phase=['reading','combat','debrief','ending','civilian'].includes(raw.phase)?raw.phase:'reading';
  s.flags=Object.fromEntries(Object.entries(raw.flags&&typeof raw.flags==='object'?raw.flags:{}).filter(([k,v])=>/^[a-zA-Z0-9_]{1,60}$/.test(k)&&['string','boolean','number'].includes(typeof v)));
  s.completed=[...new Set(Array.isArray(raw.completed)?raw.completed.filter(x=>typeof x==='string').slice(0,100):[])];
  s.visited=[...new Set(Array.isArray(raw.visited)?raw.visited.filter(x=>typeof x==='string').slice(0,100):[])];
  s.decisions=Array.isArray(raw.decisions)?raw.decisions.filter(d=>d&&typeof d.chapterId==='string'&&typeof d.optionId==='string'&&typeof d.label==='string').slice(-100):[];
  s.encounters=Array.isArray(raw.encounters)?raw.encounters.filter(d=>d&&typeof d.chapterId==='string').slice(-100):[];
  s.storyPositions=Object.fromEntries(Object.entries(raw.storyPositions&&typeof raw.storyPositions==='object'?raw.storyPositions:{}).filter(([key,value])=>/^[a-z0-9-]+:(intro|aftermath)$/.test(key)&&Number.isInteger(value)&&value>=0&&value<100).slice(0,100));
  const episode=normalizeInterwarCheckpoint(raw.interwarEpisodes?.['years-between']);
  if(episode)s.interwarEpisodes['years-between']=episode;
  s.finished=raw.finished===true;
  s.startedAt=typeof raw.startedAt==='string'?raw.startedAt:s.startedAt;
  s.updatedAt=typeof raw.updatedAt==='string'?raw.updatedAt:s.updatedAt;
  return s;
}
export function readSave(storage,chapterCount){try{return normalizeSave(JSON.parse(storage.getItem(SAVE_KEY)),chapterCount)}catch{return null}}
export function writeSave(storage,state){try{state.updatedAt=new Date().toISOString();storage.setItem(SAVE_KEY,JSON.stringify(state));return true}catch{return false}}
export function readInterwarPreview(storage){try{return normalizeInterwarCheckpoint(JSON.parse(storage.getItem(INTERWAR_PREVIEW_KEY)))}catch{return null}}
export function writeInterwarPreview(storage,checkpoint){const clean=normalizeInterwarCheckpoint(checkpoint);if(!clean)return false;try{storage.setItem(INTERWAR_PREVIEW_KEY,JSON.stringify(clean));return true}catch{return false}}
/** Read old settings and migrate the earlier, separate single-key binding file. */
export function readSettings(storage){
  let raw;
  try{raw=JSON.parse(storage.getItem(SETTINGS_KEY));}catch{/* Defaults remain available. */}
  if(!settingsRecord(raw))raw={};
  if(!Object.hasOwn(raw,'keyBindings')){
    try{const legacy=JSON.parse(storage.getItem(LEGACY_CONTROLS_KEY));if(settingsRecord(legacy))raw={...raw,keyBindings:legacy};}catch{/* Invalid legacy controls are ignored. */}
  }
  return normalizeSettings(raw);
}
export function normalizeSettings(raw){
  const s={...DEFAULT_SETTINGS,keyBindings:createDefaultBindings()};
  if(!settingsRecord(raw))return s;
  for(const key of SETTINGS_BOOLEANS)if(Object.hasOwn(raw,key)&&typeof raw[key]==='boolean')s[key]=raw[key];
  for(const [key,[min,max]] of Object.entries(SETTINGS_RANGES)){
    const n=Object.hasOwn(raw,key)?settingsNumber(raw[key]):NaN;
    if(Number.isFinite(n))s[key]=Math.max(min,Math.min(max,n));
  }
  for(const [key,values] of Object.entries(SETTINGS_ENUMS))if(Object.hasOwn(raw,key)&&values.includes(raw[key]))s[key]=raw[key];
  if(Object.hasOwn(raw,'renderScale')){const scale=settingsNumber(raw.renderScale);if(raw.renderScale==='auto'||[.75,1].includes(scale))s.renderScale=raw.renderScale==='auto'?'auto':scale;}
  if(Object.hasOwn(raw,'frameLimit')){const limit=settingsNumber(raw.frameLimit);if([0,60,120].includes(limit))s.frameLimit=limit;}
  s.keyBindings=normalizeBindings(Object.hasOwn(raw,'keyBindings')?raw.keyBindings:undefined);
  return s;
}

/** CHALK's area-based Canvas budget: UI text remains at the native CSS size. */
export function renderDensity(width,height,devicePixelRatio,renderScale='auto',quality='balanced'){
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  const nativeRatio=settingsNumber(devicePixelRatio),native=clamp(Number.isFinite(nativeRatio)&&nativeRatio>0?nativeRatio:1,.5,2);
  const explicit=settingsNumber(renderScale);if([.75,1].includes(explicit))return clamp(native*explicit,.5,2);
  const presets={performance:{pixels:1600000,maxDpr:1},balanced:{pixels:2073600,maxDpr:1.5},high:{pixels:5300000,maxDpr:2}};
  const preset=Object.hasOwn(presets,quality)?presets[quality]:presets.balanced;
  const w=settingsNumber(width),h=settingsNumber(height),area=(Number.isFinite(w)&&w>0?w:1)*(Number.isFinite(h)&&h>0?h:1);
  return clamp(Math.min(native,preset.maxDpr,Math.sqrt(preset.pixels/area)),.5,2);
}

export function recordDecision(state,chapter,option){
  if(!chapter.decision?.options?.some(o=>o.id===option.id))throw Error('Choice does not belong to chapter');
  const previous=state.decisions.find(d=>d.chapterId===chapter.id);
  if(previous)return previous;
  if(option.remember)state.flags[option.remember]=option.value??true;
  if(option.effects)for(const [key,value] of Object.entries(option.effects))state.flags[key]=value;
  const entry={chapterId:chapter.id,chapterTitle:chapter.title,date:chapter.date,optionId:option.id,label:option.label,consequence:option.consequence||'',remember:option.remember||null};
  state.decisions.push(entry);return entry;
}
export function completeChapter(state,chapter){if(!state.completed.includes(chapter.id))state.completed.push(chapter.id)}
export function leftService(state){return Boolean(state.flags.leaveEarly||state.flags.leaveLate||state.flags.defect||state.flags.surrender)}
export function endingAccount(state){
  const f=state.flags;
  const departure=f.leaveEarly?'You left the army before its final collapse. That changed the risks you faced and the orders you could carry out. It did not undo the years you had already served.':leftService(state)?'You eventually stopped serving the regime. Custody, uncertainty and an account of your conduct followed. A late refusal mattered to the people it affected; it did not erase what came before.':'You continued serving until defeat brought your service to an end. The absence of a final heroic gesture does not remove your obligation to account for the choices you made.';
  const evidence=f.copyRecords||f.preserveLetters||f.keepEvidence||f.duplicateLedger||f.trustLocalContact?'You kept or shared records. They can help establish what happened, but preserving a document is only a beginning. The people named in it have lives and claims beyond your story.':'Much of what you saw remains in your memory. Missing records make specific claims harder to establish; they do not justify pretending there was nothing to know.';
  const testimony=f.testify?'You chose to give an account that includes your own part. The future begins with that admission, not with a certificate of innocence.':'Your final account remains incomplete. “I was only a soldier” cannot explain away the choices recorded in this journal.';
  return [departure,evidence,testimony];
}
