import {normalizePreferences,preferenceFields,setPreference} from './dfe-ui/preferences.mjs?v=0.3.1';
import {normalizeBindings} from './input.js?v=0.3.1';
import {normalizeTouchSettings} from './dfe-controls/layout.mjs';
const range=(key,label,note,value,min=0,max=1,step=.01,format='percent')=>({key,label,note,type:'range',default:value,min,max,step,format});
const toggle=(key,label,note,value=false)=>({key,label,note,type:'toggle',default:value});
const select=(key,label,note,value,options)=>({key,label,note,type:'select',default:value,options});
const group=(label,fields)=>({label,fields});
export const SETTINGS_TABS=Object.freeze([
  {id:'display',label:'Display',title:'See the station clearly',note:'Tune rendering and motion. Brightness never reveals creatures or rooms through walls.',groups:[
    group('Rendering',[
      select('quality','Graphics quality','Auto adjusts the internal rendering resolution to protect frame pacing. Interface text stays sharp.','auto',[['auto','Auto · recommended'],['balanced','Balanced'],['performance','Performance'],['high','High detail']]),
      toggle('showPerformance','Performance readout','Show frame rate, frame timing and the actual Canvas backing resolution.'),
    ]),
    group('Visibility & motion',[
      range('brightness','Scene brightness','Adjust the visible floor and silhouettes.',1.15,.65,1.75,.05),
      range('zoom','Camera zoom','Change how closely the camera follows the action.',1,.65,1.5,.05),
      range('shake','Camera shake','Weapon kick, impacts and nearby explosions.',.4,0,1,.05),
      range('particles','Effect density','Sparks and transient particles; bodies and severed limbs remain.',1,0,1,.1),
      toggle('highContrast','Character outlines','Stronger outlines around visible characters.'),
      toggle('reducedMotion','Reduce motion & flashes','Reduce camera movement and bright effects.'),
    ]),
  ]},
  {id:'interface',label:'Interface',title:'Keep the essentials readable',note:'Adjust suit readings, captions and the aiming marker separately.',groups:[
    group('Reading & panels',[
      range('textScale','Menu text size','Scale reading text without shrinking buttons.',1.05,.9,1.4,.05),
      range('hudScale','Desktop HUD size','Suit, objective and weapon information.',1.1,.85,1.4,.05),
      select('hudDetail','HUD detail','Compact trims secondary labels while keeping health, ammunition and the active objective.','standard',[['standard','Standard'],['compact','Compact']]),
      range('hudOpacity','HUD background opacity','Panel backgrounds only; labels stay fully readable.',.5,0,.95,.05),
      range('subtitleScale','Subtitle size','Radio and suit messages remain independent of HUD size.',1.1,.85,1.5,.05),
      toggle('subtitles','Radio subtitles','Queued transmissions remain available in the station journal.',true),
      toggle('soundCaptions','Environmental sound captions','Short captions for nearby audible cues, without exact positions.'),
    ]),
    group('Aim & guidance',[
      select('crosshairStyle','Aim marker','Weapon geometry follows the cutter alignment. Other marks offer a simpler center.','weapon',[['weapon','Weapon geometry'],['cross','Cross'],['ring','Ring'],['dot','Dot']]),
      range('crosshairScale','Aim marker size','Change the marker without changing shot accuracy.',1,.75,1.5,.05),
      select('aimColor','Aim marker color','Choose a color you can distinguish from the station.','teal',[['teal','Teal'],['amber','Amber'],['white','White']]),
      select('guidance','Guidance','Simple includes training and key hints. Moderate keeps control and combat hints. Expert shows essential suit information.','simple',[['simple','Simple'],['moderate','Moderate'],['expert','Expert']]),
    ]),
  ]},
  {id:'audio',label:'Audio',title:'Hear the space around you',note:'Mix machinery, threats and suit cues independently. Bulkheads still muffle distant sound.',groups:[
    group('Output',[
      range('volume','Master volume','Overall output level.',.55),
      toggle('muted','Mute all audio','Your individual mix stays saved.'),
      select('dynamicRange','Dynamic range','Night reduces the gap between quiet ambience and sudden impacts.','balanced',[['full','Full · headphones'],['balanced','Balanced'],['night','Night · softer peaks']]),
      range('stereoWidth','Stereo width','Reduce left/right separation for speakers or one-sided listening.',1),
    ]),
    group('Mix',[
      range('effectsVolume','Weapons & creatures','Cutter, impact, footsteps and creature sounds.',1),
      range('ambienceVolume','Station ambience','Machinery, ventilation and structural creaks.',.8),
      range('musicVolume','Tension score','The original adaptive score follows perceived danger.',.7),
      range('suitVolume','Suit & interface','Equipment feedback, pickups and warning tones.',1),
    ]),
  ]},
  {id:'keyboard',label:'Controls',title:'Make every action yours',note:'Two editable slots per action. Mouse buttons are supported; scroll works for single presses.',groups:[
    group('Mouse',[
      toggle('capture','Keep mouse inside the game','Escape always releases browser mouse capture.',true),
      range('sensitivity','Captured mouse sensitivity','Aim response while the game holds your mouse.',1,.25,2,.05),
    ]),
  ]},
  {id:'touch',label:'Touch controls',title:'Keep both thumbs in control',note:'Move on the left, aim on the right. Hold Fire and drag to aim while shooting.',groups:[
    group('Layout',[
      select('touchMode','Show touch controls','Automatic follows your device and viewport.','auto',[['auto','Automatic'],['on','Always'],['off','Never']]),
      range('touch.opacity','Control opacity','Fade each whole control, including its label and outline.',.45,.1,1),
      range('touch.moveSize','Movement stick size','The hit region follows the visible control.',104,84,160,2,'integer'),
      range('touch.lookSize','Aiming stick size','The right stick aims without firing.',112,84,168,2,'integer'),
      range('touch.buttonSize','Action button size','Minimum touch target remains 44 pixels.',56,44,80,2,'integer'),
      range('touch.rightInset','Distance from edge','Keep controls inside your screen’s safe area.',16,0,64,2,'integer'),
      range('touch.rightLift','Vertical lift','Move the right control group together.',28,8,120,2,'integer'),
    ]),
    group('Response',[
      range('touch.moveDeadZone','Movement dead zone','The neutral area before movement begins.',.14,.04,.4),
      range('touch.lookDeadZone','Aim dead zone','The neutral area before aim direction changes.',.12,.04,.4),
      range('touch.touchSensitivity','Fire-drag sensitivity','Aim response when dragging the deliberate Fire button.',.85,.2,2,.05),
    ]),
  ]},
  {id:'horror',label:'Horror',title:'Set the level of detail',note:'Presentation choices keep combat, collision and dismemberment behavior consistent.',groups:[
    group('Bodies & injury',[
      select('gore','Blood & gore','Full shows blood and wound detail. Reduced limits it. Off removes blood and wounds while keeping readable missing-limb silhouettes.','full',[['full','Full'],['reduced','Reduced'],['off','Off']]),
      select('corpseDetail','Body detail','Detailed preserves injury anatomy. Simple draws lighter silhouettes. Bodies remain where they fell.','detailed',[['detailed','Detailed'],['simple','Simple']]),
    ]),
  ]},
]);
export const SETTINGS_FIELDS=Object.freeze(preferenceFields(SETTINGS_TABS));
export function normalizeSettings(raw={}, {reducedMotion=false}={}) {
  if(!raw||typeof raw!=='object'||Array.isArray(raw))raw={};
  const out=normalizePreferences(SETTINGS_TABS,raw);
  if(typeof raw.reducedMotion!=='boolean')out.reducedMotion=!!reducedMotion;
  if(!['simple','moderate','expert'].includes(raw.guidance)&&raw.tutorials===false)out.guidance='moderate';
  out.tutorials=out.guidance==='simple';
  out.touch=normalizeTouchSettings(raw.touch&&typeof raw.touch==='object'?raw.touch:{});
  out.bindings=normalizeBindings(raw.bindings);
  return out;
}
export function resetSettingsSection(settings,tabId,{reducedMotion=false}={}) {
  const result=normalizeSettings(settings,{reducedMotion}),defaults=normalizeSettings({}, {reducedMotion});
  const tab=SETTINGS_TABS.find(item=>item.id===tabId);
  if(!tab)return result;
  for(const field of tab.groups.flatMap(group=>group.fields))setPreference(result,field.key,field.default);
  if(tabId==='display')result.reducedMotion=defaults.reducedMotion;
  if(tabId==='keyboard')result.bindings=normalizeBindings();
  result.tutorials=result.guidance==='simple';
  return result;
}
