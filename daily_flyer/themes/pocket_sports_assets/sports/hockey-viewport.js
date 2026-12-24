import { fitSportsLayout, SPORTS_TOUCH_DEFAULTS, normalizeSportsSettings } from "../dfe-controls/layout.mjs";

// Keep both thumb groups out of the camera's playing area even while SKILL
// is open. The stick and the entire nine-cell face grid have stable anchors.
export const ICE_TOUCH = Object.freeze({
  ...SPORTS_TOUCH_DEFAULTS, moveSize: 88, buttonSize: 48, lift: 12, inset: 12, opacity:.72,
});

export function hockeyTouchSettings(saved) {
  const old = saved.hockeyTouch;
  if (!old) {
    return normalizeSportsSettings({
      ...ICE_TOUCH,
      ...(saved.stick && saved.stick !== 96 ? {moveSize:saved.stick}:{}),
      ...(saved.buttons && saved.buttons !== 62 ? {buttonSize:saved.buttons}:{}),
      sensitivity:saved.sensitivity, leftHanded:saved.leftHanded,
    });
  }
  if (!saved.hockeyTouchVersion) {
    // Migrate only the old unmodified layout. Keep custom sizes, placement,
    // opacity, hand and stick calibration, including a deliberate later reset.
    const keys = ["moveSize","buttonSize","lift","inset","opacity"];
    if (keys.every(k=>old[k] === SPORTS_TOUCH_DEFAULTS[k]))
      return normalizeSportsSettings({...old,...Object.fromEntries(keys.map(k=>[k,ICE_TOUCH[k]]))});
  }
  return normalizeSportsSettings({...ICE_TOUCH, ...old});
}

export function fitIceControls({width,height,safe={},settings}) {
  const s=normalizeSportsSettings(settings), left=safe.left||0, right=safe.right||0;
  const top=safe.top||0, bottom=safe.bottom||0;
  const w=width-left-right, h=height-top-bottom;
  const wide=width / Math.max(1,height) > 1.2;
  // On phones, keep room for the opposite thumb AND a usable central
  // window. Fitting never writes the smaller dimensions back to storage.
  const maxPad = wide ? Math.max(144, Math.floor((w-228)/2)) : Math.max(144, Math.min(w-118,Math.floor((h-62)*.44)));
  const moveFloor=108;
  const inset=Math.max(0,Math.min(s.inset,Math.floor((w-moveFloor-144-12)/2),wide?maxPad-144:64));
  // Landscape also reserves a top corner on each side for the shift
  // meter and movable overview, even at maximum lift and control size.
  const topRoom = wide ? 120 : 310;
  const cap=wide ? Math.max(144,Math.min(maxPad-inset,h-topRoom-8)) : maxPad;
  const compact=w<350 && !wide;
  const buttonSize=Math.max(44,Math.min(s.buttonSize,compact?44:80,Math.floor((Math.min(cap,w-inset*2-moveFloor-12)-12)/3)));
  const moveWidth=Math.min(cap,w-inset*2-12-(buttonSize*3+12));
  const moveSize=Math.max(72,Math.min(s.moveSize,compact?80:160,moveWidth,cap-52));
  const lift=Math.max(8, Math.min(s.lift, h - Math.max(buttonSize*3+12,moveSize+52) - topRoom));
  const layout=fitSportsLayout({width,height,safe,settings:{...s,inset,buttonSize,moveSize,lift}});
  const {controls:c,groups}=layout;
  // Keep the two line keys side by side even on narrow phones. Stacking
  // them would move the top key almost halfway up a short portrait screen.
  const row=Math.max(moveFloor,Math.min(moveWidth,Math.max(compact?108:124,c.move.width)));
  const x=s.leftHanded ? width-right-inset-row : left+inset;
  const b=c.pass.top+c.pass.height;
  const y=b-c.move.height-52;
  c.move.left=x+(row-c.move.width)/2;
  c.move.top=b-c.move.height;
  c.contain={left:x,top:y,width:(row-6)/2,height:44};
  c.sprint={...c.contain,left:x+(row+6)/2};
  groups.move={left:x,top:y,width:row,height:b-y};
  groups.utilities={left:x,top:y,width:row,height:44};
  layout.utilitiesInRow=true;
  layout.fitted ||= buttonSize<s.buttonSize || moveSize<s.moveSize || lift<s.lift || inset<s.inset;
  layout.wide=wide;
  return layout;
}

// All values are in CSS pixels relative to the stage. The rendered arena
// continues behind the glass at the edges. The tracked action and offscreen
// arrows stay in the unobstructed opening, independent of buffer resolution.
export function iceOpening(layout, width, height, stageTop) {
  const {move,actions}=layout.groups;
  const [l,r]=move.left<actions.left?[move,actions]:[actions,move];
  const gapStart=l.left+l.width, gapEnd=r.left;
  if (layout.wide) {
    return {left:gapStart+6,right:width-gapEnd+6,top:0,bottom:0,wide:true};
  }
  const stick=layout.controls.move;
  const mapSlot = l===move ? [stick.left+stick.width,r.left] : [gapStart,stick.left];
  return {left:0,right:0,top:24,bottom:height-Math.min(l.top,r.top)+stageTop+6,wide:false,mapSlot};
}
