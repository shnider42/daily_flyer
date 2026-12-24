import {uniformColors} from './field.js';
import {PLAY_MS} from "./timeline.js";

const $=id=>document.getElementById(id);
const date=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
function resume(game){
 try{return !!localStorage.getItem('pb.resume.'+game.id)}catch{return false}
}
function length(game){
 return Math.round(game.count*PLAY_MS/60000)+' min at 1×';
}

// Original low-resolution helmet silhouettes with each game's equipment colors.
// Draw at a fixed resolution so the pixel edges survive phone and desktop scaling.
function helmet(c,kit,x,y,scale,mirror=false){
 const {helmet:shell,trim}=kit;
 const black='#071120', metal='#b3c9df';
 const gradient=(a,b,colors)=>{
  const g=c.createLinearGradient(0,a,0,b);
  for(const [n,v] of colors)g.addColorStop(n,v);
  return g;
 };
 const shape=(points,fill,stroke,width=1)=>{
  c.beginPath();c.moveTo(points[0],points[1]);
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  if(fill){c.closePath();c.fillStyle=fill;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
 };
 const arc=(x,y,r,fill)=>{
  c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
 };
 c.save();c.translate(x,y);c.scale(mirror?-scale:scale,scale);
 c.lineJoin='round';c.lineCap='round';
 const dome=[6,41,6,32,9,23,15,15,24,9,33,6,43,5,54,7,62,12,69,20,75,32,74,37,59,40,54,48,57,58,57,66,50,71,40,70,35,64,25,60,17,59,12,54];
 shape([23,44,56,23,73,35,66,44,63,53,72,60,71,69,46,70,35,61],black);
 shape(dome,shell,black,5);
 shape(dome,gradient(5,66,[[0,'#ffffff59'],[.28,'#ffffff09'],[.51,'#03091900'],[.88,'#01091971'],[1,'#010919b3']]),'#c3d9f1',1.1);
 shape([10,42,15,50,32,56,43,61,55,60,53,65,43,68,34,60,16,55],'#00091d55');
 shape([19,17,30,10,42,8,51,10,35,13,24,18,16,25],'#ffffff84');
 shape([18,32,39,27,48,29,38,34,22,36],trim);
 shape([22,38,44,35,34,40,28,41],'#f8ffffd6');
 shape([33,43,39,41,36,44],'#f8ffffd6');
 for(const a of [39,45,51])shape([a,17,a+3,16,a+4,18,a+1,19],black);
 shape([62,17,70,27,72,32,67,32],trim);
 shape([56,36,74,32,74,36,57,40],metal,black,1);
 arc(44,49,6,'#ffffff39');arc(44,49,4,black);arc(43,48,2,'#334459');
 const bars=[[55,44,83,42,88,46,87,61,81,71,66,72,53,61],[55,51,86,50],[55,59,87,59],[77,43,77,61,72,71],[66,51,66,71]];
 for(const [color,width] of [[black,4.4],[metal,2.1]])for(const bar of bars)shape(bar,null,color,width);
 shape([60,66,70,70,69,74,62,72],'#f4f5ef',black);
 for(const [u,v] of [[56,44],[55,58]]){
  arc(u,v,3,black);arc(u,v,2,metal);arc(u,v,1,'#586678');
 }
 c.restore();
}

function cover(){
 const c=$('duel').getContext('2d');
 // Rows of stadium lamps over a perspective gridiron.
 for(let j=0;j<2;j++){
  c.save();
  if(j){c.translate(384,0);c.scale(-1,1)}
  c.translate(39,25);c.rotate(-.2);
  c.fillStyle='#0b1629';c.fillRect(-4,-4,65,23);
  for(let y=0;y<3;y++)for(let x=0;x<12;x++){
   c.fillStyle=(y*13+x*7)%9?'#d7f3ff':'#779ab7';
   c.fillRect(x*5,y*5,3,3);
  }
  c.restore();
 }
 for(let y=0;y<4;y++){
  for(let x=0;x<128;x++){
   c.fillStyle=(x*y+13*x+y)%7<2?'#99bfe077':'#1a3e6b';
   c.fillRect(x*3,104+y*3,2,2);
  }
 }
 for(let x=-4;x<=4;x++){
  c.beginPath();c.moveTo(192+x*32,119);c.lineTo(192+x*90,200);
  c.strokeStyle='#b4ddff26';c.lineWidth=2;c.stroke();
 }
 for(let y of [120,127,140,164,195]){
  c.fillStyle='#cde2ff39';c.fillRect(0,y,384,y<160?1:2);
 }
 for(let x of [105,279]){
  c.beginPath();c.ellipse(x,163,76,9,0,0,Math.PI*2);c.fillStyle='#020c1ca8';c.fill();
 }
 helmet(c,uniformColors('sb36','NE'),22,31,1.8);
 helmet(c,uniformColors('sb36','STL'),362,31,1.8,true);
}
async function list(){
 const res=await fetch('./classics/catalog.json');
 if(!res.ok)throw Error('Catalog unavailable');
 const games=await res.json();
 const cards=document.createDocumentFragment();
 const feature=games.find(g=>g.id==='sb36');
 $('featureInfo').textContent=resume(feature)?'Resume available':length(feature);
 for(const g of games){
  if(g===feature)continue;
  const opp=g.opponent,card=$('gameCard').content.firstElementChild.cloneNode(true);
  card.href='./?game='+g.id;
  card.style.setProperty('--ink',opp.color);
  card.style.setProperty('--stripe',opp.alt);
  card.querySelector('small').textContent=date.format(new Date(g.date))+'  ·  '+(resume(g)?'Resume available':g.city);
  card.querySelector('h3').textContent=g.title;
  card.querySelector('p').textContent='vs '+opp.city+' '+opp.name;
  helmet(card.querySelector('canvas').getContext('2d'),uniformColors(g.id,opp.abbr),0,0,1);
  cards.append(card);
 }
 $('games').replaceChildren(cards);
}
cover();
list().catch(()=>{
 $('games').innerHTML='<a class="classicsLink" href="./classics.html">Reload games</a>';
});
window.addEventListener('pageshow',e=>{if(e.persisted)list().catch(()=>{})});
