/** Grounded fallen-body art. These are visual records, never damage or revival state. */
export const CASUALTY_LIMITS=Object.freeze({maxBodies:80,maxDetachedSegments:2,maxSegmentTravel:54,settleTime:.65});
const TAU=Math.PI*2;
const BLOOD='#4b2925',BLOOD_EDGE='#372721';
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const finite=(value,fallback=0)=>Number.isFinite(value)?value:fallback;
function hash(value){let seed=2166136261;for(const c of String(value??'casualty'))seed=Math.imul(seed^c.charCodeAt(0),16777619);return seed>>>0;}
function random(seed){let n=hash(seed);return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
const point=(x,y)=>({x,y});
const copy=p=>point(p.x,p.y);

function colors(side,nation){
  if(nation==='french')return {cloth:'#586c72',light:'#718087',dark:'#3e5157',leather:'#493f31',helmet:'#54686d',skin:'#9b8870'};
  if(nation==='american')return {cloth:'#65694e',light:'#7d8060',dark:'#454b39',leather:'#403a2d',helmet:'#626a51',skin:'#a08b72'};
  if(nation==='british')return {cloth:'#73694f',light:'#8b7e5c',dark:'#514b38',leather:'#493d2c',helmet:'#6e7055',skin:'#9f8870'};
  return side==='enemy'?{cloth:'#706851',light:'#887d61',dark:'#4a4939',leather:'#40392e',helmet:'#646650',skin:'#99846d'}:
    {cloth:'#626c59',light:'#79836a',dark:'#424f40',leather:'#3f3b2e',helmet:'#606d53',skin:'#a18b70'};
}

function pose(r,curled=false,variation=r){
  const s=r()<.5?-1:1;
  const spread=curled?3.5:6+r()*4.5;
  const kneeA=curled?-11:-16-r()*4,kneeB=curled?-12:-16-r()*3;
  const bodyPose={
    head:point(14.4,curled?-1.9*s:-.4+r()*2),headAngle:(r()-.5)*.7,
    torso:[point(-8,-6.1),point(6,-7.2),point(10,-3.6),point(9.6,3.9),point(4.5,6.5),point(-8,5.5)],
    limbs:[
      {id:'left-arm',kind:'arm',points:[point(5,-6.2),point(curled?8:3+r()*8,-12-r()*3),point(curled?13:10+r()*8,-9-r()*6)],width:4.4},
      {id:'right-arm',kind:'arm',points:[point(5,6),point(curled?-1:-3+r()*7,10+r()*3),point(curled?8:-7+r()*13,11+r()*5)],width:4.6},
      {id:'left-leg',kind:'leg',points:[point(-8,-3.8),point(kneeA,-spread),point(curled?-16:-28-r()*5,curled?-10:-spread-1+r()*3)],width:5.4},
      {id:'right-leg',kind:'leg',points:[point(-8,3.5),point(kneeB,spread*.8),point(curled?-18:-27-r()*6,curled?8:spread*.6+r()*4)],width:5.6},
    ],
  };
  // Independent pose variation keeps damage outcomes stable when art changes.
  // Limbs fall at their joints: a folded knee or an arm beneath the torso is
  // more convincing than a uniformly spread standing sprite.
  const [leftArm,rightArm,leftLeg,rightLeg]=bodyPose.limbs;
  const attitude=Math.floor(variation()*5),jitter=()=>variation()*3-1.5;
  bodyPose.attitude=attitude;
  if(curled){
    leftLeg.points[1]=point(-18,-7);leftLeg.points[2]=point(-12,-16);
    rightLeg.points[1]=point(-17,9);rightLeg.points[2]=point(-24,5);
    rightArm.points[1]=point(-1,10);rightArm.points[2]=point(5,3);
  }else if(attitude===0){
    leftArm.points[1]=point(11,-12);leftArm.points[2]=point(17,-8);
    rightArm.points[1]=point(7,13);rightArm.points[2]=point(14,10);
    rightLeg.points[1]=point(-19,7);rightLeg.points[2]=point(-27,16);
  }else if(attitude===1){
    leftLeg.points[1]=point(-19,-5);leftLeg.points[2]=point(-23,-17);
    rightLeg.points[1]=point(-18,8);rightLeg.points[2]=point(-30,6);
    rightArm.points[1]=point(-2,9);rightArm.points[2]=point(4,2);
    bodyPose.torso=bodyPose.torso.map(p=>point(p.x,p.y*.8));
  }else if(attitude===2){
    leftLeg.points[1]=point(-17,-12);leftLeg.points[2]=point(-12,-22);
    rightArm.points[1]=point(4,15);rightArm.points[2]=point(12,18);
  }else if(attitude===3){
    rightLeg.points[1]=point(-17,12);rightLeg.points[2]=point(-27,15);
    leftArm.points[1]=point(1,-12);leftArm.points[2]=point(-8,-10);
    rightArm.points[1]=point(10,12);rightArm.points[2]=point(13,4);
  }else{
    leftArm.points[1]=point(3,-11);leftArm.points[2]=point(10,-3);
    rightArm.points[1]=point(1,12);rightArm.points[2]=point(-7,14);
    leftLeg.points[1]=point(-20,-5);leftLeg.points[2]=point(-30,-10);
  }
  for(const limb of bodyPose.limbs)for(const p of limb.points.slice(1)){p.x+=jitter();p.y+=jitter();}
  return bodyPose;
}

/**
 * Pass lethal:true only after an irreversible death is confirmed. Revivable
 * casualties keep all anatomy even if a caller accidentally also sets lethal.
 * severity is local blast exposure (0..1), not a historical injury prediction.
 */
export function createCasualty({x=0,y=0,angle=0,side='enemy',nation,cause='bullet',severity=.35,seed,lethal=true,revivable=false}={}){
  const localSeed=seed??`${finite(x).toFixed(3)}:${finite(y).toFixed(3)}:${cause}:${side}`;
  const r=random(localSeed),fatal=lethal===true&&revivable!==true;
  const exposure=clamp(finite(severity,.35),0,1);
  const body={
    x:finite(x),y:finite(y),angle:Math.atan2(Math.sin(finite(angle)),Math.cos(finite(angle)))+(r()-.5)*.85,
    side,nation,cause:cause==='blast'?'blast':'bullet',severity:exposure,lethal:fatal,revivable:!fatal,
    age:0,seed:hash(localSeed),pose:pose(r,!fatal,random(`${localSeed}:stance`)),palette:colors(side,nation),detached:[],
    roll:(r()-.5)*.13,
    helmet:{x:10+r()*12,y:(r()<.5?-1:1)*(12+r()*11),angle:r()*TAU},
    kit:{x:-4-r()*14,y:(r()<.5?-1:1)*(11+r()*8),angle:(r()-.5)*1.6},
    stains:[],
  };
  if(fatal){
    const radius=body.cause==='blast'?8+exposure*7:6+r()*4;
    const outline=[];
    for(let i=0;i<13;i++){const a=i/13*TAU,m=.62+r()*.42;outline.push(point(Math.cos(a)*radius*m,Math.sin(a)*radius*.64*m));}
    body.stains.push({x:1+r()*6,y:(r()-.5)*8,angle:r()*TAU,outline});
  }
  // Fragmentation is occasional, confined to high local exposure, and contains
  // at most two distal sections. Bullet deaths never lose limbs here.
  if(fatal&&body.cause==='blast'&&exposure>=.72&&r()<.36+(exposure-.72)*1.3){
    const available=[...body.pose.limbs];
    const count=exposure>=.96&&r()<.22?2:1;
    for(let i=0;i<count;i++){
      const limb=available.splice(Math.floor(r()*available.length),1)[0];
      const from=copy(limb.points[1]),to=copy(limb.points[2]);
      const direction=Math.atan2(from.y,from.x)+(r()-.5)*1.3;
      const travel=18+r()*(CASUALTY_LIMITS.maxSegmentTravel-18);
      body.detached.push({id:limb.id,kind:limb.kind,width:limb.width,from,to,
        offset:point(Math.cos(direction)*travel,Math.sin(direction)*travel),turn:(r()-.5)*1.9,height:3+r()*4,
      });
    }
  }
  const wear=random(`${localSeed}:cloth`);
  body.faceDown=wear()<.66;body.helmetDropped=wear()<.7;body.kitDropped=wear()<.65;
  body.scuffs=Array.from({length:8},()=>({x:-7+wear()*14,y:-4+wear()*8,w:.8+wear()*2.4,h:.3+wear()*.9,angle:wear()*TAU}));
  return body;
}

/** Call only from the active simulation update. Drawing never advances time. */
export function advanceCasualties(bodies,dt,{paused=false}={}){
  if(paused||!Array.isArray(bodies)||!Number.isFinite(dt)||dt<=0)return;
  const elapsed=Math.min(dt,.1);
  for(const body of bodies)if(body&&typeof body==='object')body.age=Math.min(120,Math.max(0,finite(body.age))+elapsed);
}

function ellipse(g,color,x,y,rx,ry,angle=0){g.fillStyle=color;g.beginPath();g.ellipse(x,y,rx,ry,angle,0,TAU);g.fill();}
function polygon(g,color,points){g.fillStyle=color;g.beginPath();g.moveTo(points[0].x,points[0].y);for(const p of points.slice(1))g.lineTo(p.x,p.y);g.closePath();g.fill();}
function stroke(g,color,width,points){g.strokeStyle=color;g.lineWidth=width;g.lineCap='round';g.lineJoin='round';g.beginPath();g.moveTo(points[0].x,points[0].y);for(const p of points.slice(1))g.lineTo(p.x,p.y);g.stroke();}
function bodyTransform(g,body,reducedMotion){g.translate(body.x,body.y);const settle=reducedMotion?1:clamp(finite(body.age)/CASUALTY_LIMITS.settleTime,0,1);g.rotate(body.angle+body.roll*(1-settle)*(1-settle));}
function detailFull(options){return options.detail!=='reduced';}
function sectionTransform(g,part,body,reducedMotion){
  const t=reducedMotion?1:clamp(finite(body.age)/CASUALTY_LIMITS.settleTime,0,1),ease=1-(1-t)*(1-t);
  const lift=reducedMotion?0:Math.sin(t*Math.PI)*part.height;
  g.translate(part.from.x+part.offset.x*ease,part.from.y+part.offset.y*ease-lift);
  g.rotate(part.turn*ease);g.translate(-part.from.x,-part.from.y);
}

/** Soil disturbance and small irregular stains sit below bodies and actors. */
export function drawCasualtyGround(g,body,options={}){
  if(!body?.pose)return;
  g.save();bodyTransform(g,body,options.reducedMotion);
  ellipse(g,'rgba(24,28,22,.24)',-3,3,25,10,-.05);
  if(body.lethal&&detailFull(options)){
    const bloom=.25+.75*clamp(finite(body.age)/7,0,1);
    for(const stain of body.stains){
      g.save();g.translate(stain.x,stain.y);g.rotate(stain.angle);g.scale(bloom,bloom);
      polygon(g,BLOOD_EDGE,stain.outline);g.scale(.87,.82);polygon(g,BLOOD,stain.outline);g.restore();
    }
    for(const part of body.detached){
      g.save();sectionTransform(g,part,body,options.reducedMotion);
      ellipse(g,'rgba(25,27,21,.28)',part.to.x+1,part.to.y+3,part.kind==='leg'?7:5,3,.2);
      if(body.age>.25||options.reducedMotion)ellipse(g,BLOOD_EDGE,part.from.x,part.from.y,3.1,2.2,part.turn);
      g.restore();
    }
  }
  g.restore();
}

function extremity(g,palette,limb,pointAtEnd,previous){
  const a=Math.atan2(pointAtEnd.y-previous.y,pointAtEnd.x-previous.x);
  if(limb.kind==='leg'){
    const toe=point(pointAtEnd.x+Math.cos(a)*3.4,pointAtEnd.y+Math.sin(a)*3.4);
    stroke(g,palette.leather,4.7,[pointAtEnd,toe]);
    stroke(g,'#2e3128',1.3,[point(pointAtEnd.x+Math.sin(a)*2.1,pointAtEnd.y-Math.cos(a)*2.1),point(toe.x+Math.sin(a)*2.1,toe.y-Math.cos(a)*2.1)]);
  }else ellipse(g,palette.skin,pointAtEnd.x+Math.cos(a)*1.3,pointAtEnd.y+Math.sin(a)*1.3,2.6,1.6,a);
}
function limbSection(g,palette,limb,points,{severed=false}={}){
  stroke(g,palette.dark,limb.width+1.2,points);
  stroke(g,palette.cloth,limb.width,points);
  const first=points[0],last=points.at(-1);
  const middle=points.length===3?points[1]:point(first.x+(last.x-first.x)*.58,first.y+(last.y-first.y)*.58);
  stroke(g,palette.light,.7,[point(first.x,first.y-.7),point(middle.x,middle.y-.9),point(last.x,last.y-.7)]);
  stroke(g,'rgba(35,37,28,.29)',.6,[point(middle.x-1.8,middle.y-1.1),point(middle.x+1.3,middle.y+1.2)]);
  if(severed)woundEdge(g,last,limb.width);
}
function woundEdge(g,at,width){
  const w=width*.49;
  polygon(g,BLOOD_EDGE,[point(at.x-w,at.y-w*.4),point(at.x-w*.2,at.y-w*.9),point(at.x+w*.7,at.y-w*.62),point(at.x+w,at.y+w*.25),point(at.x+w*.24,at.y+w*.7),point(at.x-w*.7,at.y+w*.8)]);
  ellipse(g,BLOOD,at.x-.3,at.y+.2,w*.5,w*.45,.4);
}
function equipment(g,body,{helmet=true,kit=true}={}){
  const p=body.palette;
  if(kit){g.save();g.translate(body.kit.x,body.kit.y);g.rotate(body.kit.angle);g.fillStyle=p.dark;g.fillRect(-5,-3.5,10,7);g.fillStyle=p.leather;g.fillRect(-3,-3.6,1.5,7.2);g.fillRect(1.5,-3.6,1.5,7.2);g.fillStyle='#aaa184';g.fillRect(-.9,-.8,1.8,1.6);g.restore();}
  if(helmet){g.save();g.translate(body.helmet.x,body.helmet.y);g.rotate(body.helmet.angle);ellipse(g,'rgba(20,24,20,.24)',1.4,2,6.8,4.7);ellipse(g,p.dark,0,0,6.7,4.6);ellipse(g,p.helmet,-.7,-.7,5.6,4);stroke(g,'rgba(186,185,148,.35)',.8,[point(-4.2,-1.6),point(-1.6,-3),point(1.7,-2.7)]);g.restore();}
}

function anatomy(g,body,{reduced=false,wounded=false,time=0,reducedMotion=false}={}){
  const p=body.palette,pose=body.pose;
  const missing=new Set(reduced||wounded?[]:body.detached.map(part=>part.id));
  for(const limb of pose.limbs){
    const cut=missing.has(limb.id),points=cut?limb.points.slice(0,2):limb.points;
    limbSection(g,p,limb,points,{severed:cut});
    if(!cut)extremity(g,p,limb,points.at(-1),points.at(-2));
  }
  // Hips, coat and shoulder mass flatten into the ground, with no round
  // cartoon face or standing torso rotated on its side.
  polygon(g,p.dark,[point(-12.7,-4.8),point(-5.4,-6.1),point(-2.6,-2.3),point(-3.6,4.5),point(-10.8,5.6),point(-13.1,2.1)]);
  polygon(g,p.dark,pose.torso.map(v=>point(v.x,v.y+.8)));
  const breath=wounded&&!reducedMotion?Math.sin(time*1.5)*.18:0;
  polygon(g,p.cloth,pose.torso.map(v=>point(v.x,v.y+breath)));
  polygon(g,p.light,[point(-5,-4.5),point(4.8,-5.6),point(7.7,-3.5),point(3.7,-3),point(-6,-2.9)]);
  polygon(g,p.dark,[point(-5.6,2),point(1.9,1.2),point(6.8,2.5),point(4.2,3.1),point(-4.6,3.1)]);
  stroke(g,p.dark,.9,[point(-6,3.1),point(3.4,3.5),point(7,2.3)]);
  stroke(g,p.leather,1.8,[point(-5.8,-5.5),point(-5.8,5.1)]);
  stroke(g,p.leather,1.4,[point(5,-5.5),point(-3,4.7)]);
  g.fillStyle='#99967a';g.fillRect(-6.7,-.9,1.9,1.8);
  for(const scuff of body.scuffs??[]){
    ellipse(g,'rgba(43,42,30,.28)',scuff.x,scuff.y,scuff.w,scuff.h,scuff.angle);
  }
  const h=pose.head;
  ellipse(g,p.dark,h.x-1,h.y+1,4.6,3.6,pose.headAngle);
  ellipse(g,p.skin,h.x,h.y,3.9,3,pose.headAngle);
  // A side/back view and a narrow collar avoid an oversized, expressive head.
  if(body.faceDown){
    ellipse(g,'#534c3c',h.x+.7,h.y-.4,3.5,2.7,pose.headAngle);
    ellipse(g,'#68604a',h.x+.8,h.y-.9,2.5,1.6,pose.headAngle);
  }else{
    ellipse(g,'#534c3c',h.x+.7,h.y-1.3,3.5,1.7,pose.headAngle);
    stroke(g,'#756952',.7,[point(h.x-2.3,h.y+.5),point(h.x-1.9,h.y+1.8)]);
  }
  if(!body.helmetDropped){
    ellipse(g,p.dark,h.x+.2,h.y-.5,5,3.7,pose.headAngle);
    ellipse(g,p.helmet,h.x+.1,h.y-1.1,4.2,3,pose.headAngle);
    stroke(g,'rgba(177,177,143,.25)',.8,[point(h.x-2.7,h.y-1.7),point(h.x-.4,h.y-3.1),point(h.x+1.8,h.y-2.5)]);
  }
  stroke(g,p.dark,1.6,[point(10,-2.8),point(10.4,2.5)]);
  if(wounded){
    const arm=pose.limbs[1].points;
    stroke(g,'#c1bca3',2.7,[point(arm[1].x+1,arm[1].y-.8),point(arm[1].x+3.5,arm[1].y+.3)]);
  }
}

/** Full/reduced detail can be changed for already-existing casualties. */
export function drawCasualtyBody(g,body,options={}){
  if(!body?.pose)return;
  const full=detailFull(options),wounded=!body.lethal;
  g.save();bodyTransform(g,body,options.reducedMotion);
  if(body.lethal)equipment(g,body,{helmet:body.helmetDropped,kit:body.kitDropped});
  anatomy(g,body,{reduced:!full,wounded,time:finite(body.age),reducedMotion:options.reducedMotion});
  if(full&&body.lethal)for(const part of body.detached){
    g.save();sectionTransform(g,part,body,options.reducedMotion);
    limbSection(g,body.palette,part,[part.from,part.to]);
    woundEdge(g,part.from,part.width);
    extremity(g,body.palette,part,part.to,part.from);g.restore();
  }
  g.restore();
}

const woundedPoses=new WeakMap();
/** Safe replacement for a down/revivable soldier; no blood pool or detached parts. */
export function drawWoundedSoldier(g,actor,{time=0,reducedMotion=false}={}){
  if(!actor||typeof actor!=='object')return;
  let body=woundedPoses.get(actor);
  if(!body){body=createCasualty({...actor,seed:actor.id??actor.name??`${actor.x}:${actor.y}`,lethal:false,revivable:true});woundedPoses.set(actor,body);}
  g.save();g.translate(finite(actor.x),finite(actor.y));g.rotate(finite(actor.angle)+.22);
  ellipse(g,'rgba(21,27,21,.24)',-3,3,22,9,-.05);
  anatomy(g,body,{reduced:true,wounded:true,time:finite(time),reducedMotion});g.restore();
}
