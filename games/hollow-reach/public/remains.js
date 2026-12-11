/* Persistent, cacheable station remains. This module only paints: it never
 * changes combat, collision, visibility or random simulation state. */
const TAU=Math.PI*2;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const fraction=n=>n-Math.floor(n);
const hash=(n,s=0)=>fraction(Math.sin(n*12.9898+s*78.233)*43758.5453);
const path=(c,pts,fill,stroke,width=1)=>{c.beginPath();for(let i=0;i<pts.length;i++)i?c.lineTo(...pts[i]):c.moveTo(...pts[i]);c.closePath();if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}};
const line=(c,pts,color,width)=>{c.beginPath();for(let i=0;i<pts.length;i++)i?c.lineTo(...pts[i]):c.moveTo(...pts[i]);c.strokeStyle=color;c.lineWidth=width;c.stroke();};
const oval=(c,x,y,rx,ry,color)=>{c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fillStyle=color;c.fill();};
const plate=(c,x,y,w,h,color,edge)=>path(c,[[x+2,y],[x+w-2,y],[x+w,y+2],[x+w,y+h-2],[x+w-2,y+h],[x+2,y+h],[x,y+h-2],[x,y+2]],color,edge);
const style=options=>({gore:['full','reduced','off'].includes(options?.gore)?options.gore:'full',simple:options?.corpseDetail==='simple'});

/** Maximum art extent is 104 world units from the body center (including a
 * brute's splayed limbs); a 220px square is sufficient for a settled sprite. */
export function drawRemains(c,body,options={}){
  const {gore,simple}=style(options),crew=body.kind==='body'||body.type==='crew';
  const state=body.remains||{},seed=Number(body.seed)||Number(body.x)*.17+Number(body.y)*.11;
  const size=crew?1:body.type==='brute'?1.45:body.type==='skitter'?.76:1;
  const pose=Math.floor(state.pose??body.pose??hash(seed)*3)%3;
  const collapse=state.settled===false?clamp((state.age||0)/.7,0,1):1;
  const crush=clamp(state.crush||0,0,2),blood=gore!=='off';
  const suit=crew?(body.suit==='medical'?'#64767a':body.suit==='security'?'#515c69':'#6f6855'):'#4b5350';
  const skin=crew?'#a79b87':body.type==='spitter'?'#9caa80':'#a9a084';
  c.save();c.translate(body.x||0,body.y||0);c.rotate(body.a??body.angle??0);c.scale(size,size);
  c.lineCap='round';c.lineJoin='round';
  oval(c,-3,6,41,23,'#010609a8');
  // Every attached limb has an upper segment, a joint and a relaxed extremity.
  // Missing limbs stay missing, while crew uniforms remain recognizably human.
  for(const side of [-1,1]){
    const arm=side<0?'armL':'armR',leg=side<0?'legL':'legR';
    const relaxed=side*(pose===1?1.25:pose===2?.65:1);
    if(crew||body.limbs?.[leg]>0){
      const knee=[-24-(side<0&&pose===2?7:0),side*(12+collapse*6)];
      const foot=[-43-(side>0&&pose===1?7:0),side*(20+collapse*(pose===0?7:1))];
      line(c,[[-9,side*7],knee,foot],'#121b1f',13);
      line(c,[[-9,side*7],knee,foot],crew?suit:'#665b4b',9);
      if(!simple){oval(c,...knee,6,5,crew?'#8b9386':skin);line(c,[[-12,side*9],knee],'#929584',2);}
      if(crew)plate(c,foot[0]-8,foot[1]-5,14,11,'#293439','#899084');
      else line(c,[foot,[foot[0]+9,foot[1]+side*3]],skin,3.5);
    }else if(blood){oval(c,-14,side*9,5,4,gore==='full'?'#65282b':'#554143');}
    if(crew||body.limbs?.[arm]>0){
      const elbow=[pose===2?-10:8,relaxed*(23+collapse*6)];
      const hand=[pose===1?-14:30,relaxed*(31+collapse*8)];
      line(c,[[6,side*11],elbow,hand],'#172023',11);
      line(c,[[6,side*11],elbow,hand],crew?suit:'#70604e',7);
      if(!simple){oval(c,...elbow,4,4,skin);line(c,[elbow,hand],crew?'#91988b':skin,2.5);}
      if(crew){oval(c,...hand,5,3.5,'#b0a38b');}
      else path(c,[[hand[0]-4,hand[1]],[hand[0]+20,hand[1]+side*7],[hand[0]+4,hand[1]+side*5]],skin,'#c3bca050');
    }else if(blood){oval(c,5,side*13,5,3.5,gore==='full'?'#69282b':'#554143');}
  }
  // The same torso, suit straps and spinal plates used by living figures.
  path(c,[[-25,-11],[-12,-17],[8,-15],[21,-7],[18,9],[3,17],[-23,12]],crew?suit:'#70614f','#b2a98a65');
  if(!simple){
    plate(c,-23,-10,12,21,'#26363b','#819186');
    for(let i=0;i<4;i++)line(c,[[-8+i*6,-12],[-5+i*6,-3],[-8+i*6,12]],crew?'#363f3d':skin,2.4);
    line(c,[[-20,0],[12,0]],'#b0af97',2.5);
    if(crew){
      plate(c,1,-14,9,6,body.suit==='medical'?'#b1bdac':'#9b8660','#d1c6a866');
      plate(c,-3,8,8,5,'#334044','#7f9189');
      for(let i=0;i<4;i++)c.fillRect(-20,-7+i*4,3,2);
    }
  }
  const headX=pose===1?20:27,headY=pose===2?-8:2;
  line(c,[[15,0],[headX,headY]],crew?'#777b6b':skin,8);
  oval(c,headX,headY,crew?10:11,crew?8:9,skin);
  if(!simple){
    if(crew){
      path(c,[[headX-7,headY-7],[headX+5,headY-8],[headX+9,headY],[headX+3,headY+3],[headX-7,headY+1]],'#263c46','#95aaa555');
      line(c,[[headX+3,headY-6],[headX+6,headY-1]],'#94b6b1',1.5);
      line(c,[[12,-9],[14,-14],[23,-12]],'#313f3e',3);
    }else{
      path(c,[[headX+3,headY-5],[headX+9,headY-1],[headX+5,headY+6],[headX-3,headY+5]],gore==='off'?'#4d4e43':'#392729');
      line(c,[[headX,headY-4],[headX+5,headY-4]],'#ded3af',1.5);
    }
  }
  if(blood){
    const amount=gore==='full'?1:.35;
    c.globalAlpha*=amount;
    path(c,[[-11,-6],[-1,-10],[9,-4],[5,3],[-2,8],[-12,4]],'#542427');
    if(gore==='full'&&!simple){
      line(c,[[-9,-3],[-2,1],[5,-3]],'#a2584c',2.5);
      line(c,[[-4,-6],[0,-1],[-2,6]],'#ba8971',1.5);
      if(crush){path(c,[[-17,-8],[6,-12],[18,-3],[10,12],[-12,10]],'#60292ac4');line(c,[[-13,-3],[-5,4],[4,0],[11,6]],'#b27761',3);}
      for(let i=0;i<5;i++)oval(c,-18+hash(seed,i)*39,-12+hash(seed+1,i)*24,1+hash(seed+3,i)*3,1+hash(seed+5,i)*2,'#8a3a36');
    }
  }
  c.restore();
}

/** Detached limbs retain identity; blood reduction never removes a hitbox cue.
 * Returns false for non-limb decals so the caller can use its usual painter. */
export function drawDebris(c,decal,options={}){
  if(decal.kind!=='limb')return false;
  const {gore,simple}=style(options),arm=String(decal.part).startsWith('arm');
  c.save();c.translate(decal.x||0,decal.y||0);c.rotate(decal.angle||0);c.scale(decal.scale||1,decal.scale||1);c.lineCap='round';
  oval(c,2,4,arm?20:18,9,'#01070ba0');
  line(c,[[-12,-2],[0,3],[14,1]],'#24292a',10);
  line(c,[[-12,-3],[0,2],[14,0]],'#76614f',7);
  if(!simple){line(c,[[-8,-4],[1,0],[12,-2]],'#c0b194',2.5);oval(c,0,2,4,4,'#988d73');}
  if(arm)path(c,[[11,-3],[30,-5],[16,5]],'#beb293','#e1d2ab50');
  else plate(c,9,-5,13,10,'#50544b','#9e9b7e');
  if(gore!=='off'){oval(c,-13,-3,4,4,gore==='full'?'#68282a':'#554143');if(gore==='full'&&!simple){oval(c,-13,-3,2,1.7,'#c2ac87');line(c,[[-14,-2],[-18,1]],'#994b41',1.5);}}
  c.restore();return true;
}

/** Surface wounds are additive to the existing living silhouette. */
export function drawWoundOverlay(c,e,options={}){
  const {gore,simple}=style(options);if(e.dead)return;
  const scale=e.type==='brute'?1.45:e.type==='skitter'?.76:1;
  c.save();c.translate(e.x||0,e.y||0);c.rotate(e.a||0);c.scale(scale,scale);c.lineCap='round';
  if(gore==='off'){
    // Cover the old open torso with a pressure-fabric panel while preserving
    // the rib silhouette and all functional missing limbs.
    path(c,[[-12,-11],[10,-11],[14,7],[-11,11]],'#596254','#a49e8140');
    line(c,[[-5,-6],[-2,6]],'#899382',2);
  }else if((e.wounds||0)>0){
    const n=simple?1:Math.min(gore==='full'?5:2,e.wounds);
    for(let i=0;i<n;i++){
      const x=-11+hash(e.seed||1,i)*23,y=-10+hash(e.seed||1,i+7)*20;
      line(c,[[x-3,y-2],[x+2,y+4]],gore==='full'?'#68272a':'#66504a',3);
      if(gore==='full'&&!simple)line(c,[[x-2,y-2],[x+1,y+2]],'#b3755f',1);
    }
  }
  if(gore!=='off')for(const [id,x,y]of[['armL',5,-13],['armR',5,13],['legL',-14,-8],['legR',-14,8]])if(e.limbs?.[id]<=0){oval(c,x,y,4,3,gore==='full'?'#6b292c':'#61504a');if(gore==='full'&&!simple)oval(c,x,y,1.6,1.5,'#c1a988');}
  c.restore();
}
