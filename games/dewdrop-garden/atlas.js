import {worldRadius} from './routes.js';
import {animals,upper} from './life.js';
const {sin,cos,PI,hypot}=Math;
const ink='#19394f',paper='#fff9e1';
const palettes=[
 ['#9adf68','#76c75b','#a8e679','#c5ee86','#48a85a'],
 ['#9fce56','#73b54d','#b3d954','#c6e981','#398552'],
 ['#ffe7a8','#ffca81','#ffe8a6','#ffefa8','#45b281'],
 ['#b7e2fb','#92c7f8','#ceebff','#ebf8ff','#6193c5']
];
function disk(g,x,y,r,c,stroke,width=1){
 g.beginPath();g.arc(x,y,r,0,2*PI);g.fillStyle=c;g.fill();
 if(stroke){g.strokeStyle=stroke;g.lineWidth=width;g.stroke()}
}
function line(g,points,color,width){
 g.beginPath();for(const [x,z] of points)g.lineTo(x,z);g.strokeStyle=color;g.lineWidth=width;g.stroke()
}
function baseMap(map,area){
 // Height bands and paths come from the terrain data. Cache the illustration once per visit.
 const c=document.createElement('canvas');c.width=c.height=800;
 const g=c.getContext('2d'),r=worldRadius(area),pal=palettes[area+1];
 g.scale(400/(r+5),400/(r+5));g.translate(r+5,r+5);
 g.lineJoin=g.lineCap='round';
 g.fillStyle='#5ccce0';g.fillRect(-70,-70,140,140);
 disk(g,0,0,r+3,'#90eee3');disk(g,0,0,r+1.4,'#fff4c1');
 disk(g,0,0,r,pal[0]);g.save();g.clip();
 // Low-resolution topographic color wash under hand-painted symbols.
 const tint=document.createElement('canvas');tint.width=tint.height=160;const t=tint.getContext('2d');
 for(let i=0;i<160;i++)for(let j=0;j<160;j++){
  const y=map.ground((i-80)*r/80,(j-80)*r/80);
  t.fillStyle=pal[y<-.3?1:y<1?0:y<2.6?2:3];t.fillRect(i,j,1,1)
 }
 g.drawImage(tint,-r,-r,r*2,r*2);
 for(const [color,width] of [['#93644b65',2.55],['#ffedaf',1.85]]){
  for(const path of map.paths)line(g,path,color,width)
 }
 for(const o of map.obstacles){
  const size=Math.min(o.r*1.36+1,2.4);
  disk(g,o.x,o.z+.35,size,'#163d5b38');disk(g,o.x,o.z,size,pal[4]);
  disk(g,o.x-size*.18,o.z-size*.25,size*.6,'#ebffbd54')
 }
 for(const {x,z,rx=3,rz=3} of map.pools||[]){
  g.save();g.translate(x,z);g.scale(rx,rz);disk(g,0,0,1,'#48c7df','#fef2bc',.22);disk(g,0,.08,.68,'#51b4e3');g.restore()
 }
 g.restore();return c;
}
export function makeAtlas(world){
 const mini=document.getElementById('radar'),caption=document.getElementById('trailName');
 let base,area=-3,previous=0,marks=[],count=-1,last='',currentMap;
 function draw(canvas,full){
  const g=canvas.getContext('2d'),map=world.chart,r=worldRadius(world.area),a=world.avatar;
  if(area!==world.area||currentMap!==map){
   area=world.area;currentMap=map;base=baseMap(map,area);count=-1
  }
  const found=map.things?.filter(o=>o.found).length||0;
  if(count!==found){
   count=found;marks=map.things?.filter(o=>!o.found)||[];
  }
  g.drawImage(base,0,0,canvas.width,canvas.width);
  g.save();g.translate(canvas.width/2,canvas.width/2);g.scale(canvas.width/(2*r+10),canvas.width/(2*r+10));
  g.lineJoin=g.lineCap='round';
  const target=world.path;
  if(target?.points.length){
   const pts=[[a.x,a.z],...target.points.map(p=>[p.x,p.z])];
   line(g,pts,ink,full?1.9:3.4);line(g,pts,'#fff466',full?1.06:1.83);
   const o=target.item;disk(g,o.x,o.z,full?3.15:4.8,'#ff6c43',paper,1.1)
  }
  for(const o of marks){
   if(o.i===4){
    g.save();g.translate(o.x,o.z);g.rotate(PI/4);
    const b=full?2.22:2.8;g.fillStyle='#ffba2e';g.strokeStyle=ink;g.lineWidth=full?.68:1.2;
    g.fillRect(-b,-b,2*b,2*b);g.strokeRect(-b,-b,2*b,2*b);g.restore()
   }else disk(g,o.x,o.z,full?1.65:2.14,paper,ink,full?.62:.98)
  }
  map.landmarks.forEach((m,i)=>{
   if(!full){if(area<0)disk(g,m.x,m.z,2.9,i?'#fff395':'#ff7150',ink,1.22);return}
   disk(g,m.x,m.z,3.78,ink,paper,.62);g.fillStyle=paper;
   g.font='600 5.1px Garden, sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(i+1,m.x,m.z+.19)
  });
  g.translate(a.x,a.z);g.rotate(-world.heading);
  if(!full)g.scale(1.65,1.65);
  g.beginPath();g.moveTo(0,-5.5);g.lineTo(3.6,3.1);g.lineTo(0,1.85);g.lineTo(-3.6,3.1);g.closePath();
  g.lineWidth=1.8;g.strokeStyle=paper;g.stroke();g.lineWidth=.91;g.strokeStyle=ink;g.stroke();g.fillStyle='#ff4e51';g.fill();
  g.restore()
 }
 function update(now){
  if(now-previous<95&&world.area===area)return;
  previous=now;draw(mini,false);
  const route=world.path,point=route?.item;
  const title=point?.name||(route?.type==='find'?(point.i===4?'Chest':upper(animals[4*world.area+point.i].id)):'Trail');
  let label='Map';
  if(route?.guide&&route.points.length){
   let total=0,p=world.avatar;
   for(const q of route.points){total+=hypot(p.x-q.x,p.z-q.z);p=q}
   label=Math.ceil(total)+' m';
  }
  if(label!==last){caption.textContent=label;last=label;caption.parentNode.title=route?.guide?title+' · '+label:'Trail map (M)'}
 }
 function open(canvas,navigate){
  draw(canvas,true);
  canvas.onclick=e=>{
   const b=canvas.getBoundingClientRect(),size=worldRadius(area)*2+10;
   const x=((e.clientX-b.left)/b.width-.5)*size,z=((e.clientY-b.top)/b.height-.5)*size;
   if(hypot(x,z)>worldRadius(area)+2)return;
   const distance=o=>hypot(o.x-x,o.z-z);
   const near=[...world.chart.landmarks,...marks].filter(o=>distance(o)<4.9).sort((u,v)=>distance(u)-distance(v));
   navigate(near[0]||{x,z})
  }
 }
 return {open,update}
}
