export const ACTIONS = Object.freeze([
  {id:'forward',label:'Move forward',group:'Movement',keys:['KeyW','ArrowUp'],held:true},
  {id:'backward',label:'Move backward',group:'Movement',keys:['KeyS','ArrowDown'],held:true},
  {id:'left',label:'Move left',group:'Movement',keys:['KeyA','ArrowLeft'],held:true},
  {id:'right',label:'Move right',group:'Movement',keys:['KeyD','ArrowRight'],held:true},
  {id:'sprint',label:'Sprint',group:'Movement',keys:['ShiftLeft','ShiftRight'],held:true},
  {id:'fire',label:'Fire weapon',group:'Combat',keys:['Mouse0',null],held:true},
  {id:'reload',label:'Reload',group:'Combat',keys:['KeyR',null]},
  {id:'rotate',label:'Rotate cutter',group:'Combat',keys:['KeyC',null]},
  {id:'stomp',label:'Stomp / melee',group:'Combat',keys:['Space',null]},
  {id:'stasis',label:'Stasis pulse',group:'Combat',keys:['KeyQ','Mouse2']},
  {id:'kinesis',label:'Grab / throw canister',group:'Combat',keys:['KeyE',null]},
  {id:'weapon1',label:'Equip arc cutter',group:'Equipment',keys:['Digit1',null]},
  {id:'weapon2',label:'Equip scatter riveter',group:'Equipment',keys:['Digit2',null]},
  {id:'heal',label:'Use medkit',group:'Equipment',keys:['KeyH',null]},
  {id:'interact',label:'Interact / collect',group:'Equipment',keys:['KeyF',null]},
  {id:'map',label:'Station map',group:'Interface',keys:['Tab',null]},
  {id:'journal',label:'Station journal',group:'Interface',keys:['KeyJ',null],newDefault:true},
  {id:'locator',label:'Show objective direction',group:'Interface',keys:['KeyL',null]},
  {id:'tools',label:'Equipment actions',group:'Interface',keys:['KeyX',null]},
  {id:'zoomIn',label:'Zoom in',group:'Interface',keys:['Equal','WheelUp']},
  {id:'zoomOut',label:'Zoom out',group:'Interface',keys:['Minus','WheelDown']},
  {id:'fullscreen',label:'Toggle fullscreen',group:'Interface',keys:['KeyG',null]},
  {id:'pause',label:'Pause / resume',group:'Interface',keys:['Escape',null]},
]);
const allowed = code => typeof code === 'string' && /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Mouse[0-4]|Wheel(Up|Down)|F([1-9]|1[0-9]|2[0-4])|Numpad[A-Za-z0-9]+|Space|Escape|Tab|Enter|Backspace|Delete|Insert|Home|End|PageUp|PageDown|ShiftLeft|ShiftRight|AltLeft|AltRight|ControlLeft|ControlRight|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash|Backquote|Minus|Equal|CapsLock)$/.test(code);
export const isValidBinding = (code,actionId) => code===null || allowed(code)&&!(code.startsWith('Wheel')&&ACTIONS.find(a=>a.id===actionId)?.held);
export function normalizeBindings(raw={}) {
  if (!raw || typeof raw !== 'object') raw={};
  const out={};
  for (const a of ACTIONS) {
    const input=Array.isArray(raw[a.id])?raw[a.id]:a.keys;
    out[a.id]=[0,1].map(i=>isValidBinding(input[i],a.id)?input[i]:a.keys[i]??null);
    // Newly introduced defaults never take a key already chosen for an older action.
    if(a.newDefault&&!Array.isArray(raw[a.id]))out[a.id]=out[a.id].map(code=>code&&ACTIONS.some(other=>other.id!==a.id&&Array.isArray(raw[other.id])&&raw[other.id].includes(code))?null:code);
  }
  return out;
}
export function keyLabel(code) {
  if (!code) return '—';
  return ({Mouse0:'LMB',Mouse1:'MMB',Mouse2:'RMB',Mouse3:'Mouse 4',Mouse4:'Mouse 5',Space:'Space',ArrowUp:'Up',ArrowDown:'Down',ArrowLeft:'Left',ArrowRight:'Right',ShiftLeft:'L Shift',ShiftRight:'R Shift',ControlLeft:'L Ctrl',ControlRight:'R Ctrl',AltLeft:'L Alt',AltRight:'R Alt',WheelUp:'Wheel +',WheelDown:'Wheel −',Equal:'+',Minus:'−',Escape:'Esc',Backquote:'`',BracketLeft:'[',BracketRight:']',Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/',Backslash:'\\'})[code] || code.replace(/^Key|^Digit/,'');
}
export class ActionInput {
  constructor(bindings){this.bindings=normalizeBindings(bindings);this.keys=new Set();this.pending=new Set();}
  down(code){if(!allowed(code)||this.keys.has(code))return [];this.keys.add(code);const actions=ACTIONS.filter(a=>this.bindings[a.id].includes(code));for(const a of actions)if(!a.held)this.pending.add(a.id);return actions.map(a=>a.id);}
  up(code){this.keys.delete(code);}
  held(id){return this.bindings[id]?.some(code=>code&&this.keys.has(code))||false;}
  consume(){const out=new Set(this.pending);this.pending.clear();return out;}
  clear(){this.keys.clear();this.pending.clear();}
  hint(id){return keyLabel(this.bindings[id]?.find(Boolean));}
  conflicts(code,exceptId,exceptSlot){return ACTIONS.flatMap(a=>this.bindings[a.id].flatMap((key,slot)=>key===code&&(a.id!==exceptId||slot!==exceptSlot)?[{id:a.id,slot,label:a.label}]:[]));}
}
