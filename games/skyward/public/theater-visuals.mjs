import {regionOf} from './theater-regions.mjs';

export const THEATER_VISUAL_BUDGET={landmarkParts:260,roadTiles:200,groundTracers:28,bosses:3,occlusionRays:6};
const part=(kind,x,y,z,sx,sy,sz,color,extra={})=>({kind,x,y,z,sx,sy,sz,color,...extra});
const box=(...args)=>part('box',...args);
const cylinder=(x,y,z,r,h,color,extra={})=>part('cylinder',x,y,z,r,h,r,color,extra);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

/** Bounded architecture shared by WebGL and Canvas. Positions are world space. */
export function describeTheater(mission,sampleHeight){
  const region=regionOf(mission);if(!region)return {parts:[],roads:[]};
  const parts=[],roads=[];const land=(x,z)=>Math.max(0,sampleHeight(x,z));
  const add=(p)=>{if(parts.length<THEATER_VISUAL_BUDGET.landmarkParts)parts.push(p);};
  const base=mission.theater?.landmarks?.[0]||mission.runways?.find(r=>!r.carrier)||{x:0,z:2500};
  let cx=base.x+650,cz=base.z+450;
  if(region.id==='coastal'){
    // The quay follows the coast. Gantries, containers and warehouses establish
    // scale without adding hundreds of separately drawn buildings.
    cx=2400;cz=3300;
    for(let q=0;q<3;q++){
      const x=cx-q*190,z=cz+q*650,y=land(x,z);
      add(box(x,y+2,z,170,4,460,'#707c7c'));
      for(let k=0;k<6;k++)add(box(x-30+(k%2)*65,y+10,z-165+Math.floor(k/2)*95,52,16,70,k%3===0?'#a08a57':k%3===1?'#6f8989':'#8e655b'));
      add(box(x+55,y+70,z,9,140,9,'#c6aa69'));
      add(box(x+55,y+140,z+65,9,8,180,'#c6aa69'));
      add(box(x+55,y+105,z+136,2,70,2,'#434e52'));
      add(box(x-175,y+22,z,120,44,180,'#818985'));
    }
  }else if(region.id==='alpine'){
    cx=-900;cz=4900;const y=land(cx,cz);
    add(box(cx,y+55,cz,380,110,70,'#98a4a0'));
    for(let i=-3;i<=3;i++){add(box(cx+i*48,y+60,cz+40,14,120,15,'#717d7a'));add(box(cx+i*48,y+115,cz,30,7,74,'#aeb7ac'));}
    add(box(cx-230,y+26,cz-85,90,52,110,'#7b8c88'));
    for(let i=0;i<6;i++){const x=-2450+i*140,z=-500+i*220,sy=land(x,z);add(box(x,sy+14,z,45,28,64,'#7e8176'));add(box(x,sy+30,z,50,5,70,'#b8c2bb'));}
    for(let i=0;i<8;i++){const x=-2500+i*370,z=6800,sy=land(x,z);add(box(x,sy+35,z,6,70,6,'#7c8d8f'));add(box(x,sy+69,z,38,3,4,'#8c9b9d'));}
  }else if(region.id==='industrial'){
    cx=-600;cz=6500;
    for(let row=0;row<3;row++)for(let col=0;col<4;col++){
      const x=cx+col*170,z=cz+row*220,y=land(x,z);
      add(box(x,y+32,z,130,64,170,'#788585'));add(box(x,y+66,z,137,4,176,'#4e6269'));
      if(col%2===0)add(cylinder(x+60,y+85,z+70,13,170,'#b3a89a'));
    }
    for(let i=0;i<12;i++){const x=cx-340+i*27,z=cz-550,y=land(x,z);add(box(x,y+2,z,3,4,720,'#676e6b'));}
    for(let i=0;i<8;i++){const x=cx-300+(i%4)*54,z=cz-650+Math.floor(i/4)*190,y=land(x,z);add(box(x,y+12,z,24,22,140,i%2?'#8d6a51':'#687e78'));}
    const bx=1050+650*Math.sin(2800/3100),by=land(bx-400,2800);add(box(bx,Math.max(12,by)+4,2800,1000,8,44,'#8c9591'));
    for(let i=-3;i<=3;i++){add(box(bx+i*135,20,2800,18,40,38,'#9fa6a1'));add(box(bx+i*135,80,2800,10,110,10,'#727f82'));}
  }else if(region.id==='desert'){
    cx=-1600;cz=4200;
    for(let i=0;i<7;i++){const x=cx+(i%4)*210,z=cz+Math.floor(i/4)*280,y=land(x,z);add(cylinder(x,y+26,z,8,52,'#8c8d80'));add(cylinder(x,y+60,z,35,8,'#d5ceaf'));add(box(x,y+68,z,4,28,4,'#667276'));}
    for(let i=0;i<30;i++){const x=cx+900+(i%6)*100,z=cz+Math.floor(i/6)*90,y=land(x,z);add(box(x,y+5,z,75,3,55,'#354f61',{rx:.22}));}
    add(box(cx-280,land(cx-280,cz)+18,cz,160,36,120,'#b9a58b'));
  }else{
    cx=-1800;cz=3600;
    for(let i=0;i<7;i++){const x=cx+(i%3)*130,z=cz+Math.floor(i/3)*180,y=land(x,z);add(box(x,y+15,z,85,30,115,i%2?'#b4c1c3':'#8f6662'));add(box(x,y+32,z,90,5,120,'#e4e8df'));}
    for(let i=0;i<3;i++){const x=cx-200,z=cz+i*250,y=land(x,z);add(cylinder(x,y+75,z,5,150,'#6a7f88'));add(cylinder(x,y+154,z,37,8,'#d3dedd'));}
    for(let i=0;i<14;i++){const x=650*Math.sin((i*650-2500)/2600)+(i%2?250:-250),z=i*650-2500,y=land(x,z);add(box(x,y+4,z,75+i%3*24,8+i%4*4,100,'#cfdee0',{heading:i*.7}));}
  }
  for(const road of mission.theater?.roads||mission.roads||[]){
    for(let i=1;i<(road.points||[]).length;i++){
      const a=road.points[i-1],b=road.points[i],length=Math.hypot(b.x-a.x,b.z-a.z),steps=Math.max(1,Math.ceil(length/100));
      for(let k=0;k<steps&&roads.length<THEATER_VISUAL_BUDGET.roadTiles;k++){
        const t=(k+.5)/steps,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
        roads.push({x,y:land(x,z)+.8,z,width:road.width||30,length:length/steps+2,heading:Math.atan2(b.x-a.x,b.z-a.z)});
      }
    }
  }
  return {parts,roads};
}

/** Local-space units, retaining role silhouettes and a stable faction stripe. */
export function groundUnitParts(unit){
  const ally=unit.friendly||unit.faction==='allied',body=ally?'#688b86':'#9a8763',dark='#293c43',stripe=ally?'#a7d4da':'#e6bd78';
  const role=unit.role||unit.type,parts=[];
  if(role==='carrier')return [box(0,0,0,46,20,300,dark),box(0,12,0,52,4,310,'#78898c'),box(17,30,-36,18,32,65,body),box(17,52,-44,3,18,3,stripe)];
  if(role==='depot')return [box(0,10,0,48,20,40,body),box(0,21,0,52,3,44,'#566a70'),...[-1,0,1].map(i=>cylinder(35,10,i*18,7,20,'#a8b5ae')),box(0,15,20.3,28,3,.6,stripe)];
  parts.push(box(0,2.3,0,8,4.6,14,body),box(0,4.8,0,7,1,10,stripe));
  for(const side of[-1,1])parts.push(box(side*4.2,1.4,0,1.6,2.8,12,dark));
  if(role==='armor'||role==='artillery'||role==='tank'){
    parts.push(box(0,5.2,0,6,3,7,body),box(0,6.8,role==='artillery'?7:5.5,.8,.8,role==='artillery'?15:11,dark));
  }else if(role==='sam'){
    for(const side of[-1,1])parts.push(box(side*2.2,6.5,-1,1.6,2,13,'#bdc0ab',{rx:-.35}));
  }else if(role==='radar'||role==='relay'){
    parts.push(box(0,9,0,1,11,1,dark),box(0,15,0,12,5,1.4,'#bfd0c9',{animated:'radar'}));
  }else{
    parts.push(box(0,5.2,4,7,4.2,5,body),box(0,5.8,-3,7,5.5,8,role==='command'?'#515d66':'#899383'),box(0,6.3,6.6,5.5,2.3,.3,'#2c4d5b'));
  }
  return parts;
}

/** Subsystem silhouettes for a fictional aircraft. Components use their runtime
 * local positions, so the visible weakpoints and authoritative hit centers agree. */
export function bossHullParts(boss){
  const scale=boss.type==='carrier'?1.45:boss.type==='jammer'?.72:1;
  const parts=[part('ellipsoid',0,0,0,64*scale,48*scale,420*scale,'#657b86'),part('wing',0,6,35,640*scale,15*scale,160*scale,'#768b92'),part('wing',0,8,-150*scale,235*scale,12*scale,80*scale,'#788f99'),box(-22*scale,44*scale,-160*scale,12*scale,85*scale,72*scale,'#5d737f'),box(22*scale,44*scale,-160*scale,12*scale,85*scale,72*scale,'#5d737f'),box(0,20*scale,163*scale,42*scale,16*scale,40*scale,'#273d4a')];
  if(boss.type==='carrier'){
    parts.push(box(0,-35,0,125,40,320,'#303e48'),box(0,-57,60,90,3,180,'#c7a466'));
    for(const side of[-1,1])parts.push(box(side*240,18,25,160,5,18,'#c2b18b'));
  }
  if(boss.type==='jammer')parts.push(cylinder(0,44,-20,85,14,'#9aaeb2'),box(0,29,-20,8,40,8,'#394f5c'));
  for(const side of[-1,1])for(let i=0;i<5;i++)parts.push(box(side*(75+i*48)*scale,16*scale,28*scale,25*scale,1.2,8*scale,i%2?'#a4afb0':'#415965'));
  return parts;
}
export function bossComponentParts(component){
  const role=component.role,size=clamp(component.hitRadius||20,10,46),steel='#667c85',edge='#c7ab75',dark='#24343e';
  if(role==='engine')return [box(0,0,0,size*1.6,size*1.4,size*3,steel),box(0,0,-size*1.51,size*1.25,size*.9,2,dark),box(0,0,-size*1.53,size*.85,size*.65,2,'#e1ad69',{glow:true})];
  if(role==='radar'||role==='antenna')return [box(0,0,0,size*.5,size*1.5,size*.5,dark),cylinder(0,size*.8,0,size,size*.35,edge)];
  if(role==='turret')return [cylinder(0,0,0,size*.8,size*.6,steel),box(0,size*.5,size*.8,size*.2,size*.2,size*2.8,edge)];
  return [box(0,0,0,size*2,size*.75,size*2.7,dark),box(-size*.9,-size*.35,0,size*.18,3,size*2.6,edge),box(size*.9,-size*.35,0,size*.18,3,size*2.6,edge)];
}

export function wingVertices(p){
  const outline=[[-.5,-.34],[-.47,.02],[-.08,.5],[.08,.5],[.47,.02],[.5,-.34],[.08,-.5],[-.08,-.5]];
  return outline.map(([x,z])=>[x*p.sx,0,z*p.sz]);
}
