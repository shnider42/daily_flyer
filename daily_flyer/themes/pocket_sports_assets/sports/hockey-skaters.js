import { SPORTS } from "./rules.js";
import { GOAL_LINE } from "./hockey-geometry.js";
import { kitFor, jersey, helmet, numeral } from "./hockey-kit.js";
// Build a pose in skater-local coordinates, then project height toward the top
// of the screen. The ground plane still goes through the existing ice camera.
const TAU = Math.PI * 2, INK = "#071526";
const unit = x => Math.min(1, Math.max(0, x || 0));
const sides = [-1, 1];
const mix = (a,b,t) => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t];
// Normalized right and forward vectors keep half stick deflection from
// shrinking a limb. Negative screen depth draws first in either orientation.
export function skaterPose(p, time, rotated, carrying, fighting, reduced, size=1) {
  const length = Math.hypot(p.fx,p.fy);
  const fx = length ? p.fx/length : 0, fy = length ? p.fy/length : p.side ? 1 : -1;
  const dx = rotated ? -fy : fx, dy = rotated ? fx : fy;
  const point = (lateral, forward, z, depth=.5) =>
    [-dy*lateral + dx*forward, (dx*lateral + dy*forward)*depth - z*.79];
  const hand = p.hand === "L" ? -1 : 1;
  const pace = unit(Math.hypot(p.vx,p.vy)/275);
  const beat = time*12 + p.id*2.27;
  const stride = p.keeper || reduced ? 0 : Math.sin(beat)*pace;
  const glide = p.keeper || reduced ? 0 : Math.cos(beat)*pace;
  const check = unit(p.hitTime/.15);
  const poke = unit(p.pokeTime/.12);
  const brace = unit(p.stun/.55);
  const drop = Math.max(unit(p.butterfly/.13), unit(p.blockTime/.13)*.84);
  const lean = unit(pace*.7 + check*.65 + poke*.4);
  const turn = Math.max(-1,Math.min(1, (p.vx*fy-p.vy*fx)/175 || 0));
  const crouch = 5*lean + 13*drop + 9*brace + (p.keeper ? 4 : 0);
  const sway = fighting && !reduced ? Math.sin(beat*1.5) : 0;
  const shift = 5*turn + 2.8*stride + hand*check*6 + sway*4;
  const hipZ = 30 - crouch*.8;
  // Counter a little of the forward lean in the near view. Shoulders stay
  // visibly above the belt even at the bottom of a stride or a butterfly.
  const shoulderZ = 53 - crouch - Math.abs(stride)*1.35 + dy*(4+lean*3);
  const pitch = 2 + 7*lean - 4*brace;
  const chest = point(shift,pitch,shoulderZ);
  const head = point(shift+turn*2, pitch+4, shoulderZ+14+Math.max(0,dy)*2);
  const hips = point(shift*.25,-4,hipZ);
  const feet = sides.map(s => {
    const push = Math.max(0,s*stride);
    const spread = (p.keeper ? 14 : 8) + 12*push + drop*18;
    const reach = -3 - stride*s*8;
    const lift = Math.max(0,-glide*s)*3;
    return { skate:point(s*spread,reach,lift), blade:point(s*spread,reach,0),
      toe:point(s*(spread+2+5*push),reach+10,lift+1),
      knee:point(shift*.35+s*(9+6*push+2*drop),3-s*stride*4,hipZ*.54+lift*.6),
      hip:point(s*6+shift*.25,-4,hipZ) };
  });
  const wind = p.shotWindup > 0 ? unit(p.shotWindup/.09) : unit(p.shotHold/.45);
  const follow = unit(p.shotPoseTime/.18), lift = p.skillName === "STICK LIFT" && p.moveTime > 0;
  const bladeZ = 1 + wind*44 + follow*23 + (lift ? 15 : 0);
  // Small-screen legibility may enlarge a model. Keep the blade on the
  // same puck contact point in world coordinates regardless of that scale.
  const reach = (carrying ? 16/size : p.keeper ? 23 : 32) + poke*21 + follow*10 - wind*51;
  const bladeLength = carrying ? 21 + 2.5*glide : 14;
  const outside = hand*((carrying ? bladeLength : p.keeper ? 37 : 33) + wind*15 - follow*36);
  const heel = point(outside,reach,bladeZ,1);
  const toe = point(outside-hand*bladeLength,reach+(carrying?0:4),bladeZ,1);
  const grip = point(-hand*7+shift, 13+6*poke+4*lean, shoulderZ-16 + wind*8);
  const gloves = sides.map(s => {
    const lower = s === hand;
    const punch = 16*Math.max(0,sway*s);
    const handPoint = fighting ? point(s*14,13+punch,shoulderZ+2) :
      p.keeper ? point(s*(21+5*drop),12+poke*9,lower?16:32-drop*7) :
      lower ? mix(grip,heel,.41) : grip;
    const shoulder=point(shift+s*12,pitch,shoulderZ);
    const resting=point(shift+s*(17+check*5),lower?9+lean*3-wind*14:2+glide*2,shoulderZ-13);
    const elbow=mix(resting,mix(shoulder,handPoint,.55),.35);
    return {s, lower, shoulder, elbow, hand:handPoint};
  });
  return {dx,dy,feet,hips,chest,head,gloves,heel,toe,
    bladeShadow:point(outside,reach,0,1),grip:p.keeper ? gloves[hand>0?1:0].hand : grip,drop};
}

function oval(c, a, rx, ry, fill, stroke, width=1.5) {
  c.beginPath(); c.ellipse(a[0],a[1],rx,ry,0,0,TAU);
  c.fillStyle = fill; c.fill();
  if (stroke) { c.lineWidth = width; c.strokeStyle = stroke; c.stroke(); }
}
function line(c,a,b,color,width) {
  c.beginPath(); c.moveTo(a[0],a[1]); c.lineTo(b[0],b[1]);
  c.strokeStyle = color; c.lineWidth = width; c.stroke();
}
function panel(c,points,color,stroke) {
  c.beginPath(); c.moveTo(...points[0]);
  for (let i=1;i<points.length;i++) c.lineTo(...points[i]);
  c.closePath(); c.fillStyle = color; c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = 2; c.stroke(); }
}


// Two tapered planes and a narrow reflected edge preserve the volume of
// each pad and sleeve during a stride. The brighter facet faces rink left.
function segment(c,a,b,w1,w2,material) {
  const dx=b[0]-a[0], dy=b[1]-a[1], len=Math.hypot(dx,dy);
  if (len<1) {
    oval(c,a,w1,w2,material.shade);
    return;
  }
  const side = dy+.36*dx>0 ? 1 : -1;
  const ex=-dy*side/len, ey=dx*side/len;
  const edge = (p,w)=>[p[0]+ex*w,p[1]+ey*w];
  const farA=edge(a,-w1), farB=edge(b,-w2), nearA=edge(a,w1), nearB=edge(b,w2);
  panel(c,[nearA,nearB,farB,farA],material.base,material.deep);
  panel(c,[farA,farB,edge(b,-w2*.25),edge(a,-w1*.3)],material.shade);
  panel(c,[nearA,nearB,edge(b,w2*.6),edge(a,w1*.45)],material.rim);
}

function legs(c,pose,kit,keeper) {
  const near=pose.dx>0?1:0;
  for(let i=0;i<2;i++) {
    const {skate,knee,hip,toe}=pose.feet[i?near:1-near];
    const rear=[skate[0],skate[1]-2.4], tip=[toe[0],toe[1]-2.4];
    line(c,skate,toe,"#5b7384",3.4);
    line(c,skate,toe,"#ffffff",1.6);
    line(c,rear,tip,INK,6.6);
    line(c,mix(rear,tip,.39),tip,"#304257",2.3);
    const ankle=mix(rear,knee,.2);
    oval(c,ankle,4.1,4.1,INK);
    if (keeper) {
      const pad=mix(knee,ankle,-.24);
      segment(c,pad,rear,8,7,kit.steel);
      line(c,pad,rear,"#fdfefd",10);
      line(c,mix(pad,rear,.38),mix(pad,rear,.68),kit.stripe.base,6);
      line(c,mix(pad,rear,.12),mix(pad,rear,.23),kit.pants.base,7);
    } else {
      segment(c,knee,ankle,5.4,3.6,kit.shirt);
      segment(c,mix(knee,ankle,.35),mix(knee,ankle,.61),5,4.6,kit.stripe);
    }
    oval(c,knee,5.9,5,kit.pants.shade);
    segment(c,hip,knee,6.8,6.2,kit.pants);
    line(c,mix(hip,knee,.21),mix(hip,knee,.83),kit.pants.light,1.8);
  }
}

function arm(c, glove, kit, keeper, fighting) {
  const {shoulder,elbow,hand} = glove;
  const {shirt,stripe,pants}=kit;
  const w=keeper?6.8:5.7;
  oval(c,shoulder,w+.6,w+.2,shirt.shade,shirt.deep,1.6);
  oval(c,elbow,w-.45,w-.45,shirt.shade);
  segment(c,shoulder,elbow,w+.5,w-1,shirt);
  oval(c,[shoulder[0]-1.4,shoulder[1]-2.1],w-.9,w*.45,shirt.rim);
  segment(c,mix(shoulder,elbow,.44),mix(shoulder,elbow,.74),w+.2,w,stripe);
  segment(c,elbow,hand,w-.85,w-1,shirt);
  segment(c,mix(elbow,hand,.15),mix(elbow,hand,.52),w-.2,w-.5,stripe);
  // The goalie's stick side wears a flat blocker. The free hand opens
  // into a pocket, facing the incoming puck.
  if (keeper && !fighting) {
    const [x,y]=hand;
    if (glove.lower) {
      segment(c,[x-2,y-7],[x+2,y+6],7.2,6.5,kit.steel);
      line(c,[x-1,y-4],[x+1,y+4],"#f5fbff",8);
      line(c,[x-4,y+3],[x+4,y],stripe.base,3);
    } else {
      oval(c,hand,9.4,8.3,"#f4faff",INK,2);
      oval(c,[x,y-1],6.2,5.5,pants.base);
      line(c,[x-3,y-4],[x+2,y+2],stripe.rim,1.6);
      line(c,[x+3,y-4],[x-2,y+2],stripe.rim,1.6);
    }
    return;
  }
  const r=4.9;
  oval(c,hand,r+.9,r,fighting?"#b63840":pants.shade,INK,1.6);
  const ridge=[hand[0]-r*.63,hand[1]-r*.43], end=[hand[0]+r*.54,hand[1]-r*.28];
  line(c,ridge,end,stripe.light,2.5);
  line(c,[ridge[0],ridge[1]+3],[end[0],end[1]+3],kit.pants.rim,1.2);
}

function stick(c,pose,kit) {
  const {grip,heel,toe} = pose;
  line(c,mix(grip,heel,-.11),heel,INK,3.7);
  line(c,mix(grip,heel,.25),mix(grip,heel,.74),"#829aa9",1.3);
  line(c,mix(grip,heel,.61),mix(grip,heel,.75),kit.stripe.light,2.1);
  line(c,heel,toe,INK,5.3);
  line(c,mix(heel,toe,.44),toe,"#ddf0f5",2.3);
  line(c,mix(heel,toe,.67),mix(heel,toe,.72),INK,2.7);
}

export function iceOrder(players, rotated) {
  return players.filter(p=>!p.offIce).sort((a,b)=>(rotated?a.x-b.x:a.y-b.y)||a.id-b.id);
}

export function drawSkaters(c, state, teams, {rotated, scale, preview, reduced, benchView}) {
  const size = Math.max(1,Math.min(1.52,(preview ? .4 : .61)/scale));
  const actors = iceOrder(state.players,rotated);
  const selected = !preview && !benchView && actors.find(p=>p.id===state.controlled);
  c.save();
  c.lineCap = c.lineJoin = "round";
  const poses = actors.map(p => skaterPose(p, state.time, rotated, state.ball.owner===p.id,
    state.fight?.players?.includes(p.id), reduced, size));
  // Shadows and the control ring share the skate plane, below every player.
  for (const [i,p] of actors.entries()) {
    c.save();
    c.translate(p.x,p.y);
    if (rotated) c.rotate(-Math.PI/2);
    c.scale(size,size);
    if (!preview) {
      const kit = kitFor(teams[p.side],p.side);
      const pose=poses[i];
      // Reflected silhouettes extend under the skate contact points.
      c.globalAlpha = .078;
      line(c,[0,8],[pose.chest[0],-pose.chest[1]*.65],kit.shirt.shade,19);
      oval(c,[pose.head[0],-pose.head[1]*.68],8,6,kit.helmet.base);
      c.globalAlpha = 1;
      for (const foot of pose.feet) oval(c,foot.blade,7,3.6,"#0c264749");
      if (!state.fight?.players?.includes(p.id)) line(c,[3,2],pose.bladeShadow,"#23487328",2.6);
    }
    oval(c,[7,5],p.keeper ? 27 : 22,10,"#0d284824");
    oval(c,[1,2],13,5,"#00173132");
    if (p === selected) {
      oval(c,[0,0],26,16,"#37dbfe22","#052237",6);
      c.strokeStyle="#66eaff"; c.lineWidth=3; c.stroke();
    }
    c.restore();
  }
  for (const [i,p] of actors.entries()) {
    const fighting = state.fight?.players?.includes(p.id);
    const pose = poses[i];
    const kit = kitFor(teams[p.side],p.side);
    c.save();
    c.translate(p.x,p.y);
    if (rotated) c.rotate(-Math.PI/2);
    c.scale(size,size);
    legs(c,pose,kit,p.keeper);
    const near = pose.dx>0 ? 1 : 0;
    const behind = pose.dy<-.55;
    arm(c,pose.gloves[1-near],kit,p.keeper,fighting);
    if (behind) {
      if (!fighting) stick(c,pose,kit);
      arm(c,pose.gloves[near],kit,p.keeper,fighting);
    }
    jersey(c,pose,kit,String(p.number),p.keeper);
    if (!behind) {
      if (!fighting) stick(c,pose,kit);
      arm(c,pose.gloves[near],kit,p.keeper,fighting);
    }
    if (Math.abs(pose.dy)<.55) {
      const [x,y]=pose.gloves[near].shoulder;
      numeral(c,kit,String(p.number),x,y+1,.68,.8);
    }
    helmet(c,pose,kit,p.keeper);
    c.restore();
  }
  if (selected) {
    c.save();
    c.translate(selected.x,selected.y);
    if (rotated) c.rotate(-Math.PI/2);
    const top = -73*size;
    panel(c,[[-7*size,top],[7*size,top],[0,top+7*size]],"#63eaff",INK);
    const label = selected.name.split(" ").at(-1);
    const font = Math.max(15,10/scale);
    c.font = `bold ${font}px system-ui`;
    c.textAlign = "center";
    const half = (c.measureText(label).width + font)/2;
    // At the far end the normal foot label would cover the crossbar
    // and hide close passes from behind the net. Keep it up at the shoulder.
    const farEnd = !rotated && selected.y<GOAL_LINE &&
      Math.abs(selected.x-SPORTS.hockey.width/2)<SPORTS.hockey.goal/2+half+8;
    if (farEnd) c.translate(half+34*size,0);
    const y = (farEnd?-43:35)*size;
    c.fillStyle = "#082334eb"; c.beginPath(); c.roundRect(-half,y,half*2,font*1.5,5); c.fill();
    c.fillStyle = "#f1f8ed"; c.fillText(label,0,y+font*1.1);
    c.restore();
  }
  c.restore();
}
