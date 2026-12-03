import { WORLD_WIDTH, WORLD_HEIGHT, getTerrain, shoreDistance, riverCenter, coastEdge, isDock } from './world.mjs';

const TAU=Math.PI*2, clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t;
const PALETTES={
  lake:{water:[27,73,79],shallow:[105,161,139],land:[70,91,61],sand:[153,151,108],grass:'#789267',tree:['#233e36','#325347','#456852','#5b7c5a'],name:'PINEWATER',detail:'Pinewater Lake',wind:.38},
  river:{water:[48,91,94],shallow:[128,156,134],land:[82,100,67],sand:[174,168,130],grass:'#94a478',tree:['#28453a','#3b5b47','#587558','#708863'],name:'ALDER RUN',detail:'Alder Run',wind:.22},
  coast:{water:[27,79,110],shallow:[109,173,155],land:[119,132,93],sand:[199,190,144],grass:'#a4b284',tree:['#394f43','#53694e','#718261','#8b956e'],name:'CAPE BREAKWATER',detail:'Cape Breakwater',wind:.7},
  marsh:{water:[38,74,68],shallow:[110,142,100],land:[75,91,60],sand:[145,144,95],grass:'#9ba361',tree:['#344b35','#506347','#6b7b51','#889363'],name:'WILLOW MARSH',detail:'Willow Marsh',wind:.24},
  fjord:{water:[20,53,76],shallow:[81,148,153],land:[88,108,110],sand:[137,149,143],grass:'#869d8b',tree:['#203f3d','#31534c','#446759','#638277'],name:'NORTHSTAR FJORD',detail:'Northstar Fjord',wind:.5},
  offshore:{water:[19,58,92],shallow:[55,143,152],land:[89,116,75],sand:[204,192,139],grass:'#9bae73',tree:['#31543e','#4a704e','#668c5d','#81a16d'],name:'BLUEWATER SHELF',detail:'Bluewater Shelf',wind:.66},
};
function randomSeed(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
function seedFor(id){let h=73;for(const c of id)h=Math.imul(h,31)+c.charCodeAt(0)|0;return h;}
function hash(x,y){let a=Math.imul(x|0,374761393)+Math.imul(y|0,668265263);a=(a^(a>>>13))*1274126177;return ((a^(a>>>16))>>>0)/4294967295;}
function rgb(a){return `rgb(${a.map(v=>Math.round(v)).join(',')})`;}
function mix(a,b,t){return a.map((v,i)=>lerp(v,b[i],clamp(t,0,1)));}
function polygon(ctx,points,fill,stroke=null){ctx.beginPath();ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}}
function ellipse(ctx,x,y,rx,ry,fill,rotation=0){ctx.beginPath();ctx.ellipse(x,y,rx,ry,rotation,0,TAU);ctx.fillStyle=fill;ctx.fill();}
function line(ctx,points,color,width=1){ctx.beginPath();ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();}
function label(ctx,text,x,y,sub=''){
  ctx.save();ctx.textAlign='center';ctx.font='600 15px ui-monospace, monospace';ctx.letterSpacing='3px';ctx.shadowColor='#122822';ctx.shadowBlur=4;ctx.fillStyle='rgba(234,235,209,.6)';ctx.fillText(text,x,y);
  if(sub){ctx.font='12px system-ui,sans-serif';ctx.letterSpacing='1px';ctx.fillStyle='rgba(234,235,209,.4)';ctx.fillText(sub,x,y+20);}ctx.restore();
}
function drawPine(ctx,x,y,r,pal,random){
  ellipse(ctx,x+r*.4,y+r*.45,r*.85,r*.65,'rgba(10,24,25,.25)',-.4);
  ctx.fillStyle='#655540';ctx.fillRect(x-3,y+4,6,r*.55);
  const tiers=3;
  for(let i=0;i<tiers;i++){
    const yy=y+r*.3-i*r*.35,rr=r*(1-i*.23);
    polygon(ctx,[[x,yy-rr],[x+rr*.74,yy+rr*.45],[x+rr*.42,yy+rr*.4],[x+rr*.6,yy+rr*.65],[x-rr*.65,yy+rr*.65],[x-rr*.4,yy+rr*.4],[x-rr*.75,yy+rr*.45]],pal.tree[Math.min(2,i)],'#243e3320');
    polygon(ctx,[[x-1,yy-rr*.85],[x-rr*.57,yy+rr*.41],[x-2,yy+rr*.32]],pal.tree[Math.min(3,i+1)]);
    if(random()>.6)line(ctx,[[x-rr*.3,yy],[x-rr*.1,yy-rr*.35]],'#95a78645',1.5);
  }
}
function drawTree(ctx,x,y,r,pal,random){
  ellipse(ctx,x+r*.4,y+r*.44,r*1.05,r*.7,'rgba(12,28,24,.25)',.35);
  ctx.fillStyle='#5b5140';ctx.fillRect(x-3,y+5,6,r*.9);
  for(let i=0;i<7;i++){
    const a=i/7*TAU,xx=x+Math.cos(a)*r*.43,yy=y+Math.sin(a)*r*.35;
    ellipse(ctx,xx,yy,r*.67,r*.54,pal.tree[0]);
    ellipse(ctx,xx-2,yy-4,r*.58,r*.47,pal.tree[1]);
    if(i<4)ellipse(ctx,xx-4,yy-8,r*.34,r*.25,pal.tree[2]);
  }
  ellipse(ctx,x-4,y-6,r*.53,r*.43,pal.tree[2]);
  for(let i=0;i<9;i++){const xx=x+(random()-.5)*r*1.25,yy=y+(random()-.5)*r;ctx.fillStyle=pal.tree[3];ctx.fillRect(xx,yy,3+random()*4,2);}
}
function drawRock(ctx,x,y,size,random,light=false){
  ellipse(ctx,x+4,y+5,size,size*.65,'rgba(12,30,30,.22)');
  const dark=light?'#7b9294':'#68776d',mid=light?'#a0b1ad':'#8e9782',high=light?'#c2c9b8':'#aeb09a';
  polygon(ctx,[[x-size,y],[x-size*.6,y-size*.7],[x+size*.2,y-size*.85],[x+size*.95,y-size*.25],[x+size*.72,y+size*.5],[x-size*.4,y+size*.7]],dark);
  polygon(ctx,[[x-size,y],[x-size*.6,y-size*.7],[x+size*.2,y-size*.85],[x+size*.55,y-size*.22],[x-size*.25,y+size*.24]],mid);
  line(ctx,[[x-size*.58,y-size*.5],[x+size*.15,y-size*.67],[x+size*.4,y-size*.3]],high,2);
  if(random()>.6)line(ctx,[[x-size*.2,y],[x+size*.1,y+size*.25],[x+size*.3,y+size*.3]],dark,1);
}
function drawCabin(ctx,x,y,w=116,h=88,color='#a05e43'){
  ctx.fillStyle='rgba(9,27,25,.3)';ctx.fillRect(x+10,y+12,w,h);
  ctx.fillStyle='#6b513e';ctx.fillRect(x,y,w,h);ctx.fillStyle='#ccb489';ctx.fillRect(x+4,y+h-14,w-8,15);
  polygon(ctx,[[x-8,y+3],[x+w/2,y-18],[x+w+8,y+3],[x+w+8,y+h*.64],[x-8,y+h*.64]],'#3b4940');
  polygon(ctx,[[x-8,y+3],[x+w/2,y-18],[x+w/2,y+h*.49],[x-8,y+h*.64]],color);
  polygon(ctx,[[x+w/2,y-18],[x+w+8,y+3],[x+w+8,y+h*.64],[x+w/2,y+h*.49]],'#674b3d');
  line(ctx,[[x+w/2,y-18],[x+w/2,y+h*.49]],'#cfab7d',2);
  ctx.strokeStyle='rgba(30,39,29,.25)';ctx.lineWidth=1;
  for(let i=9;i<h*.6;i+=10){line(ctx,[[x-5,y+i],[x+w/2,y+i-18]],'rgba(44,45,32,.35)');line(ctx,[[x+w/2,y+i-18],[x+w+5,y+i]],'rgba(20,29,23,.3)');}
  ctx.fillStyle='#293e3a';ctx.fillRect(x+16,y+h-14,16,15);ctx.fillRect(x+w-34,y+h-14,16,15);
  ctx.fillStyle='#c7bc8e';ctx.fillRect(x+18,y+h-12,12,8);ctx.fillRect(x+w-32,y+h-12,12,8);
  ctx.fillStyle='#2e3a31';ctx.fillRect(x+w/2-9,y+h-14,18,20);
  ctx.fillStyle='#bdb490';ctx.fillRect(x+w*.73,y+8,13,20);ctx.fillStyle='#69756b';ctx.fillRect(x+w*.73-2,y+5,17,6);
}
function drawDock(ctx,x,y,w,h,horizontal=false){
  ctx.fillStyle='#102f335e';ctx.fillRect(x+6,y+8,w,h);
  ctx.fillStyle='#685e43';ctx.fillRect(x,y,w,h);
  ctx.fillStyle='#aa9870';ctx.fillRect(x+2,y+2,w-4,h-4);
  ctx.strokeStyle='#554e3a';ctx.lineWidth=1.4;
  for(let i=8;i<(horizontal?w:h);i+=9){ctx.beginPath();if(horizontal){ctx.moveTo(x+i,y);ctx.lineTo(x+i,y+h);}else{ctx.moveTo(x,y+i);ctx.lineTo(x+w,y+i);}ctx.stroke();}
  for(const [xx,yy]of[[x,y],[x+w-5,y],[x,y+h-6],[x+w-5,y+h-6]]){ctx.fillStyle='#514c39';ctx.fillRect(xx-2,yy-2,8,8);ctx.fillStyle='#cbb786';ctx.fillRect(xx-2,yy-2,5,4);}
}
function drawReeds(ctx,x,y,r,random,marsh=false){
  const colors=marsh?['#657843','#879153','#a3a066']:['#637f57','#88a16b','#b0b789'];
  for(let i=0;i<8;i++){const xx=x+(random()-.5)*r*1.4,yy=y+(random()-.5)*r*.7,hh=5+random()*r;
    line(ctx,[[xx,yy],[xx+(random()-.5)*8,yy-hh]],colors[i%3],1.6);
    if(marsh&&i%3===0){ctx.fillStyle='#625335';ctx.fillRect(xx-1,yy-hh-4,3,5);}
  }
}
function drawBoat(ctx,x,y,angle=0,{moving=false,offshore=false,time=0,accent=null}={}){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle+Math.PI/2);
  const w=offshore?32:23,h=offshore?69:53;
  ellipse(ctx,5,7,w*.7,h*.57,'#071e324d');
  if(moving){
    for(let i=0;i<3;i++){const d=(time*22+i*18)%64;ctx.strokeStyle=`rgba(190,225,223,${.3*(1-d/70)})`;ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(-w*.5-d*.28,h*.4+d);ctx.quadraticCurveTo(0,h*.75+d,w*.5+d*.28,h*.4+d);ctx.stroke();}
  }
  polygon(ctx,[[0,-h*.63],[w*.45,-h*.36],[w*.52,h*.3],[w*.36,h*.52],[-w*.36,h*.52],[-w*.52,h*.3],[-w*.45,-h*.36]],'#c9c5a3','#303f3e');
  polygon(ctx,[[0,-h*.51],[w*.34,-h*.28],[w*.38,h*.26],[w*.25,h*.38],[-w*.25,h*.38],[-w*.38,h*.26],[-w*.34,-h*.28]],accent||(offshore?'#718b85':'#536f67'));
  ctx.fillStyle='#bcb898';ctx.fillRect(-w*.4,-h*.06,w*.8,6);ctx.fillRect(-w*.35,h*.21,w*.7,6);
  if(offshore){ctx.fillStyle='#d4cfad';ctx.fillRect(-w*.32,-h*.25,w*.64,19);ctx.fillStyle='#335c6b';ctx.fillRect(-w*.27,-h*.23,w*.54,9);}
  ctx.fillStyle='#343e39';ctx.fillRect(-6,h*.47,12,12);ctx.fillStyle='#6d7f77';ctx.fillRect(-4,h*.48,8,6);
  ctx.restore();
}

/** Small illustrated fish usable both in the world and a catch card. */
export function drawFish(ctx,speciesId,x,y,size=28,angle=0,color=null){
  const name=String(speciesId||'');
  const trout=/trout|salmon|char/.test(name),flat=/flounder|halibut/.test(name),blue=/tuna|mackerel|marlin/.test(name),perch=/perch|bluegill|sunfish/.test(name);
  const body=color||(trout?'#9cae81':flat?'#839375':blue?'#78a9bb':perch?'#a0aa61':'#98b5a3');
  const length=size,hh=flat?size*.32:perch?size*.24:size*.17;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  polygon(ctx,[[-length*.37,0],[-length*.65,-hh*.8],[-length*.6,hh*.9]],body);
  ellipse(ctx,0,0,length*.48,hh,body);
  ctx.save();ctx.globalAlpha*=.28;ellipse(ctx,0,-hh*.28,length*.38,hh*.55,'#153b3c');ctx.restore();
  polygon(ctx,[[-length*.08,-hh*.65],[length*.03,-hh*1.55],[length*.22,-hh*.6]],body);
  polygon(ctx,[[length*.02,hh*.4],[-length*.06,hh*1.3],[length*.2,hh*.6]],body);
  if(trout){ctx.fillStyle='#6b715c';for(let i=0;i<6;i++)ctx.fillRect(-length*.2+(i%3)*length*.16,-hh*.25+Math.floor(i/3)*hh*.55,2,2);line(ctx,[[-length*.3,hh*.35],[length*.23,hh*.3]],'#d29e8a',Math.max(1,size*.03));}
  if(perch){ctx.strokeStyle='#5b765b';ctx.lineWidth=2;for(let i=0;i<4;i++)line(ctx,[[-length*.24+i*length*.12,-hh*.7],[-length*.21+i*length*.12,hh*.6]],'#5c775a',1.6);}
  if(blue){line(ctx,[[-length*.3,-hh*.25],[length*.25,-hh*.5]],'#44738a',Math.max(1,size*.05));}
  ctx.fillStyle='#183132';ctx.beginPath();ctx.arc(length*.29,-hh*.21,Math.max(1.1,size*.035),0,TAU);ctx.fill();ctx.fillStyle='#e5e4c1';ctx.fillRect(length*.29-.5,-hh*.21-1,1,1);
  ctx.restore();
}

const peerColor = value => /^#[0-9a-f]{6}$/i.test(String(value)) ? value : '#94c8c0';
const intersects = (a,b,pad=3) => a.x < b.x+b.width+pad && a.x+a.width+pad > b.x && a.y < b.y+b.height+pad && a.y+a.height+pad > b.y;

/** Arrange readable screen-space nameplates when anglers gather together. */
export function layoutAnglerLabels(items,width,height){
  const placed=[],edge=8;
  for(const item of items){
    const w=Math.min(Math.max(40,item.width||60),Math.max(40,width-edge*2)),h=24;
    const candidates=[[0,0],[0,-29],[0,29],[55,0],[-55,0],[0,-58],[0,58],[80,-29],[-80,-29],[80,29],[-80,29]];
    for(let row=3;row<=7;row++)candidates.push([0,-row*29],[0,row*29]);
    let chosen=null,best=null,bestScore=Infinity;
    for(const [dx,dy] of candidates){
      const rect={...item,x:clamp(item.anchorX-w/2+dx,edge,Math.max(edge,width-w-edge)),y:clamp(item.anchorY+dy,edge,Math.max(edge,height-h-edge)),width:w,height:h};
      const conflicts=placed.reduce((sum,other)=>sum+Number(intersects(rect,other)),0);
      if(!conflicts){chosen=rect;break;}
      const score=conflicts*100+Math.abs(dx)+Math.abs(dy);
      if(score<bestScore){bestScore=score;best=rect;}
    }
    placed.push(chosen||best);
  }
  return placed;
}

export class Renderer {
  constructor(canvas,{reducedMotion=false,zoom=1}={}){
    this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});this.reducedMotion=reducedMotion;this.zoom=zoom;this.camera={x:900,y:600};this.scale=1;this.width=1;this.height=1;this.dpr=1;this.time=0;this.locationId=null;this.world=null;this.backdrop=null;this.backdropMargin=720;this.waterMarks=[];this.fishShadows=[];this.birds=[];this.lastPlayer=null;this.fade=1;this.resize();
  }
  resize(){const r=this.canvas.getBoundingClientRect();this.width=Math.max(1,r.width||innerWidth);this.height=Math.max(1,r.height||innerHeight);this.dpr=Math.min(2,globalThis.devicePixelRatio||1);this.canvas.width=Math.round(this.width*this.dpr);this.canvas.height=Math.round(this.height*this.dpr);this._updateScale();}
  _updateScale(){this.scale=clamp(this.width/1080,.72,1.22)*clamp(this.zoom,.65,1.65);}
  setZoom(v){this.zoom=Number.isFinite(Number(v))?Number(v):1;this._updateScale();}
  setOptions(options={}){if('reducedMotion'in options)this.reducedMotion=!!options.reducedMotion;if('zoom'in options)this.setZoom(options.zoom);}
  screenToWorld(clientX,clientY){const r=this.canvas.getBoundingClientRect();return{x:this.camera.x+(clientX-r.left-this.width/2)/this.scale,y:this.camera.y+(clientY-r.top-this.height/2)/this.scale};}
  worldToScreen(x,y){return{x:(x-this.camera.x)*this.scale+this.width/2,y:(y-this.camera.y)*this.scale+this.height/2};}
  _buildWorld(id){
    this.locationId=id;const pal=PALETTES[id]||PALETTES.lake,random=randomSeed(seedFor(id));
    const world=document.createElement('canvas');world.width=WORLD_WIDTH;world.height=WORLD_HEIGHT;const ctx=world.getContext('2d');
    const maxDepth={lake:15,river:3.4,coast:24,marsh:3.8,fjord:110,offshore:220}[id]||15;
    const depthGain={lake:.045,river:.026,coast:.045,marsh:.014,fjord:.30,offshore:.43}[id]||.045;
    // The painted surroundings continue beyond the playable map. This lets the
    // camera keep the angler above touch controls at a southern bank; simulation
    // boundaries still come exclusively from getTerrain().
    const paintTexture=(unit,margin)=>{
      const low=document.createElement('canvas');low.width=Math.ceil((WORLD_WIDTH+margin*2)/unit);low.height=Math.ceil((WORLD_HEIGHT+margin*2)/unit);
      const lc=low.getContext('2d'),pixels=lc.createImageData(low.width,low.height);
      for(let y=0;y<low.height;y++)for(let x=0;x<low.width;x++){
        const wx=x*unit-margin,wy=y*unit-margin,shore=shoreDistance(id,wx,wy),water=shore>0&&!isDock(id,wx,wy),n=hash(Math.floor(wx/3),Math.floor(wy/3));
        const broad=(Math.sin(wx*.013+Math.cos(wy*.009)*2)+Math.cos(wy*.018+wx*.003))*.5;
        let c;
        if(water){const depth=clamp(.45+shore*depthGain,maxDepth*.025,maxDepth),d=clamp(depth/maxDepth,0,1);c=mix(pal.shallow,pal.water,Math.pow(d,.53));const detail=(n-.5)*7+broad*2;c=c.map(v=>v+detail);if(shore<7)c=mix(c,pal.sand,.32);}
        else{const near=clamp((38+shore)/38,0,1);c=mix(pal.land,pal.sand,Math.pow(near,1.3));const detail=(n-.5)*14+broad*5;c=c.map(v=>v+detail);if(id==='fjord'&&shore<-55)c=mix(c,[111,128,124],.2+.18*Math.sin(wx*.009+wy*.008));}
        const p=(y*low.width+x)*4;pixels.data[p]=c[0];pixels.data[p+1]=c[1];pixels.data[p+2]=c[2];pixels.data[p+3]=255;
      }
      lc.putImageData(pixels,0,0);return low;
    };
    ctx.imageSmoothingEnabled=false;ctx.drawImage(paintTexture(3,0),0,0,WORLD_WIDTH,WORLD_HEIGHT);
    this.backdrop=paintTexture(6,this.backdropMargin);
    // Ground strokes break up the painted base without a repeating tile grid.
    for(let i=0;i<4100;i++){const x=random()*WORLD_WIDTH,y=random()*WORLD_HEIGHT,t=getTerrain(id,x,y);if(t.water||t.kind==='dock')continue;
      ctx.globalAlpha=.15+random()*.22;ctx.fillStyle=random()>.55?pal.grass:'#354c3e';ctx.fillRect(x,y,2+random()*7,1+random()*3);if(t.shore<-25&&random()>.75)line(ctx,[[x,y],[x-2,y-5],[x+1,y-3],[x+4,y-7]],pal.grass,1);
    }ctx.globalAlpha=1;
    this._scenery(ctx,id,pal,random);
    this.waterMarks=[];this.fishShadows=[];
    for(let i=0;i<320;i++){const x=random()*WORLD_WIDTH,y=random()*WORLD_HEIGHT;if(getTerrain(id,x,y).water)this.waterMarks.push({x,y,len:8+random()*27,phase:random()*TAU,speed:.5+random(),alpha:.07+random()*.1});}
    for(let i=0;i<35;i++){const x=random()*WORLD_WIDTH,y=random()*WORLD_HEIGHT;const t=getTerrain(id,x,y);if(t.water&&t.shore>25)this.fishShadows.push({x,y,angle:random()*TAU,phase:random()*TAU,size:9+random()*12,speed:random()*.4+.1});}
    this.birds=Array.from({length:5},()=>({x:random()*WORLD_WIDTH,y:random()*WORLD_HEIGHT,phase:random()*TAU,speed:10+random()*10}));
    this.world=world;this.fade=1;
  }
  _scenery(ctx,id,pal,random){
    // Worn footpaths lead to the useful fishing bank.
    ctx.lineCap='round';
    const paths={lake:[[340,1130],[475,1090],[550,1030],[585,990],[680,1010],[813,1010]],river:[[470,1140],[560,950],[690,770],[760,660],[650,500],[690,260]],coast:[[350,1140],[490,960],[600,820],[665,725],[600,540],[600,250]],marsh:[[550,1140],[690,1080],[775,1000],[883,1020]]};
    if(paths[id]){line(ctx,paths[id],'rgba(164,154,108,.45)',24);line(ctx,paths[id],'rgba(190,177,129,.15)',14);}
    // Reeds and shore stones follow precisely the same edge as collision.
    for(let i=0;i<2100;i++){
      const x=25+random()*(WORLD_WIDTH-50),y=25+random()*(WORLD_HEIGHT-50),t=getTerrain(id,x,y);
      if(t.kind==='dock')continue;
      if(t.shore>-16&&t.shore<7){if(id==='fjord'||id==='coast'){if(random()>.35)drawRock(ctx,x,y,4+random()*11,random,id==='fjord');}else if(id!=='offshore')drawReeds(ctx,x,y,7+random()*8,random,id==='marsh');}
      else if(t.shore<-25&&t.shore>-95&&random()>.89)drawRock(ctx,x,y,5+random()*10,random,id==='fjord');
    }
    // Trees are naturally clustered and leave the fishing approaches open.
    const treeCount=id==='offshore'?110:id==='fjord'?380:id==='coast'?180:540;
    const ordered=[];
    for(let i=0;i<treeCount*3;i++){
      const x=35+random()*(WORLD_WIDTH-70),y=25+random()*(WORLD_HEIGHT-70),t=getTerrain(id,x,y);if(t.water||t.shore>-39)continue;
      if(paths[id]&&paths[id].some(p=>Math.hypot(p[0]-x,p[1]-y)<80))continue;
      if(id==='lake'&&x>290&&x<550&&y>975)continue;
      if(id==='river'&&x>440&&x<665&&y>860)continue;
      if(id==='coast'&&x>410&&x<650&&y>360&&y<620)continue;
      if(random()<.3+.17*Math.sin(x*.021+y*.009))continue;
      ordered.push({x,y,r:12+random()*16,pine:id==='fjord'||id==='lake'&&random()>.22||id==='river'&&random()>.65});
      if(ordered.length>=treeCount)break;
    }
    ordered.sort((a,b)=>a.y-b.y);for(const t of ordered)t.pine?drawPine(ctx,t.x,t.y,t.r,pal,random):drawTree(ctx,t.x,t.y,t.r,pal,random);
    if(id==='lake'){
      drawDock(ctx,790,885,42,180);drawDock(ctx,768,875,87,29,true);drawCabin(ctx,340,1035,118,82,'#9a6044');
      ctx.fillStyle='#b19a6b';ctx.fillRect(486,1096,45,16);ctx.fillRect(490,1088,38,5);ctx.fillRect(490,1115,38,5);
      drawBoat(ctx,854,940,-.1,{offshore:false});
      ctx.save();ctx.translate(687,982);ctx.rotate(.75);ellipse(ctx,0,0,10,39,'#273c3470');ellipse(ctx,-2,-2,8,38,'#b57a4f');ellipse(ctx,-2,-2,5,29,'#5c684d');ctx.restore();
      label(ctx,'THE OLD LANDING',813,1102);label(ctx,'PINEWATER',1015,470,'deep water');
    }else if(id==='river'){
      const bx=riverCenter(210)-260;drawDock(ctx,bx,199,520,33,true);drawCabin(ctx,485,968,96,72,'#8e664f');
      for(let i=0;i<22;i++){const y=300+random()*400,x=riverCenter(y)+(random()-.5)*125;if(getTerrain(id,x,y).water)drawRock(ctx,x,y,6+random()*12,random);}
      label(ctx,'ALDER RUN',riverCenter(450)+55,454,'current');label(ctx,'FOOTBRIDGE',riverCenter(210),178);
    }else if(id==='coast'){
      for(let x=625;x<1045;x+=17)for(let y=243;y<287;y+=17)drawRock(ctx,x+random()*5,y,10+random()*5,random,true);
      drawDock(ctx,790,255,220,26,true);drawDock(ctx,670,918,235,35,true);
      drawCabin(ctx,450,462,104,85,'#9c5c4b');
      // A small harbour beacon gives the breakwater a distinctive silhouette.
      ctx.fillStyle='#57615a';ctx.fillRect(1008,226,26,33);ctx.fillStyle='#c4c7ad';ctx.fillRect(1012,211,18,36);ctx.fillStyle='#a84d42';ctx.fillRect(1012,220,18,10);ctx.fillStyle='#4a5d59';ctx.fillRect(1009,208,24,6);ellipse(ctx,1021,210,13,5,'#bbc8ae');
      label(ctx,'BREAKWATER',823,218);label(ctx,'THE SURF LINE',995,767);
    }else if(id==='marsh'){
      drawDock(ctx,865,815,38,245);drawDock(ctx,845,810,78,27,true);
      // Dense reed islands and lily pads, kept inside water.
      for(let i=0;i<270;i++){const x=400+random()*1000,y=250+random()*620,t=getTerrain(id,x,y);if(!t.water||t.shore>140)continue;const r=3+random()*5;ellipse(ctx,x,y,r,r*.7,'#75955b');line(ctx,[[x,y],[x+r*.7,y-r*.4]],'#304e45',1);if(i%19===0)ellipse(ctx,x+1,y-2,2,2,'#d7cda8');}
      drawCabin(ctx,540,1050,85,60,'#808263');label(ctx,'REED ISLAND',1100,455);label(ctx,'WILLOW MARSH',1030,697);
    }else if(id==='fjord'){
      for(let i=0;i<120;i++){const x=random()*WORLD_WIDTH,y=random()*WORLD_HEIGHT,t=getTerrain(id,x,y);if(!t.water&&t.shore<-20)drawRock(ctx,x,y,10+random()*23,random,true);}
      drawCabin(ctx,152,745,95,73,'#a4503f');drawCabin(ctx,110,865,69,60,'#8a5144');
      // Painted depth contours imply the steep underwater drop.
      ctx.save();ctx.strokeStyle='#8ed1c313';ctx.lineWidth=1;for(let i=0;i<3;i++){ctx.beginPath();for(let y=0;y<=1200;y+=20){const x=410+i*60+Math.sin(y/180)*60;if(y===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.stroke();}ctx.restore();
      label(ctx,'NORTHSTAR FJORD',1000,430,'the deep channel');
    }else{
      label(ctx,'BLUEWATER SHELF',1050,470,'open Atlantic');
      for(const [x,y]of[[625,760],[1350,330]]){ellipse(ctx,x+3,y+4,6,9,'#0c304c70');ctx.fillStyle='#bd7249';ctx.fillRect(x-4,y-6,8,12);ctx.fillStyle='#ead6a6';ctx.fillRect(x-3,y-5,6,4);line(ctx,[[x,y-8],[x,y-19]],'#d3d1ad',2);}
    }
    ctx.lineCap='butt';
  }
  render(state,dt=1/60,peers=state?.peers||[]){
    if(!state?.player)return;
    const id=state.locationId||'lake';if(id!==this.locationId)this._buildWorld(id);
    const nearby=(Array.isArray(peers)?peers:[]).filter(peer=>peer&&peer.id!==state.multiplayer?.playerId&&peer.locationId===id&&Number.isFinite(peer.player?.x)&&Number.isFinite(peer.player?.y)).slice(0,6);
    const p=state.player,ctx=this.ctx,pal=PALETTES[id]||PALETTES.lake;this.time+=Math.min(.06,Math.max(0,dt));const t=this.reducedMotion?0:this.time;
    this._updateScale();
    // Screen-space anchors reserve the lower corners for the two thumb groups.
    // Do not clamp to map edges: doing so pushed southern-bank anglers beneath
    // the mobile controls, especially when a portrait view is taller than the map.
    const portrait=this.height>this.width,shortLandscape=!portrait&&this.height<600;
    const anchorX=this.width*(portrait?.45:shortLandscape?.47:.48);
    const anchorY=this.height*(portrait?.55:shortLandscape?.53:.55);
    let lookX=Math.cos(p.angle||0)*18,lookY=Math.sin(p.angle||0)*18;
    if(state.phase==='fighting'&&state.bobber){
      lookX=clamp((state.bobber.x-p.x)*.12,-30,30);
      lookY=clamp((state.bobber.y-p.y)*.12,-30,30);
    }
    const targetX=p.x+(this.width/2-anchorX)/this.scale+lookX;
    const targetY=p.y+(this.height/2-anchorY)/this.scale+lookY;
    const jump=!this.lastPlayer||this.lastPlayer.location!==id||Math.hypot(p.x-this.lastPlayer.x,p.y-this.lastPlayer.y)>300;
    const smoothing=jump?1:1-Math.exp(-Math.max(.001,dt)*7);
    this.camera.x=lerp(this.camera.x,targetX,smoothing);this.camera.y=lerp(this.camera.y,targetY,smoothing);this.lastPlayer={x:p.x,y:p.y,location:id};
    ctx.setTransform(this.dpr,0,0,this.dpr,0,0);ctx.fillStyle=rgb(pal.water);ctx.fillRect(0,0,this.width,this.height);
    ctx.save();ctx.translate(this.width/2,this.height/2);ctx.scale(this.scale,this.scale);ctx.translate(-this.camera.x,-this.camera.y);ctx.imageSmoothingEnabled=false;
    if(this.backdrop){const margin=this.backdropMargin;ctx.drawImage(this.backdrop,-margin,-margin,WORLD_WIDTH+margin*2,WORLD_HEIGHT+margin*2);}
    ctx.drawImage(this.world,0,0);
    this._water(ctx,id,t,pal);
    this._birds(ctx,id,t);
    // Other lines remain quieter than your own; only their deliberate casts show an aim guide.
    for(const peer of nearby){ctx.save();ctx.globalAlpha=peer.connected===false?.32:.6;this._line(ctx,peer,t,{remote:true,color:peerColor(peer.color)});ctx.restore();}
    this._line(ctx,state,t);
    const anglers=[...nearby.map(peer=>({state:peer,remote:true})),{state,remote:false}].sort((a,b)=>a.state.player.y-b.state.player.y);
    for(const angler of anglers){
      ctx.save();if(angler.remote&&angler.state.connected===false)ctx.globalAlpha=.4;
      this._angler(ctx,angler.state,t,{remote:angler.remote,color:angler.remote?peerColor(angler.state.color):state.multiplayer?peerColor(state.multiplayer.color):null});
      if(angler.remote)this._peerEffects(ctx,angler.state,t);ctx.restore();
    }
    this._effects(ctx,state,t);
    ctx.restore();
    // Subtle corner shade adds depth without sacrificing the water's readable centre.
    const vignette=ctx.createRadialGradient(this.width/2,this.height*.45,Math.min(this.width,this.height)*.15,this.width/2,this.height*.5,Math.max(this.width,this.height)*.8);
    vignette.addColorStop(0,'#07182100');vignette.addColorStop(1,'#07182155');ctx.fillStyle=vignette;ctx.fillRect(0,0,this.width,this.height);
    if(nearby.length||state.multiplayer)this._playerLabels(ctx,state,nearby);
    if(this.fade>0){this.fade=Math.max(0,this.fade-dt*2);ctx.fillStyle=`rgba(13,33,35,${this.fade*.36})`;ctx.fillRect(0,0,this.width,this.height);}
  }
  _visible(x,y,pad=50){return Math.abs(x-this.camera.x)<this.width/this.scale/2+pad&&Math.abs(y-this.camera.y)<this.height/this.scale/2+pad;}
  _water(ctx,id,t,pal){
    const river=id==='river',ocean=id==='offshore'||id==='coast'||id==='fjord';
    ctx.lineWidth=1.5;ctx.lineCap='round';
    for(const mark of this.waterMarks){if(!this._visible(mark.x,mark.y))continue;let x=mark.x,y=mark.y;
      if(river){y=(y+t*9*mark.speed)%WORLD_HEIGHT;x+=riverCenter(y)-riverCenter(mark.y);}else x+=Math.sin(t*.4+mark.phase)*5;
      if(!getTerrain(id,x,y).water)continue;
      const shimmer=.6+.4*Math.sin(t*.8+mark.phase);ctx.strokeStyle=`rgba(186,218,199,${mark.alpha*shimmer})`;
      ctx.beginPath();ctx.moveTo(x-mark.len*.5,y);ctx.quadraticCurveTo(x,y-2-Math.sin(t+mark.phase)*2,x+mark.len*.5,y);ctx.stroke();
      if(ocean){ctx.strokeStyle=`rgba(17,48,69,${mark.alpha*.5})`;ctx.beginPath();ctx.moveTo(x-mark.len*.3,y+3);ctx.lineTo(x+mark.len*.35,y+3);ctx.stroke();}
    }
    // Occasional concentric rises communicate life in the water, not collectible markers.
    for(let i=0;i<this.fishShadows.length;i++){
      const fish=this.fishShadows[i];if(!this._visible(fish.x,fish.y))continue;
      const x=fish.x+Math.sin(t*fish.speed+fish.phase)*13,y=fish.y+Math.cos(t*fish.speed*.6+fish.phase)*8;
      if(!getTerrain(id,x,y).water)continue;
      ctx.save();ctx.globalAlpha=.12;drawFish(ctx,'',x,y,fish.size,fish.angle+Math.sin(t*.3+fish.phase)*.25,'#0e3035');ctx.restore();
      const pulse=(t*.25+fish.phase)%6;
      if(pulse<1.5&&i%3===0){ctx.strokeStyle=`rgba(191,218,194,${(1-pulse/1.5)*.26})`;ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(x,y,5+pulse*13,2+pulse*6,0,0,TAU);ctx.stroke();}
    }
    ctx.lineCap='butt';
  }
  _birds(ctx,id,t){
    if(this.reducedMotion)return;
    for(let i=0;i<this.birds.length;i++){
      const b=this.birds[i],x=(b.x+t*b.speed)%WORLD_WIDTH,y=b.y+Math.sin(t*.17+b.phase)*80;if(!this._visible(x,y))continue;
      const wing=Math.sin(t*4+b.phase)*3;
      ctx.strokeStyle=id==='lake'||id==='marsh'?'#d5d7b8aa':'#e8e9d5b3';ctx.lineWidth=1.8;ctx.beginPath();ctx.moveTo(x-6,y-wing);ctx.quadraticCurveTo(x-3,y-4,x,y);ctx.quadraticCurveTo(x+3,y-4,x+6,y-wing);ctx.stroke();
    }
  }
  _line(ctx,state,t,{remote=false,color='#94c8c0'}={}){
    const p=state.player,angle=p.angle||0,rod={x:p.x+Math.cos(angle)*30,y:p.y+Math.sin(angle)*30};
    const target=state.castTarget;
    if((state.phase==='casting'||!remote&&state.phase==='ready')&&target&&Number.isFinite(target.x)&&Number.isFinite(target.y)){
      const valid=getTerrain(state.locationId,target.x,target.y).water;
      ctx.save();ctx.setLineDash([3,8]);ctx.lineWidth=1;ctx.strokeStyle=remote?color:valid?'rgba(225,225,173,.4)':'rgba(217,128,108,.55)';
      ctx.beginPath();ctx.moveTo(rod.x,rod.y);ctx.lineTo(target.x,target.y);ctx.stroke();ctx.setLineDash([]);
      const radius=state.phase==='casting'?12+state.castPower*7:12;
      ctx.strokeStyle=remote?color:valid?'rgba(239,227,160,.8)':'#df8d70';ctx.lineWidth=1.6;ctx.beginPath();ctx.ellipse(target.x,target.y,radius,radius*.58,0,0,TAU);ctx.stroke();
      ctx.fillStyle=remote?color:valid?'#ead48e':'#dc8a70';ctx.fillRect(target.x-2,target.y-2,4,4);
      if(state.phase==='casting'&&!remote){ctx.lineWidth=3;ctx.strokeStyle='#d5b56f';ctx.beginPath();ctx.arc(p.x,p.y,31,-Math.PI/2,-Math.PI/2+TAU*(state.castPower||0));ctx.stroke();}
      ctx.restore();
    }
    const active=['waiting','bite','fighting'].includes(state.phase);
    if(active&&state.bobber){
      const b=state.bobber,tension=Number(state.tension)||0;
      ctx.save();ctx.strokeStyle=remote?color:tension>.78?'#e89d75':'rgba(233,229,197,.8)';ctx.lineWidth=remote?1.2:state.phase==='fighting'?1.6:1.1;ctx.beginPath();ctx.moveTo(rod.x,rod.y);
      const slack=state.phase==='fighting'?(1-tension)*18:25;
      ctx.quadraticCurveTo((rod.x+b.x)/2,(rod.y+b.y)/2+slack,b.x,b.y);ctx.stroke();
      if(state.phase==='fighting'&&state.fish){const f=state.fish,fx=Number.isFinite(f.x)?f.x:b.x,fy=Number.isFinite(f.y)?f.y:b.y;
        ctx.save();ctx.globalAlpha*=.6;drawFish(ctx,f.speciesId,fx,fy,clamp(18+(f.weight||1)*1.7,20,60),Math.atan2(p.y-fy,p.x-fx)+Math.sin(t*8)*.15,f.color);ctx.restore();
      }
      const bob=state.phase==='bite'?Math.sin(t*17)*2:Math.sin(t*3)*.8;
      ellipse(ctx,b.x,b.y+3,5,2,'#122c3866');ctx.fillStyle='#e2d0a1';ctx.fillRect(b.x-2,b.y-7+bob,4,8);ctx.fillStyle=remote?color:'#d86245';ctx.fillRect(b.x-2,b.y-8+bob,4,4);ctx.fillStyle='#354a44';ctx.fillRect(b.x-1,b.y+1+bob,2,5);
      const ripple=(t*1.1)%1;ctx.strokeStyle=`rgba(220,232,205,${.3*(1-ripple)})`;ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(b.x,b.y+2,7+ripple*15,3+ripple*7,0,0,TAU);ctx.stroke();ctx.restore();
    }
  }
  _angler(ctx,state,t,{remote=false,color=null}={}){
    const p=state.player,angle=p.angle||0,boat=p.boat||state.locationId==='fjord'||state.locationId==='offshore',moving=Math.hypot(state.moveX||0,state.moveY||0)>.1;
    if(boat)drawBoat(ctx,p.x,p.y,angle,{moving,offshore:state.locationId==='offshore',time:t,accent:color});
    ctx.save();ctx.translate(p.x,p.y);if(boat)ctx.translate(0,2);
    ellipse(ctx,3,6,13,7,'#0a262645');
    ctx.rotate(angle+Math.PI/2);
    const stride=moving?Math.sin(t*11)*3:0;
    ctx.fillStyle='#35423c';ctx.fillRect(-7,5+stride,5,10);ctx.fillRect(2,5-stride,5,10);ctx.fillStyle='#26352f';ctx.fillRect(-8,12+stride,7,4);ctx.fillRect(2,12-stride,7,4);
    polygon(ctx,[[-10,-5],[-6,-11],[6,-11],[10,-5],[8,9],[-8,9]],color||'#b08958','#4e5944');
    ctx.fillStyle=color||'#d0b080';ctx.fillRect(-5,-7,10,14);ctx.fillStyle='#6f7252';ctx.fillRect(-8,-3,5,6);ctx.fillRect(3,-3,5,6);
    // Arms hold the rod instead of merely attaching a line to the character centre.
    const fighting=state.phase==='fighting',rodTilt=fighting?Math.sin(t*3)*.11:0;
    line(ctx,[[-8,-4],[-9,-10],[0,-13]],'#ae956d',4);line(ctx,[[8,-4],[10,-9],[4,-15]],'#c0a47c',4);
    ctx.save();ctx.rotate(rodTilt);line(ctx,[[2,-10],[3,-22],[4,-34]],'#3e3d31',2.2);line(ctx,[[4,-26],[4,-35]],'#b7a26b',1);ctx.fillStyle='#6c7970';ctx.fillRect(1,-14,5,5);ctx.restore();
    ellipse(ctx,0,-7,7,6,'#c4a57a');ellipse(ctx,0,-12,11,4,'#364c42');ellipse(ctx,0,-14,7,5,color||'#768366');line(ctx,[[-5,-15],[3,-17]],'#a7ae82',2);
    ctx.restore();
    // Calm, high contrast marker to keep the controlled angler legible in foliage.
    ctx.strokeStyle=remote?(color||'#94c8c0'):'rgba(249,222,153,.95)';ctx.lineWidth=remote?1.2:2;ctx.beginPath();ctx.ellipse(p.x,p.y+9,boat?19:17,6,0,.12*Math.PI,.88*Math.PI);ctx.stroke();
  }
  _peerEffects(ctx,peer,t){
    const b=peer.bobber;
    if(!b||!Number.isFinite(b.x)||!Number.isFinite(b.y)||peer.connected===false)return;
    if(peer.phase==='bite'||peer.phase==='fighting'){
      ctx.save();ctx.globalAlpha*=.7;ctx.strokeStyle=peerColor(peer.color);ctx.lineWidth=1.4;
      const pulse=this.reducedMotion?0:Math.sin(t*5);
      ctx.beginPath();ctx.ellipse(b.x,b.y,11+pulse*2,5,0,0,TAU);ctx.stroke();ctx.restore();
    }
  }
  _playerLabels(ctx,state,peers){
    ctx.save();ctx.font='600 14px Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    const point=this.worldToScreen(state.player.x,state.player.y);
    const labels=[{id:'local',label:'YOU',color:'#f0d395',connected:true,anchorX:point.x,anchorY:point.y+24*this.scale,width:48,source:point,local:true}];
    for(const peer of peers){
      const point=this.worldToScreen(peer.player.x,peer.player.y);
      if(point.x<-24||point.x>this.width+24||point.y<-45||point.y>this.height+45)continue;
      const suffix=peer.connected===false?' · away':peer.phase==='fighting'?' · fish on':peer.phase==='landed'?' · caught!':'';
      const name=String(peer.name||'Angler').replace(/[\u0000-\u001f\u007f]/g,'').slice(0,20);
      const maxWidth=Math.min(210,this.width-16);
      let label=name+suffix;
      for(let count=name.length-1;count>0&&ctx.measureText(label).width>maxWidth-23;count--)label=name.slice(0,count)+'…'+suffix;
      labels.push({id:peer.id,label,color:peerColor(peer.color),connected:peer.connected!==false,anchorX:point.x,anchorY:point.y-(peer.player.boat?50:42)*this.scale,width:Math.min(maxWidth,ctx.measureText(label).width+23),source:point,local:false});
    }
    for(const label of layoutAnglerLabels(labels,this.width,this.height)){
      const center=label.x+label.width/2;
      ctx.globalAlpha=label.connected?1:.58;
      if(!label.local&&Math.hypot(center-label.source.x,label.y+label.height-label.anchorY-24)>25){
        ctx.strokeStyle=label.color;ctx.lineWidth=1;ctx.globalAlpha*=.6;
        ctx.beginPath();ctx.moveTo(center,label.y+label.height);ctx.lineTo(label.source.x,label.source.y-18*this.scale);ctx.stroke();ctx.globalAlpha=label.connected?1:.58;
      }
      ctx.fillStyle=label.local?'#172e29e0':'#102c32e8';ctx.fillRect(label.x,label.y,label.width,label.height);
      ctx.strokeStyle=label.local?'#cbb97e99':label.color;ctx.lineWidth=1;ctx.strokeRect(label.x+.5,label.y+.5,label.width-1,label.height-1);
      ctx.fillStyle=label.color;
      if(!label.local){ctx.beginPath();ctx.arc(label.x+7,label.y+12,2.5,0,TAU);ctx.fill();}
      ctx.fillStyle=label.local?'#f1d497':'#edf0dc';ctx.fillText(label.label,center+(label.local?0:3),label.y+12);
    }
    ctx.restore();
  }
  _effects(ctx,state,t){
    if(state.phase==='bite'&&state.bobber){const b=state.bobber,scale=1+Math.sin(t*12)*.06;ctx.save();ctx.translate(b.x,b.y-33);ctx.scale(scale,scale);
      ellipse(ctx,0,0,12,12,'#e9bc71');ctx.fillStyle='#183a3d';ctx.font='bold 18px system-ui,sans-serif';ctx.textAlign='center';ctx.fillText('!',0,6);ctx.restore();
      ctx.strokeStyle='#f3d39c88';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(b.x,b.y,18+Math.sin(t*7)*3,9,0,0,TAU);ctx.stroke();
    }
    if(state.phase==='fighting'&&state.bobber){const b=state.bobber;for(let i=0;i<3;i++){const a=t*4+i*2.1,r=8+Math.sin(t*7+i)*4;ctx.fillStyle='#d8e4d692';ctx.fillRect(b.x+Math.cos(a)*r,b.y+Math.sin(a)*r*.5,2,2);}}
  }
}
