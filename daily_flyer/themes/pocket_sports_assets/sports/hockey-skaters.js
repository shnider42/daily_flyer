// Build a pose in skater-local coordinates, then project height toward the top
// of the screen. The ground plane still goes through the existing ice camera.
const TAU = Math.PI * 2, INK = "#081929", STEEL = "#8da7ba", WHITE = "#f4fbff";
const unit = x => Math.min(1, Math.max(0, x || 0));
const sides = [-1, 1];
const mix = (a,b,t) => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t];
const tint = (color, value) => {
  const n = parseInt(color.slice(1),16);
  return "#" + [16,8,0].map(shift => {
    const channel = n >> shift & 255;
    return Math.round(channel*(1-Math.abs(value)) + 255*Math.max(0,value)).toString(16).padStart(2,"0");
  }).join("");
};
const kits = new WeakMap();
function kitFor(team, side) {
  if (!kits.has(team)) kits.set(team, []);
  const kitsBySide = kits.get(team);
  if (kitsBySide[side]) return kitsBySide[side];
  const [club, accent] = team.colors;
  const shirt = side ? WHITE : club, trim = side ? club : accent;
  return kitsBySide[side] = {
    shirt, trim, pads:side ? club : accent, trousers:tint(club,-.31),
    shade:tint(shirt,-.26), light:tint(shirt,.28), rim:tint(shirt,.55),
    helmet:side ? "#edf6ff" : tint(club,-.12), cap:side ? "#ffffff" : tint(club,.28),
    number:side || club === "#FFB81C" ? INK : WHITE,
  };
}

// Normalized right and forward vectors keep half stick deflection from
// shrinking a limb. Negative screen depth draws first in either orientation.
export function skaterPose(p, time, rotated, carrying, fighting, reduced) {
  const length = Math.hypot(p.fx,p.fy);
  const fx = length ? p.fx/length : 0, fy = length ? p.fy/length : p.side ? 1 : -1;
  const dx = rotated ? -fy : fx, dy = rotated ? fx : fy;
  const point = (lateral, forward, z) =>
    [-dy*lateral + dx*forward, dx*lateral + dy*forward - z*.68];
  const hand = p.hand === "L" ? -1 : 1;
  const pace = unit(Math.hypot(p.vx,p.vy)/275);
  const beat = time*13 + p.id*2.27;
  const stride = p.keeper || reduced ? 0 : Math.sin(beat)*pace;
  const check = unit(p.hitTime/.15);
  const poke = unit(p.pokeTime/.12);
  const brace = unit(p.stun/.55);
  const drop = Math.max(unit(p.butterfly/.13), unit(p.blockTime/.13)*.84);
  const lean = unit(pace*.7 + check*.65 + poke*.4);
  const turn = Math.max(-1,Math.min(1, (p.vx*fy-p.vy*fx)/175 || 0));
  const crouch = 5*lean + 11*drop + 9*brace + (p.keeper ? 4 : 0);
  const shift = 3*turn + 2*stride + hand*check*5;
  const hipZ = 25 - crouch*.8;
  // Counter a little of the forward lean in the near view. Shoulders stay
  // visibly above the belt even at the bottom of a stride or a butterfly.
  const shoulderZ = 49 - crouch - Math.abs(stride)*2 + Math.max(0,dy)*(7+lean*9+drop*4);
  const pitch = 1 + 6*lean - 4*brace;
  const chest = point(shift,pitch,shoulderZ);
  const head = point(shift, pitch+3, shoulderZ+16+Math.max(0,dy)*3);
  const hips = point(0,-4,hipZ);
  const feet = sides.map(s => {
    const push = Math.max(0,s*stride);
    const spread = (p.keeper ? 14 : 8) + 7*push + drop*11;
    const reach = -3 - stride*s*10;
    return { skate:point(s*spread,reach,0), toe:point(s*(spread+2*push),reach+9,1),
      knee:point(s*(9+4*push),6-s*stride*6,hipZ*.55), hip:point(s*6,-4,hipZ) };
  });
  const wind = p.shotWindup > 0 ? unit(p.shotWindup/.09) : unit(p.shotHold/.45);
  const follow = unit(p.shotPoseTime/.18), lift = p.skillName === "STICK LIFT" && p.moveTime > 0;
  const bladeZ = 1 + wind*44 + follow*23 + (lift ? 15 : 0);
  const reach = (carrying ? 16 : p.keeper ? 23 : 35) + poke*21 + follow*10 - wind*51;
  const outside = hand*((carrying ? 14 : p.keeper ? 32 : 27) + wind*15 - follow*36);
  const heel = point(outside,reach,bladeZ);
  const toe = point(outside - hand*(carrying ? 14 : 12),reach+(carrying?0:4),bladeZ);
  const grip = point(-hand*8+shift, 10+6*poke, shoulderZ-13 + wind*8);
  const gloves = sides.map(s => {
    const lower = s === hand;
    const punch = fighting && !reduced ? 12*Math.max(0,Math.sin(beat*1.5)*s) : 0;
    const handPoint = fighting ? point(s*14,13+punch,shoulderZ+2) :
      p.keeper ? point(s*(21+5*drop),12+poke*9,lower?16:32-drop*7) :
      lower ? mix(grip,heel,.42) : grip;
    return { s, near: dx*s, shoulder:point(shift+s*12,pitch,shoulderZ),
      elbow:point(shift+s*(18+check*4),lower?6-wind*14:1,shoulderZ-10), hand:handPoint };
  });
  return {dx,dy,feet,hips,chest,head,gloves,heel,toe,grip:p.keeper ? gloves[hand>0?1:0].hand : grip,drop};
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

function legs(c,pose,kit,keeper) {
  for (const foot of pose.feet) {
    const {skate,knee,hip,toe} = foot;
    line(c,skate,toe,INK,8);
    line(c,[skate[0],skate[1]+3],[toe[0],toe[1]+3],STEEL,2);
    line(c,knee,skate,INK,keeper?14:9);
    line(c,knee,skate,keeper?WHITE:kit.shirt,keeper?11:6);
    line(c,mix(knee,skate,.36),mix(knee,skate,.54),kit.pads,keeper?10:6);
    line(c,hip,knee,INK,12);
    line(c,hip,knee,kit.trousers,9);
    line(c,hip,mix(hip,knee,.72),kit.trim,2);
    if (keeper) {
      line(c,knee,skate,"#d4e3ee",8);
      line(c,knee,skate,WHITE,4);
    }
  }
}

function arm(c, glove, kit, keeper, fighting) {
  const {shoulder,elbow,hand} = glove;
  line(c,shoulder,elbow,INK,13);
  line(c,shoulder,elbow,kit.shirt,10);
  line(c,shoulder,mix(shoulder,elbow,.62),kit.light,7);
  line(c,elbow,hand,INK,10);
  line(c,elbow,hand,kit.shade,7);
  line(c,mix(elbow,hand,.15),mix(elbow,hand,.4),kit.trim,8);
  const r = keeper ? 7 : 5;
  oval(c,hand,r+1,r,fighting?"#b63840":keeper?WHITE:kit.trousers,INK,2);
  line(c,[hand[0]-r*.6,hand[1]-1],[hand[0]+r*.6,hand[1]-2],kit.trim,2);
}

function sweater(c,pose,kit,number,keeper) {
  const {chest:[x,y],hips:[u,v],dx} = pose;
  const w = (keeper?15:13) - 3*Math.abs(dx);
  const a = [x-w,y], b = [x+w,y], d = [u+w*.82,v+2], e = [u-w*.82,v+2];
  panel(c,[a,[x-1,y-4],b,d,e],kit.shirt,INK);
  panel(c,[b,d,mix(e,d,.72),mix(a,b,.74)],kit.shade);
  panel(c,[a,b,mix(b,d,.22),mix(a,e,.22)],kit.light);
  panel(c,[mix(a,e,.78),mix(b,d,.78),d,e],kit.trim);
  line(c,[x-w+1,y],[x+w-1,y],kit.light,4);
  const nx = (x+u)*.5, ny = y+(v-y)*.54;
  c.font = "900 12px system-ui,sans-serif";
  c.textAlign = "center";
  c.lineWidth = 2.2;
  c.strokeStyle = kit.shirt; c.strokeText(number,nx,ny+4);
  c.fillStyle = kit.number; c.fillText(number,nx,ny+4);
}

function helmet(c, pose, kit, keeper) {
  const {head:[x,y],dx,dy} = pose;
  const r = keeper?10.5:9.5;
  oval(c,[x,y+2],r,r*.93,INK,INK);
  if (dy>-.55) {
    const face = [x+dx*4,y+5+dy*2];
    oval(c,face,7,6,keeper?"#9caebe":"#c8916a",INK,1);
    line(c,[face[0]-4,face[1]+2],[face[0]+4,face[1]+2],INK,1.4);
  }
  oval(c,[x,y-1],r,r*.91,kit.helmet,INK,1.8);
  oval(c,[x-1.6,y-3],r*.78,r*.6,kit.cap);
  // The visor wraps around the front of the helmet. Its exposed portion
  // changes with the viewing direction even during a backwards glide.
  c.save();
  c.translate(x,y-1);
  c.rotate(Math.atan2(dy,dx)-Math.PI/2);
  line(c,[0,-r*.85],[0,r*.54],kit.trim,2.7);
  if (dy>-.55) {
    const depth = 6+2*dy;
    line(c,[-6,depth],[6,depth],INK,5);
    line(c,[-5,depth-1],[4,depth-1],"#95ddf4",1.8);
    if (keeper) for (const tx of [-4,0,4]) line(c,[tx,depth],[tx,depth+4],STEEL,1.1);
  }
  c.restore();
  line(c,[x-5,y-5],[x-2,y-6],"#ffffffab",2);
}

function stick(c,pose) {
  const {grip,heel,toe} = pose;
  line(c,grip,heel,"#091622",3.6);
  line(c,mix(grip,heel,.25),mix(grip,heel,.63),"#708699",1.5);
  line(c,heel,toe,INK,5);
  line(c,mix(heel,toe,.55),toe,"#ddebf0",2.5);
}

export function iceOrder(players, rotated) {
  return players.filter(p=>!p.offIce).sort((a,b)=>(rotated?a.x-b.x:a.y-b.y)||a.id-b.id);
}

export function drawSkaters(c, state, teams, {rotated, scale, preview, reduced, benchView}) {
  const size = Math.max(1,Math.min(1.46,(preview ? .39 : .53)/scale));
  const actors = iceOrder(state.players,rotated);
  const selected = !preview && !benchView && actors.find(p=>p.id===state.controlled);
  c.save();
  c.lineCap = c.lineJoin = "round";
  // Shadows and the control ring share the skate plane, below every player.
  for (const p of actors) {
    c.save();
    c.translate(p.x,p.y);
    if (rotated) c.rotate(-Math.PI/2);
    c.scale(size,size);
    if (!preview) {
      const kit = kitFor(teams[p.side],p.side);
      c.globalAlpha = .085;
      oval(c,[0,15],14,10,kit.shirt);
      oval(c,[0,24],8,5,kit.helmet);
      c.globalAlpha = 1;
    }
    oval(c,[5,4],p.keeper ? 24 : 20,9,"#0d28482b");
    oval(c,[1,2],13,5,"#00173132");
    if (p === selected) {
      oval(c,[0,0],26,16,"#37dbfe22","#052237",6);
      c.strokeStyle="#66eaff"; c.lineWidth=3; c.stroke();
    }
    c.restore();
  }
  for (const p of actors) {
    const fighting = state.fight?.players?.includes(p.id);
    const pose = skaterPose(p, state.time, rotated, state.ball.owner===p.id, fighting, reduced);
    const kit = kitFor(teams[p.side],p.side);
    c.save();
    c.translate(p.x,p.y);
    if (rotated) c.rotate(-Math.PI/2);
    c.scale(size,size);
    legs(c,pose,kit,p.keeper);
    const near = pose.dx>0 ? 1 : 0;
    const behind = pose.dy<-.38;
    arm(c,pose.gloves[1-near],kit,p.keeper,fighting);
    if (behind) {
      if (!fighting) stick(c,pose);
      arm(c,pose.gloves[near],kit,p.keeper,fighting);
    }
    sweater(c,pose,kit,String(p.number),p.keeper);
    if (!behind) {
      if (!fighting) stick(c,pose);
      arm(c,pose.gloves[near],kit,p.keeper,fighting);
    }
    helmet(c,pose,kit,p.keeper);
    c.restore();
  }
  if (selected) {
    c.save();
    c.translate(selected.x,selected.y);
    if (rotated) c.rotate(-Math.PI/2);
    const top = -69*size;
    panel(c,[[-7*size,top],[7*size,top],[0,top+7*size]],"#63eaff",INK);
    const label = selected.name.split(" ").at(-1);
    const font = Math.max(15,10/scale);
    c.font = `bold ${font}px system-ui`;
    c.textAlign = "center";
    const half = (c.measureText(label).width + font)/2;
    const y = 29*size;
    c.fillStyle = "#082334eb"; c.beginPath(); c.roundRect(-half,y,half*2,font*1.5,5); c.fill();
    c.fillStyle = "#f1f8ed"; c.fillText(label,0,y+font*1.1);
    c.restore();
  }
  c.restore();
}
