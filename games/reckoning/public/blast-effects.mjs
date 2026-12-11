/** Impact-only artillery artwork. No queued-shell state is accepted here.
 * Four small cloud sprites are cached once; each blast has a fixed, bounded
 * set of soil fragments and smoke lobes rather than allocating per frame.
 */
const TAU=Math.PI*2;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const smooth=n=>{n=clamp(n,0,1);return n*n*(3-2*n);};
export const BLAST_LIMITS=Object.freeze({maxBlasts:10,nearClouds:9,distantClouds:5,nearDebris:18,distantDebris:7});

function random(seed){
  let value=(Number.isFinite(seed)?seed:1)>>>0;
  return()=>{value=(Math.imul(value,1664525)+1013904223)>>>0;return value/4294967296;};
}

export function createBlast({x,y,radius=76,distant=false,seed=1}={}){
  const rng=random(seed),scale=clamp((Number.isFinite(radius)?radius:76)/76,.35,1.65)*(distant?.54:1);
  const max=distant?8.6:11.8,wind=(rng()-.25)*9;
  const clouds=Array.from({length:distant?BLAST_LIMITS.distantClouds:BLAST_LIMITS.nearClouds},(_,i)=>{
    const angle=rng()*TAU;
    return{angle,offset:8+rng()*18,speed:9+rng()*18,radius:15+rng()*16,
      rise:14+rng()*21,delay:i===0?0:rng()*.28,rotation:rng()*TAU,
      stretch:.72+rng()*.52,shade:i%3===0?'ash':i%3===1?'smoke':'earth'};
  });
  const debris=Array.from({length:distant?BLAST_LIMITS.distantDebris:BLAST_LIMITS.nearDebris},()=>{
    const angle=rng()*TAU,speed=65+rng()*140;
    return{vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed*.65,lift:65+rng()*145,
      size:1.4+rng()*3.4,rotation:rng()*TAU,spin:(rng()-.5)*7,shade:rng()>.42?'#453a2c':'#988469'};
  });
  const rim=Array.from({length:18},(_,i)=>({angle:i*TAU/18,radius:23+rng()*11}));
  return{x:Number.isFinite(x)?x:0,y:Number.isFinite(y)?y:0,life:max,max,scale,distant:!!distant,wind,clouds,debris,rim};
}

const spriteCache=new Map();
const spritePalettes={
  earth:{body:[95,78,54],light:[165,145,112],dark:[48,43,34]},
  ash:{body:[112,111,96],light:[178,172,147],dark:[58,61,52]},
  smoke:{body:[65,66,58],light:[122,123,106],dark:[36,40,35]},
  dust:{body:[146,127,91],light:[194,175,132],dark:[83,72,52]},
};
const rgba=(color,alpha)=>`rgba(${color.join(',')},${alpha})`;

function cloudSprite(kind){
  if(spriteCache.has(kind))return spriteCache.get(kind);
  let canvas;
  if(typeof OffscreenCanvas==='function')canvas=new OffscreenCanvas(144,144);
  else if(typeof document!=='undefined'){canvas=document.createElement('canvas');canvas.width=canvas.height=144;}
  if(!canvas){spriteCache.set(kind,null);return null;}
  const g=canvas.getContext('2d'),palette=spritePalettes[kind],rng=random(4831+Object.keys(spritePalettes).indexOf(kind)*713);
  // Overlapping soft lobes give the plume a lit edge and a heavier underside.
  for(let i=0;i<10;i++){
    const angle=i*TAU/10,x=72+Math.cos(angle)*(i?24:0),y=72+Math.sin(angle)*(i?24:0),r=29+rng()*13;
    const gradient=g.createRadialGradient(x-5,y-7,2,x,y,r);
    gradient.addColorStop(0,rgba(palette.light,.24));gradient.addColorStop(.24,rgba(palette.body,.46));
    gradient.addColorStop(.7,rgba(palette.dark,.24));gradient.addColorStop(1,rgba(palette.dark,0));
    g.fillStyle=gradient;g.fillRect(x-r,y-r,r*2,r*2);
  }
  spriteCache.set(kind,canvas);return canvas;
}

function cloud(g,kind,x,y,radius,alpha,rotation=0,stretch=1){
  if(alpha<=.003||radius<=0)return;
  g.save();g.globalAlpha=clamp(alpha,0,1);g.translate(x,y);g.rotate(rotation);g.scale(1,stretch);
  const sprite=cloudSprite(kind);
  if(sprite)g.drawImage(sprite,-radius,-radius,radius*2,radius*2);
  else{
    // Canvas-free test contexts and unusual embeds still get a bounded shape.
    g.fillStyle=rgba(spritePalettes[kind].body,.44);g.beginPath();
    for(let i=0;i<7;i++){const a=i*TAU/7;g.moveTo(Math.cos(a)*radius*.28+radius*.53,Math.sin(a)*radius*.28);g.arc(Math.cos(a)*radius*.28,Math.sin(a)*radius*.28,radius*.53,0,TAU);}g.fill();
  }
  g.restore();
}

function craterPath(g,blast,multiplier=1){
  g.beginPath();blast.rim.forEach((point,i)=>{
    const x=Math.cos(point.angle)*point.radius*multiplier,y=Math.sin(point.angle)*point.radius*.64*multiplier;
    if(i)g.lineTo(x,y);else g.moveTo(x,y);
  });g.closePath();
}

export function drawBlastGround(g,blast,{reducedMotion=false,lowDetail=false}={}){
  if(!blast||blast.life<=0||!blast.rim)return;
  const age=Math.max(0,blast.max-blast.life),fade=smooth(blast.life/2.6),strength=blast.distant?.45:.72;
  g.save();g.translate(blast.x,blast.y);g.scale(blast.scale,blast.scale);
  // Soil is displaced on impact. The irregular lip remains after the smoke.
  g.globalAlpha=strength*fade;g.fillStyle='#3a3429';craterPath(g,blast,1.45);g.fill();
  g.fillStyle='#1f2520';craterPath(g,blast,.96);g.fill();
  g.globalAlpha=.4*fade;g.fillStyle='#8c7958';
  for(let i=0;i<blast.rim.length;i+=lowDetail?3:2){const point=blast.rim[i],r=point.radius*1.2;
    g.save();g.translate(Math.cos(point.angle)*r,Math.sin(point.angle)*r*.64);g.rotate(point.angle);g.fillRect(-4,-1.5,7,3);g.restore();}
  g.restore();
  if(reducedMotion||age>1.15||blast.distant&&lowDetail)return;
  // A broken, expanding dust front, not a predictive circle or target ring.
  const t=smooth(age/1.05),alpha=(1-smooth(age/1.15))*.75;
  const count=lowDetail?4:7;
  for(let i=0;i<count;i++){
    const point=blast.rim[(i*2+1)%blast.rim.length],angle=point.angle,r=(16+t*(70+point.radius*.5))*blast.scale;
    cloud(g,'dust',blast.x+Math.cos(angle)*r,blast.y+Math.sin(angle)*r*.62,
      (18+t*35)*blast.scale,alpha,angle,.54);
  }
}

export function drawBlastAir(g,blast,{reducedMotion=false,lowDetail=false}={}){
  if(!blast||blast.life<=0||!blast.clouds)return;
  const age=Math.max(0,blast.max-blast.life),scale=blast.scale;
  if(!reducedMotion&&age<.22){
    const glow=(1-age/.22)*(blast.distant?.48:.83),r=(23+smooth(age/.22)*25)*scale;
    // Brief, local heat at the instant of impact; no full-screen white flash.
    g.save();g.globalAlpha=glow;g.fillStyle='#e6bd72';g.beginPath();g.ellipse(blast.x,blast.y,r,r*.7,0,0,TAU);g.fill();
    g.fillStyle='#fff0be';g.beginPath();g.ellipse(blast.x-2*scale,blast.y-4*scale,r*.46,r*.5,0,0,TAU);g.fill();g.restore();
  }
  const viewAge=reducedMotion?2.4:age,fade=smooth((blast.max-age)/3.7);
  if(!reducedMotion&&age>.035&&age<.72){
    const burst=smooth(age/.2),settle=1-smooth((age-.24)/.48);
    g.save();g.translate(blast.x,blast.y);g.scale(scale,scale);
    for(let i=0;i<(lowDetail?3:6);i++){
      const jet=blast.clouds[i%blast.clouds.length],reach=(26+jet.speed*1.3)*burst;
      const tipX=Math.cos(jet.angle)*reach,tipY=Math.sin(jet.angle)*reach*.38-(26+jet.rise*1.2)*burst;
      g.globalAlpha=settle*.67;g.fillStyle=i%2?'#746044':'#3d372b';g.beginPath();
      g.moveTo(-8+i*2,5);g.lineTo(tipX-6,tipY+11);g.lineTo(tipX,tipY);
      g.lineTo(tipX+4,tipY+14);g.lineTo(10+i*2,4);g.closePath();g.fill();
    }g.restore();
  }
  for(let i=0;i<blast.clouds.length;i+=lowDetail?2:1){
    const p=blast.clouds[i],t=Math.max(0,viewAge-p.delay);if(t===0&&i>0)continue;
    const growth=1-Math.exp(-t*.9),travel=(p.offset+Math.min(t,4.8)*p.speed)*scale;
    const x=blast.x+Math.cos(p.angle)*travel+blast.wind*Math.min(t,7)*scale;
    const y=blast.y+Math.sin(p.angle)*travel*.42-p.rise*growth*scale;
    const radius=(p.radius+growth*24+Math.min(t,7)*4)*scale;
    const density=(blast.distant?.65:.88)*fade*(.8+Math.min(t,.6)*.3)*smooth(t/.16);
    // Early brown soil cools into soot and drifting gray dust.
    cloud(g,t<.75?'earth':p.shade,x,y,radius,density,p.rotation,p.stretch);
    if(!lowDetail&&!blast.distant&&t>.12&&t<2.7)cloud(g,'dust',x-radius*.12,y-radius*.22,radius*.63,density*.32,p.rotation,.72);
  }
  if(reducedMotion||age>1.7)return;
  const count=lowDetail?Math.ceil(blast.debris.length/2):blast.debris.length;
  for(let i=0;i<count;i++){
    const p=blast.debris[i],t=age,drag=(1-Math.exp(-t*1.8))/1.8;
    const groundX=blast.x+p.vx*drag*scale,groundY=blast.y+p.vy*drag*scale;
    const lift=Math.max(0,p.lift*t-115*t*t)*scale,alpha=(1-smooth((t-.8)/.9))*(blast.distant?.65:1);
    if(alpha<=0)continue;
    g.save();g.globalAlpha=alpha*.2;g.fillStyle='#1b211c';g.beginPath();g.ellipse(groundX,groundY,p.size*scale*1.1,p.size*scale*.45,0,0,TAU);g.fill();
    g.globalAlpha=alpha;g.translate(groundX,groundY-lift);g.rotate(p.rotation+p.spin*t);g.fillStyle=p.shade;
    g.beginPath();g.moveTo(-p.size*scale,-p.size*.6*scale);g.lineTo(p.size*.75*scale,-p.size*.8*scale);g.lineTo(p.size*scale,p.size*.45*scale);g.lineTo(-p.size*.5*scale,p.size*.7*scale);g.closePath();g.fill();g.restore();
  }
}
