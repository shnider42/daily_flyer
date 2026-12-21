// Unstructured open country served by a single freight line.
import {addKeep,keepHeight,keepGround} from './fort.js';
import {railDistance} from './rail.js';

export function seedStream(seed) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
const {abs,sin,cos,max,min,hypot,floor,PI}=Math;
const smooth=n=>n<=0?0:n>=1?1:n*n*(3-2*n);
const key=(x,z)=>floor(x/96)+64*floor(z/96);

export function createYard(){
  const limit=1300, rand=seedStream(18955);
  const ramps=[], mud=[], obstacles=[], structures=[], rampTiles=new Map();
  const landmarks=[
    {x:0,z:-1060,name:'Freight terminal'},
    {x:-750,z:-672,name:'Copper pit'},
    {x:590,z:-670,name:'The stacks'},
    {x:-110,z:-264,name:'Dirt park'},
    {x:875,z:145,name:'Grain elevator'},
    {x:-810,z:140,name:'Switchyard'},
    {x:-425,z:765,name:'Turbine ridge'},
    {x:500,z:744,name:'Scrapyard'}
  ];
  function jump(x,z,yaw,h,run,width,steel=true) {
    const ramp={x,z,yaw,h,run,width,steel,sin:sin(yaw),cos:cos(yaw)};
    ramps.push(ramp);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++) {
      const id=key(x+i*96,z+j*96);
      if(!rampTiles.has(id)) rampTiles.set(id,[]);
      rampTiles.get(id).push(ramp);
    }
    return ramp;
  }
  // The takeoffs stop 24m short of the rail bed, so every crossing remains clear.
  for(let i=0;i<4;i++) {
    const yaw=i*PI/2,s=sin(yaw),c=cos(yaw);
    for(const x of [-856,-556,-252,0,288,576,852]) {
      if(x===0&&i===0) {
        jump(-34,-1156,0,9.8,36,10);
        jump(34,-1156,0,9.8,36,10);
      }else jump(1156*s+x*c,-1156*c+x*s,yaw,x===0?9:8+rand()*3,36,10);
      if(x%3===0) {
        const offset=i===0&&x===0?178:x+64;
        jump(1224*s+offset*c,-1224*c+offset*s,yaw+PI,7.7,32,9);
      }
    }
  }
  for(let j=0;j<3;j++) for(let k=0;k<5;k++) {
    jump(-260+76*k,-152-j*112,0,4.5+rand()*6,28,13,k%2===0);
  }
  for(let i=0;i<90;i++) {
    const x=floor(rand()*520-260)*4,z=floor(rand()*475-238)*4;
    if(ramps.some(r=>hypot(x-r.x,z-r.z)<96) ||
       landmarks.some(p=>hypot(x-p.x,z-p.z)<145)) continue;
    jump(x,z,rand()*PI*2,4+rand()*7,29+rand()*9,9+rand()*7,i%3===0);
  }
  const empty=[], near=(x,z)=>rampTiles.get(key(x,z))||empty;
  function pit(x,z){return hypot(x+750,(z+672)*1.15);}
  function height(x,z) {
    const rail=abs(railDistance(x,z));
    if(rail<=24)return 0;
    const yard=smooth((abs(x)-88)/190)+smooth((abs(z+1060)-106)/165);
    const distance=pit(x,z);
    const undulation=11*sin(x*.0108+z*.003)*cos(z*.012)+7*cos(.016*x-.009*z)+
      4*sin(.031*z+.018*x)*cos(x*.026)+2.3*sin(.042*z)*sin(.034*x-.022*z);
    let y=(undulation+14*sin(.0045*x+.003*z)+
      17*sin(.006*z-.004*x)+1.1*cos(.082*x+.069*z))*smooth((rail-70)/225)*min(1,yard);
    if(distance<300) {
      const terraces=-46+15*smooth((distance-58)/52)+14*smooth((distance-124)/40)+
        17*smooth((distance-183)/62);
      y=terraces+y*smooth((distance-202)/98);
    }
    y=keepHeight(x,z,y);
    for(const r of near(x,z)){
      const dx=x-r.x,dz=z-r.z,d=dx*r.sin-dz*r.cos;
      if(d < -r.run || d>10)continue;
      const side=abs(dx*r.cos+dz*r.sin);
      if(side>r.width+13)continue;
      const rise=d<0?(1+d/r.run)**2:1-smooth(d/10);
      y+=rise*r.h*(1-smooth((side-r.width)/13));
    }
    return y;
  }
  for(let i=0;i<15;i++) {
    const x=rand()*1950-975,z=rand()*1900-950;
    if(near(x,z).some(r=>hypot(r.x-x,r.z-z)<100))continue;
    mud.push({x,z,r:22+rand()*25});
  }
  mud.push({x:-750,z:-672,r:49});
  function surface(x,z){
    if(keepGround(x,z)||abs(railDistance(x,z))<12 || (abs(x)<182&&z< -995) || pit(x,z)<232 ||
       (abs(x+106)<230&&abs(z+268)<202)) return 'dirt';
    for(const p of mud)if((x-p.x)**2+(z-p.z)**2<p.r*p.r)return 'mud';
    for(const p of near(x,z))if((x-p.x)**2+(z-p.z)**2<40**2)return 'dirt';
    return 'grass';
  }
  function obstruction(x,z,r,h,type) {obstacles.push({x,z,h,r,type});}
  function prop(type,x,z,h,r,rot=0){
    if((abs(x)<110+r && z>380-r && z<824+r) ||
       (abs(z-644)<32+r && x<0 && x>-180-r) ||
       abs(railDistance(x,z))<52+r || near(x,z).some(p=>hypot(x-p.x,z-p.z)<r+29))return;
    structures.push({type,x,z,h,r,rot});
    if(type==='crane'){
      for(const d of [-1,1]) obstruction(x+18*d,z,1.65,h,type);
    }else if(type==='shed'||type==='container'){
      const depth=type==='shed'?r*.6:r*.24;
      const n=type==='shed'?3:5;
      for(let j=0;j<n;j++){
        const u=(j-(n-1)/2)*r*2/n;
        obstruction(x+u*cos(rot),z+u*sin(rot),depth,h,type);
      }
    } else obstruction(x,z,r,h,type);
  }
  for(const side of [-1,1]){
    prop('silo',63*side,-1260,29,8);
    prop('silo',84*side,-1260,29,8);
    prop('chimney',104*side,-1275,55,6);
    prop('tower',136*side,-1261,37,4);
    for(let k=0;k<3;k++){
      prop('container',51*side,-1072-k*6,4,7);
      prop('container',70*side,-1072-k*6,7.8,7);
    }
  }
  for(const [x,z] of [[0,-1266],[-72,-1100],[78,-1095],[-798,130],[-730,130],[454,714],[527,810]]) prop('crane',x,z,32,20);
  for(const [x,z] of [[-113,-1106],[117,-1080],[513,-696],[887,206],[-798,205],[-690,92],[600,732],[24,371]]) {
    prop('shed',x,z,11,17);
    for(let i=0;i<6;i++)prop('container',x-16+(i%3)*16,z+19+floor(i/3)*6,3.8,7);
  }
  for(const [x,z] of [[-130,-1012],[893,92],[-784,-410],[-190,980],[921,-412],[398,747],[170,-1068]]) prop('tower',x,z,36,3);
  for(let i=0;i<5;i++) {
    prop('chimney',548+i*27,-736,57+(i%2)*23,5.8);
    prop('silo',840+i*23,150,36,9.5);
    prop('silo',-160-i*22,-1093,22,8);
    prop('silo',543+i*27,-676,28,9);
  }
  for(let i=0;i<14;i++)prop('pylon',-1060+i*166,-340+i*84,38,2.4);
  for(let i=0;i<8;i++)prop('turbine',-944+i*137,786+sin(i*1.8)*94,54+rand()*24,2.7);
  for(let i=0;i<110;i++){
    const x=rand()*2020-1010,z=rand()*2010-1005;
    if(landmarks.some(p=>hypot(x-p.x,z-p.z)<172)||pit(x,z)<300)continue;
    prop(i%5===0?'tower':i%3===0?'shed':'hay',x,z, i%5===0?25:i%3===0?8:3, i%5===0?3:i%3===0?14:2.5);
  }
  for(let i=0;i<155;i++){
    const x=rand()*2480-1240,z=rand()*2480-1240;
    if(pit(x,z)<280||landmarks.some(p=>hypot(x-p.x,z-p.z)<157))continue;
    for(let j=0;j<7;j++){
      const a=x+rand()*60-30,c=z+rand()*60-30;
      prop(j%4?'tree':'rock',a,c,j%4?8+rand()*12:2.5+rand()*4,j%4?.66:3+rand()*4);
    }
  }
  for(let i=0;i<65;i++){
    const a=i*2.4,d=230+rand()*47;
    prop('rock',-750+d*sin(a),-672+d*cos(a)*.87,7+rand()*17,4+rand()*10);
  }
  addKeep(jump,obstruction,landmarks,height);
  return {index:2,limit,height,surface,obstacles,structures,landmarks,ramps,mud,
    gates:[{x:0,z:-1060,yaw:0}],route:[],length:0};
}
