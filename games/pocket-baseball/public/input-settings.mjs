// Local controls and screen projection. These preferences never enter a replay
// or a multiplayer snapshot; only the resulting ordinary game command does.
const freeze = value => { Object.freeze(value); for (const item of Object.values(value)) if (item && typeof item === 'object') freeze(item); return value; };
export const INPUT_ACTIONS = freeze([
  {id:'primary',label:'Swing / pitch / throw / advance',group:'At the plate & on the mound',contexts:['bat','pitch','running','fielding','result'],keys:['Space']},
  {id:'power',label:'Power swing',group:'At the plate & on the mound',contexts:['bat'],keys:['ShiftLeft','ShiftRight']},
  {id:'bunt',label:'Bunt',group:'At the plate & on the mound',contexts:['bat'],keys:['KeyF']},
  {id:'callTime',label:'Call time (6 / 9 innings)',group:'At the plate & on the mound',contexts:['bat'],keys:['KeyT']},
  {id:'pitchout',label:'Pitchout',group:'At the plate & on the mound',contexts:['pitch'],keys:['KeyO']},
  ...['up','down','left','right'].map((direction,i)=>({id:`aim${direction[0].toUpperCase()}${direction.slice(1)}`,label:`Aim ${direction}`,group:'Aim',contexts:['bat','pitch'],keys:[['KeyW','KeyS','KeyA','KeyD'][i],`Arrow${direction[0].toUpperCase()}${direction.slice(1)}`]})),
  ...[1,2,3,4,5].map(slot=>({id:`slot${slot}`,label:slot<5?`Pitch ${slot} / ${['first','second','third','home'][slot-1]} base`:'Pitch 5',group:'Pitches & bases',contexts:slot<5?['pitch','running','fielding']:['pitch'],keys:[`Digit${slot}`]})),
  {id:'cycleRunner',label:'Select next runner',group:'Baserunning',contexts:['bat','running'],keys:['KeyR']},
  {id:'advance',label:'Advance runner',group:'Baserunning',contexts:['running'],keys:['KeyE']},
  {id:'hold',label:'Hold runner',group:'Baserunning',contexts:['running'],keys:['KeyQ']},
  {id:'retreat',label:'Return runner',group:'Baserunning',contexts:['running'],keys:['KeyB']},
  {id:'slide',label:'Slide',group:'Baserunning',contexts:['running'],keys:['KeyV']},
  {id:'leadLess',label:'Shorten lead',group:'Baserunning',contexts:['bat'],keys:['KeyZ']},
  {id:'leadMore',label:'Extend lead',group:'Baserunning',contexts:['bat'],keys:['KeyX']},
  {id:'steal',label:'Steal / cancel steal',group:'Baserunning',contexts:['bat'],keys:['KeyC']},
  {id:'next',label:'Next play',group:'Game menus',contexts:['result'],keys:['Enter']},
  {id:'pause',label:'Pause / resume',group:'Game menus',contexts:['all'],keys:['Escape']},
  {id:'roster',label:'Roster & bullpen',group:'Game menus',contexts:['all'],keys:['KeyL']},
  {id:'help',label:'Field guide',group:'Game menus',contexts:['all'],keys:['KeyH']},
  {id:'controls',label:'Controls',group:'Game menus',contexts:['all'],keys:['KeyK']},
  {id:'jab',label:'Jab',group:'Mound showdown',contexts:['fight'],keys:['KeyA','Space']},
  {id:'guard',label:'Guard',group:'Mound showdown',contexts:['fight'],keys:['KeyS']},
  {id:'dodge',label:'Dodge',group:'Mound showdown',contexts:['fight'],keys:['KeyD']},
]);
export const DEFAULT_BINDINGS = freeze(Object.fromEntries(INPUT_ACTIONS.map(action=>[action.id,[...action.keys]])));
const definition = id => INPUT_ACTIONS.find(action=>action.id===id);
export const normalizeInputMode = value => ['auto','desktop','touch'].includes(value)?value:'auto';
export const normalizeMouseAim = value => value==='pad'?'pad':'field';
export function resolveInputMode(preference,coarse=false,lastPointer=null){
  const mode=normalizeInputMode(preference);
  return mode==='auto'?(lastPointer==='touch'?'touch':lastPointer==='mouse'||lastPointer==='pen'||lastPointer==='keyboard'?'desktop':coarse?'touch':'desktop'):mode;
}
export function keyLabel(code){
  const special={Space:'Space',Enter:'Enter',Escape:'Esc',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',ShiftLeft:'Shift',ShiftRight:'Right Shift',Backspace:'Backspace',BracketLeft:'[',BracketRight:']',Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/',Backquote:'`',Minus:'−',Equal:'=',Backslash:'\\',PageUp:'Page Up',PageDown:'Page Down'};
  return special[code]||String(code||'').replace(/^Key/,'').replace(/^Digit/,'').replace(/^Numpad/,'Num ');
}
export function bindingLabel(bindings,id){return (bindings?.[id]||DEFAULT_BINDINGS[id]||[]).map(keyLabel).join(' / ');}
export function isBindableCode(code,action){
  if(code==='Escape')return action==='pause';
  return /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(Up|Down|Left|Right)|Space|Enter|Backspace|Shift(Left|Right)|Bracket(Left|Right)|Semicolon|Quote|Comma|Period|Slash|Backquote|Minus|Equal|Backslash|Home|End|PageUp|PageDown|Insert|Delete|F[1-4]|F[6-9]|F10)$/.test(code||'');
}
const sharedContext = (a,b) => a.contexts.includes('all')||b.contexts.includes('all')||a.contexts.some(c=>b.contexts.includes(c));
export function bindingConflict(bindings,id,code){
  const own=definition(id);if(!own)return null;
  return INPUT_ACTIONS.find(other=>other.id!==id&&sharedContext(own,other)&&(bindings?.[other.id]||other.keys).includes(code))||null;
}
export function rebindAction(bindings,id,code){
  if(!definition(id)||!isBindableCode(code,id))return {ok:false,error:'Choose a letter, number, arrow, Shift, or another ordinary game key. Tab and browser shortcuts stay available.'};
  const conflict=bindingConflict(bindings,id,code);
  if(conflict)return {ok:false,error:`${keyLabel(code)} already controls ${conflict.label.toLowerCase()} in the same part of the game.`};
  return {ok:true,bindings:{...bindings,[id]:[code]}};
}
export function normalizeBindings(saved){
  const result=Object.fromEntries(INPUT_ACTIONS.map(a=>[a.id,[...a.keys]]));
  if(!saved||typeof saved!=='object'||Array.isArray(saved))return result;
  const custom=new Set();
  for(const action of INPUT_ACTIONS){
    const values=saved[action.id];
    if(!Array.isArray(values)||!values.length||values.length>2)continue;
    const keys=[...new Set(values)];
    if(keys.every(code=>isBindableCode(code,action.id))){result[action.id]=keys;if(keys.join('|')!==action.keys.join('|'))custom.add(action.id);}
  }
  // An older saved layout may already use T. Give the new action a free key
  // instead of silently discarding a player's existing batting controls.
  if(!Object.hasOwn(saved,'callTime')){
    const candidates=['KeyT','KeyY','KeyU','KeyJ',...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(letter=>`Key${letter}`)];
    const free=candidates.find(code=>!bindingConflict(result,'callTime',code));
    if(free)result.callTime=[free];
  }
  // Load the whole saved mapping first: a key may legitimately have moved away
  // from another action. Resolve only actual conflicts in the final mapping.
  for(let pass=0;pass<INPUT_ACTIONS.length;pass++){
    const invalid=[...custom].filter(id=>result[id].some(code=>bindingConflict(result,id,code)));
    if(!invalid.length)break;
    for(const id of invalid){result[id]=[...DEFAULT_BINDINGS[id]];custom.delete(id);}
  }
  return result;
}
export function actionForKey(bindings,code,context){
  return INPUT_ACTIONS.find(action=>(action.contexts.includes('all')||action.contexts.includes(context))&&(bindings?.[action.id]||action.keys).includes(code))?.id||null;
}
export function keyHeld(pressed,bindings,action){return (bindings?.[action]||DEFAULT_BINDINGS[action]||[]).some(code=>pressed.has(code));}
export function keyboardAimVector(pressed,bindings){
  return {x:Number(keyHeld(pressed,bindings,'aimRight'))-Number(keyHeld(pressed,bindings,'aimLeft')),y:Number(keyHeld(pressed,bindings,'aimUp'))-Number(keyHeld(pressed,bindings,'aimDown'))};
}

/** Invert the projected plate plane, including perspective and the view's x
 * mirroring. Four projected points define a homography; no renderer internals
 * or hidden pitch target are used. Returns null for an unusable projection. */
export function aimFromScreen(point,project,area){
  if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y)||!area||!Number.isFinite(area.x)||!Number.isFinite(area.y)||!Number.isFinite(area.centerY)||typeof project!=='function')return null;
  const points=[[0,0],[1,0],[1,1],[0,1]].map(([x,y])=>project(x*area.x,area.centerY+y*area.y,-.045));
  if(points.some(p=>!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)))return null;
  const [p0,p1,p2,p3]=points,dx1=p1.x-p2.x,dx2=p3.x-p2.x,dy1=p1.y-p2.y,dy2=p3.y-p2.y;
  const sx=p0.x-p1.x+p2.x-p3.x,sy=p0.y-p1.y+p2.y-p3.y,det=dx1*dy2-dx2*dy1;
  if(Math.abs(det)<1e-8)return null;
  const g=(sx*dy2-dx2*sy)/det,h=(dx1*sy-sx*dy1)/det;
  const a=p1.x-p0.x+g*p1.x,b=p3.x-p0.x+h*p3.x,d=p1.y-p0.y+g*p1.y,e=p3.y-p0.y+h*p3.y;
  const ax=a-point.x*g,bx=b-point.x*h,ay=d-point.y*g,by=e-point.y*h,den=ax*by-bx*ay;
  if(Math.abs(den)<1e-8)return null;
  const px=point.x-p0.x,py=point.y-p0.y,x=(px*by-bx*py)/den,y=(ax*py-px*ay)/den;
  return Number.isFinite(x)&&Number.isFinite(y)?{x:Math.max(-1,Math.min(1,x)),y:Math.max(-1,Math.min(1,y))}:null;
}
