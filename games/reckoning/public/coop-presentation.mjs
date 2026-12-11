import { lineOfSight } from './combat.mjs';
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

export function coopNetworkInput(controls,game,settings={}){
  const input={...controls,autoReload:settings.autoReload!==false},player=game.player;
  if(!player||!controls.aimActive)return input;
  if(Number.isFinite(controls.aimAngle)){
    if(controls.fire&&settings.aimAssist!==false){
      const difference=angle=>Math.atan2(Math.sin(angle-controls.aimAngle),Math.cos(angle-controls.aimAngle));
      const targets=game.world.enemies.filter(e=>e.health>0&&Math.hypot(e.x-player.x,e.y-player.y)<340&&lineOfSight(game.world,player,e,{cover:true})&&Math.abs(difference(Math.atan2(e.y-player.y,e.x-player.x)))<.11).sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y));
      if(targets[0])input.aimAngle+=difference(Math.atan2(targets[0].y-player.y,targets[0].x-player.x))*.55;
    }
  }else if(Number.isFinite(controls.aimX)&&Number.isFinite(controls.aimY)){
    const point=game.screenToWorld(controls.aimX*game.viewport.w,controls.aimY*game.viewport.h);
    input.aimAngle=Math.atan2(point.y-player.y,point.x-player.x);
  }
  return input;
}

/** A shared shot or blast has one source, but a different acoustic path for
 * each listener. Incoming artillery deliberately has no target position. */
export function localCoopSound(event,game){
  const detail={...(event.detail||{})},kind=event.kind||event.name,player=game.player;
  let volume=Number.isFinite(event.volume)?event.volume:1;
  delete detail.nearMiss;
  if(!player||detail.ambient||!Number.isFinite(detail.sourceX)||!Number.isFinite(detail.sourceY))return{kind,volume,detail};
  const dx=detail.sourceX-player.x,dy=detail.sourceY-player.y,distance=Math.hypot(dx,dy);
  detail.distanceMeters=distance/4;detail.pan=clamp(dx/Math.max(90,distance)*.88,-.88,.88);
  detail.isPlayer=detail.sourceId===player.id;detail.sourceId=detail.isPlayer?'player':detail.sourceId;
  detail.occluded=!lineOfSight(game.world,player,{x:detail.sourceX,y:detail.sourceY},{smoke:false});
  if(['explosion','distant-artillery','vehicle','aircraft','structure-collapse','bridge-collapse','step','hit'].includes(kind))volume*=1/(1+distance/(kind==='step'||kind==='hit'?70:500));
  const start=detail.projectileStart,end=detail.projectileEnd;
  if(kind==='enemy-shot'&&detail.hitActorId!==player.id&&start&&end){
    const vx=end.x-start.x,vy=end.y-start.y,length=vx*vx+vy*vy;
    const t=length?((player.x-start.x)*vx+(player.y-start.y)*vy)/length:-1;
    const x=start.x+vx*t,y=start.y+vy*t,miss=Math.hypot(x-player.x,y-player.y);
    if(t>0&&t<1&&miss>(player.r||12)+2&&miss<65)detail.nearMiss={pan:clamp((x-player.x)/65,-.75,.75),intensity:clamp(1-(miss-15)/50,0,1)};
  }
  return{kind,volume,detail};
}
