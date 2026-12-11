/** CHALK's touch framing adapted from renderer.mjs at
 * c99f570253733b39ff796f929791037c5658322a. The actor stays at the center of
 * usable battlefield space, including at map edges and while zoom eases.
 * Reckoning keeps its existing world scale and {x,y,scale} camera contract.
 */
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const finite=(value,fallback)=>Number.isFinite(value)?value:fallback;

export function combatPlayableRect(viewport,{touch=false,insets={}}={}){
  const width=Math.max(1,finite(viewport?.w,1)),height=Math.max(1,finite(viewport?.h,1));
  if(!touch)return{left:0,top:0,right:width,bottom:height,width,height,cx:width/2,cy:height/2};
  const portrait=height>width,minWidth=Math.min(width,180),minHeight=Math.min(height,96);
  const left=clamp(finite(insets.left,12),0,width-minWidth);
  const right=width-clamp(finite(insets.right,12),0,width-left-minWidth);
  const top=clamp(finite(insets.top,portrait?140:96),0,height-minHeight);
  const bottom=height-clamp(finite(insets.bottom,portrait?180:130),0,height-top-minHeight);
  return{left,top,right,bottom,width:right-left,height:bottom-top,cx:(left+right)/2,cy:(top+bottom)/2};
}

/** Mutates and returns camera. Insets and viewport sizes are CSS pixels; x/y
 * are world coordinates. Call before screen/world input mapping, and again
 * with dt:0 after movement so mobile framing uses that exact player position.
 * Rendering must use this scale and translation without another edge clamp.
 */
export function updateCombatCamera(camera,{player,world,viewport,touch=false,insets={},zoom=1,dt=1/60,reducedMotion=false,snap=false}={}){
  if(!camera||!player||!world)return camera;
  const width=Math.max(1,finite(viewport?.w,1)),height=Math.max(1,finite(viewport?.h,1));
  const safe=combatPlayableRect({w:width,h:height},{touch,insets});
  const scale=clamp(Math.min(width/1050,height/650),.68,1.15)*clamp(finite(zoom,1),.7,1.3);
  const layoutKey=`${width}:${height}:${safe.left}:${safe.top}:${safe.right}:${safe.bottom}:${!!touch}`;
  const reset=snap||!camera.ready||camera.layoutKey!==layoutKey||!Number.isFinite(camera.scale)||camera.scale<=0;
  const amount=reset||reducedMotion?1:1-Math.exp(-Math.max(0,finite(dt,0))*(touch?12:18));
  camera.scale=reset?scale:camera.scale+(scale-camera.scale)*amount;
  let x=finite(player.x,0),y=finite(player.y,0);
  if(touch){
    // Use the eased scale, not the target scale. Otherwise a zoom or changing
    // Safari viewport displaces the soldier from beneath the same thumb aim.
    x-=(safe.cx-width/2)/camera.scale;y-=(safe.cy-height/2)/camera.scale;
    camera.x=x;camera.y=y;
  }else{
    const halfW=width/(2*camera.scale),halfH=height/(2*camera.scale),allowance=40/camera.scale;
    const worldWidth=Math.max(1,finite(world.width,width/camera.scale)),worldHeight=Math.max(1,finite(world.height,height/camera.scale));
    x=worldWidth<=halfW*2?worldWidth/2:clamp(x,halfW-allowance,worldWidth-halfW+allowance);
    y=worldHeight<=halfH*2?worldHeight/2:clamp(y,halfH-allowance,worldHeight-halfH+allowance);
    camera.x=reset||!Number.isFinite(camera.x)?x:camera.x+(x-camera.x)*amount;
    camera.y=reset||!Number.isFinite(camera.y)?y:camera.y+(y-camera.y)*amount;
  }
  camera.safeRect=safe;camera.ready=true;camera.layoutKey=layoutKey;
  return camera;
}
