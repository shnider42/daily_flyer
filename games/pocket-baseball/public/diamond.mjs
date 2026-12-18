// Plan coordinates in metres. All paint (including the close-up around the
// plate) and both renderer paths use the same markings and dirt cutouts.
import { fieldRadius, getPark, getWallSegments } from './parks.mjs?v=0.16.0';

export const PLATE = [[-.216,.216],[.216,.216],[.216,0],[0,-.216],[-.216,0]];
const tau = 2*Math.PI;
export const soil = id => ({fenway:'#ae7049',wrigley:'#ae7651',shea:'#b27952',yankee:'#99623e'})[id] || getPark(id).palette?.dirt || '#b78058';

export function paintDiamond(id, polygon, disc, line) {
  const park=getPark(id),cuts=park.palette||{},clay=soil(id);
  const grass=cuts.grass||'#376640',stripe=cuts.stripe||'#417449';
  polygon([[-180,-135],[180,-135],[180,225],[-180,225]],grass,-.03);
  const stripeRun=(angle,width,paint)=>{
    const c=Math.cos(angle),s=Math.sin(angle);
    for(let k=-220;k<270;k+=2*width) {
      polygon([[-260,k],[260,k],[260,k+width],[-260,k+width]].map(([u,v])=>[u*c-v*s,u*s+v*c]),paint,-.025);
    }
  };
  if(id==='shea'){
    // Concentric cuts around the mound.
    for(let i=0;i<8;i++){
      const arc=(r,j)=>[Math.sin(j*tau/64)*r,18.44+Math.cos(j*tau/64)*r];
      const radii=Array.from({length:65},(_,j)=>j);
      polygon([...radii.map(j=>arc(16*i+13,j)),...radii.reverse().map(j=>arc(16*i+5,j))],stripe,-.02);
    }
  } else {
    const crosscut=['fenway','wrigley','yankee'].includes(id);
    const angle=id==='fenway'?Math.PI/4:id==='wrigley'?-.56:0;
    stripeRun(angle,crosscut?8.6:12,stripe);
    if(crosscut)stripeRun(angle+Math.PI/2,8.6,'rgba(198,228,140,.105)');
  }
  const walls=getWallSegments(id),edge=[walls[0].a,...walls.map(s=>s.b)];
  const outer=edge.map(p=>[p.x,p.z]),inner=edge.map(({x,z})=>{const k=1-4.2/Math.hypot(x,z);return [x*k,z*k];}).reverse();
  polygon([...outer,...inner],park.neighborhood?'#a5825f':'#965d44');
  // A dirt arc centred on the pitching rubber. The grass runs right out to
  // the foul lines, with narrow cutouts on the paths to first and third.
  const arc=Array.from({length:65},(_,i)=>{
    const a=(i/64-.5)*Math.PI*.87;
    return [Math.sin(a)*28.8,18.44+Math.cos(a)*28.8];
  });
  polygon([[-19.4,17.7],...arc,[19.4,17.7],[0,36.5]],clay);
  polygon([[-17,20.6],[0,37.35],[17,20.6],[0,3.6]],grass);
  for(const side of [-1,1]){
    polygon([[0,-1.4],[side*20.6,19.2],[side*19.2,20.6],[0,1.4]],clay);
    disc(side*19.4,19.4,3.45,clay);
    disc(side*8,-7,1.52,'#e7d5b5');disc(side*8,-7,1.43,clay);
    const box=[[24.3,16.8],[28.5,21],[30.1,19.4],[25.9,15.2]];
    box.forEach(([x,z],i)=>line(side*x,z,side*box[(i+1)%4][0],box[(i+1)%4][1],.095,'#f1e0c3'));
  }
  disc(0,38.8,3.8,clay);disc(0,18.44,2.93,clay);disc(0,0,4.24,clay);
  for(const side of [-1,1]){
    const r=fieldRadius(side*Math.PI/4,id)/Math.SQRT2;
    line(side*1.13,.915,side*r,r-.02,.105,'#fffae6');
    for(const [a,b,d,e] of [[.37,-.915,1.59,-.915],[1.59,-.915,1.59,.915],[1.59,.915,.37,.915],[.37,.915,.37,-.915]]){
      line(side*a,b,side*d,e,.058,'#fff4db');
    }
  }
  line(10.55,9.03,19.75,18.23,.09,'#fff4db');
  line(10.55,9.03,9.9,9.68,.09,'#fff4db');
}

export function plateDirt(c,w,id) {
  const clay=soil(id);
  let seed=3719;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  c.fillStyle=clay;c.fillRect(0,0,w,w);
  for(let i=0;i<16000;i++){
    const s=i%4+1;
    c.fillStyle=i%2?'rgba(77,38,19,.11)':'rgba(255,216,164,.14)';
    const x=random()*w,y=random()*w;
    if(Math.min(x,y,w-x,w-y)<random()*64)continue;
    c.fillRect(x,y,s+1,s*.8);
  }
  // A four-metre tile keeps chalk sharp when batting, without increasing
  // the resolution of the 360-metre field texture.
  c.save();c.translate(w/2,w/2);c.scale(-w/4,w/4);
  c.lineCap='butt';
  const chalk=(a,b,d,e,width,tint)=>{
    if(Math.abs(a)>2)return;
    // Clip the long diagonals to the tile before rasterization.
    const k=Math.abs(d)>2?(2-Math.abs(a))/(Math.abs(d)-Math.abs(a)):1;
    c.beginPath();c.moveTo(a,b);c.lineTo(a+(d-a)*k,b+(e-b)*k);c.lineWidth=width;c.strokeStyle=tint;c.stroke();
  };
  paintDiamond(id,()=>{},()=>{},chalk);
  for(const side of [-1,1])for(const z of [-.52,.48]){
    for(let i=0;i<115;i++){
      const x=side*(1.02+(random()+random()-1)*.47),y=z+(random()+random()-1)*.43;
      c.fillStyle=i%2?'rgba(87,45,27,.105)':'rgba(224,171,116,.14)';
      c.beginPath();c.ellipse(x,y,.02+.14*random(),.006+.023*random(),random()-.5,0,tau);c.fill();
    }
  }
  c.restore();
}
