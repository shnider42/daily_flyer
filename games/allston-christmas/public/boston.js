// Allston, September 1. Paint the street once and pan the four planes independently.
const ink='#192e38', cream='#fff0c4';
const tile=(width,height,paint,scale=1.5)=>{
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(width*scale);
  canvas.height=Math.round(height*scale);
  const c=canvas.getContext('2d');
  c.scale(scale,scale);
  c.lineCap=c.lineJoin='round';
  let seed=773;
  const rand=()=> ((seed=(seed*1664525+1013904223)>>>0)/4294967296);
  function draw(fill,stroke,w) {
    if(fill){ c.fillStyle=fill;c.fill(); }
    if(stroke&&w){ c.strokeStyle=stroke;c.lineWidth=w;c.stroke(); }
  }
  function box(x,y,w,h,fill,stroke,lw=2){
    c.beginPath();c.rect(x,y,w,h);draw(fill,stroke,lw);
  }
  function oval(x,y,rx,ry,fill,stroke,lw=2){
    c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);draw(fill,stroke,lw);
  }
  function poly(arr,fill,stroke,lw=2){
    c.beginPath();c.moveTo(arr[0],arr[1]);
    for(let i=2;i<arr.length;i+=2)c.lineTo(arr[i],arr[i+1]);
    if(fill)c.closePath();
    draw(fill,stroke,lw);
  }
  function label(text,x,y,size,color,max){
    c.font='900 '+size+'px Arial, sans-serif';
    c.textBaseline='middle';c.textAlign='center';c.fillStyle=color;
    c.fillText(text,x,y,max);
  }
  function move(x,y,fn){
    c.save();c.translate(x,y);fn();c.restore();
  }
  function grad(y1,y2,...colors){
    const g=c.createLinearGradient(0,y1,0,y2);
    colors.forEach((z,i)=>g.addColorStop(i/(colors.length-1),z));return g;
  }
  paint({c,rand,draw,box,oval,poly,label,move,grad},width,height);
  return {canvas,width,height};
};

function sky({box,oval,poly,grad,move,c,rand},w,h) {
  box(0,0,w,h,grad(0,275,'#60c9d6','#95ded9','#fae5b6'));
  const sun=c.createRadialGradient(482,111,30,482,111,125);
  sun.addColorStop(0,'#ffefae99');sun.addColorStop(1,'#ffeeaa00');
  oval(482,111,125,125,sun);
  oval(482,111,44,44,'#fff3b6');
  // Broad, warm, flat-bottomed clouds.
  for(const [x,y,s] of [[50,158,1.04],[198,85,.56],[349,129,.76],[742,110,.75],
                         [885,55,.5],[972,181,1.1],[1220,126,.86],[555,185,.42],[292,31,.26]]) {
    move(x,y,()=>{
      c.scale(s,s);
      c.beginPath();c.moveTo(-22,0);
      c.quadraticCurveTo(-25,-7,16,-10);
      c.bezierCurveTo(17,-30,46,-34,59,-25);
      c.bezierCurveTo(68,-68,127,-72,140,-36);
      c.quadraticCurveTo(170,-44,179,-19);
      c.bezierCurveTo(225,-22,214,-9,222,-9);
      c.quadraticCurveTo(265,-6,257,0);c.closePath();
      c.fillStyle=grad(-57,0,'#fff7d7','#ffe2bc');c.fill();
      poly([19,-10,51,-16,92,-13,139,-18,196,-10,156,-8,200,0,45,0,81,-6],'#f7c7a37a');
      oval(168,7,47,2,'#ffedc7');oval(94,10,14,1.6,'#ffedc7');
    });
  }
  // Distant rooftops.
  for(let x=0;x<w;){
    const bw=18+rand()*42,y=161+rand()*65;
    box(x,y,bw,h-y,'#9fc4bc');box(x+3,y-6,bw*.6,6,'#9fc4bc');
    x+=bw;
  }
  box(0,255,w,h,'#9fc4bc');
}

function skyline({box,oval,poly,grad,move,c,rand},w,h) {
  function tower(x,y,bw,light,dark,glass) {
    const a=bw*.28;
    box(x,y,bw,h-y,light);box(x+bw-a,y,a,h-y,dark);
    box(x+3,y-6,bw-9,6,light);box(x+bw-a,y-6,a-6,6,dark);
    for(let j=y+6;j<240;j+=10){
      for(let i=x+3;i<x+bw-a-4;i+=6)box(i,j,3,5,rand()<.15?'#fde1ad':glass);
      box(x+bw-a+2,j,a-4,4,'#3e718250');
    }
  }
  for(let x=0;x<w;){
    const bw=28+Math.floor(rand()*34),y=134+Math.floor(rand()*64);
    tower(x,y,bw,'#95b4b3','#6996a4','#76a1a9');x+=bw;
  }
  tower(392,115,47,'#e9b998','#8c868e','#ab8e85');
  tower(781,124,53,'#e9b998','#8c868e','#ab8e85');
  // Prudential tower, its crown and mast.
  move(544,50,()=>{
    poly([19,5,19,-30],null,'#39586b',2);box(17,-18,4,16,'#394e64');
    poly([30,2,30,-15,30,4,6,4,6,-7],null,'#486b7d',1.5);
    box(5,-4,31,8,'#425d76');
    box(0,2,44,185,'#335872','#3d5c6e',2);
    for(let i=21;i<185;i+=5)box(1,i,41,2.7,'#abc6c3');
    for(let i=2;i<39;i+=5)box(i,18,1.5,162,'#7191a1');
    box(32,2,11,183,'#183b5d77');box(0,2,2,177,'#ffe0a4');box(30,2,2,177,'#aec7c0');
    box(1,4,29,11,'#2f4a65');
    box(4,8,22,2,'#fcd3a1');
    box(0,17,43,2,'#b0c9c4');
  });
  // Back Bay's glass rhomboid.
  move(657,69,()=>{
    poly([0,26,49,0,70,16,70,172,0,172],grad(12,158,'#3a849f','#86bec0'),'#477989',1.7);
    poly([49,0,70,16,70,172,49,172],'#365e7d');
    poly([0,26,49,0,49,23,0,49],'#71bbcd');
    poly([0,65,49,38,49,54,0,80],'#96d5d7');
    for(let i=0;i<145;i+=6)poly([1,26+i,49,i,69,16+i],null,'#34527355',1);
    poly([0,172,0,26,49,0,49,172],null,'#c6e0ce',1.5);
  });
  tower(461,149,58,'#f5c28d','#867d82','#9d817c');
  tower(581,136,43,'#86adb5','#365e7b','#578495');
  tower(304,100,55,'#94bebb','#507b92','#689797');
  tower(1082,81,57,'#ebc396','#7d8995','#8e9290');
  tower(1370,108,60,'#9fbcb5','#698c99','#64909b');
  // Triangle sign above Kenmore Square.
  move(406,160,()=>{
    for(let i=0;i<=48;i+=16)poly([i,40,i,96,i+16,40],null,'#436577',2);
    box(-4,-3,60,56,'#ffe9bb','#537782',3);
    for(let i=0;i<51;i+=4)box(-2,i,56,1,'#e7d2ab');
    poly([26,2,5,39,47,39],'#e85238');poly([26,2,26,30,47,39],'#b43d37');
    poly([26,30,5,39,47,39],'#fb8e40');box(7,43,38,4,'#477288');
  });
  for(let x=0;x<w;){
    const bw=44+Math.floor(rand()*55),y=207+Math.floor(rand()*31);
    tower(x,y,bw,'#73939a','#496e7d','#4f7c8a');x+=bw;
  }
  box(0,235,w,h,'#537986');
  for(let x=0;x<w+20;x+=22) {
    const y=231+rand()*33;
    oval(x,y,26,27,'#5c8878');
    oval(x+7,y+17,22,28,'#42736c');
  }
  box(0,263,w,45,'#42736c');
  // Raised rail bed glimpsed through the gaps.
  box(0,278,w,19,'#365261');box(0,278,w,4,'#c59e76');
  box(0,285,w,2,'#527685');box(0,295,w,5,'#233f4e');
  for(let i=0;i<w;i+=26)box(i,283,3,13,'#2c4651');
  for(let i=0;i<w;i+=171){
    box(i,300,19,61,'#335260');
    poly([i-28,300,i+48,300,i+11,326],'#335260');
  }
}

function neighborhood({c,box,oval,poly,label,move,grad,rand,draw},w,h){
  // Verge, wrought iron fencing and sidewalk.
  box(0,335,w,44,'#1e4d4c');
  for(let x=0;x<w+33;x+=32){
    const y=324+rand()*20;
    oval(x,y,25,21,'#49805b','#335a4c',2);
    oval(x-5,y-7,17,13,'#75a04c');
  }
  for(let x=0;x<w;x+=9)box(x,324,2,48,ink);
  for(let x=0;x<w;x+=108)box(x,321,5,52,ink);
  box(0,329,w,3,ink);box(0,360,w,4,ink);
  box(0,368,w,26,'#9e7861',ink,2);
  box(0,368,w,5,'#efbf88',ink,1.5);
  box(0,380,w,28,'#e4c197');box(0,380,w,5,'#775e57');
  for(let x=0;x<w;x+=80)poly([x,385,x-12,408],null,'#b59179',1.5);

  function windowAt(x,y,bw,bh,trim,lit=false) {
    box(x-2,y,bw+5,bh+5,'#192c3866');
    box(x,y,bw,bh,trim,ink,2);
    box(x+3,y+3,bw-6,bh-6,lit?'#ffda85':'#284e60',ink,1);
    if(lit){
      box(x+4,y+bh*.56,bw-8,bh*.36,'#ed9260');
    } else {
      poly([x+4,y+13,x+bw-4,y+5,x+bw-4,y+14,x+4,y+22],'#59909e');
      if(rand()<.55)box(x+3,y+3,bw-6,6+rand()*7,'#b9a68c');
    }
    box(x+2,y+bh*.48,bw-4,2.4,trim);
    box(x-2,y+bh-1,bw+4,4,trim,ink,1.5);
  }
  function house(x,bw,y,wall,trim,accent,shop,porch){
    const bh=384-y;
    move(x,y,()=>{
      box(0,0,bw,bh,wall,ink,3);
      box(0,bh-12,bw,12,'#414552',ink);
      box(14,-26,21,33,'#a55741',ink);
      box(11,-28,27,5,'#de8958',ink);
      box(bw-55,-17,35,20,'#697278',ink);
      box(bw-44,-23,5,6,ink);
      for(let j=9;j<bh-14;j+=7){
        box(0,j,bw,1,'#4d34312d');
        if(!porch){
          for(let i=0;i<bw-16;i+=21) {
            if(rand()<.35)box(i+(j%2)*5,j+2,13,4,rand()<.5?'#ffcf852f':'#60252b21');
          }
        }
      }
      box(0,0,bw,20,'#56292966');box(0,0,5,bh,trim);
      box(bw-6,0,5,bh,accent);
      box(-5,-4,bw+10,11,accent,ink);
      box(-8,-9,bw+16,6,trim,ink);
      for(let i=4;i<bw-5;i+=17)box(i,6,7,7,trim,ink,1.3);
      const floors=bh>307?3:2;
      const level=(bh-87)/floors;
      for(let j=0;j<floors;j++){
        const top=19+j*level;
        const bw1=(bw-12)/4;
        for(let i=0;i<4;i++){
          const xx=6+i*bw1+(bw1-25)/2;
          windowAt(xx,top+4,25,level-25,trim,rand()<.15);
          if(!porch)box(xx-2,top+1,29,5,accent,ink,1.3);
        }
      }
      if(shop) {
        const y0=bh-79;
        box(3,y0,bw-6,79,accent,ink);
        box(9,y0+23,bw-54,49,'#335362',ink);
        box(bw-39,y0+21,29,57,wall,ink);
        box(bw-34,y0+31,18,28,'#67a1af',ink);
        box(bw-34,y0+62,4,3,cream);
        for(let i=15;i<bw-60;i+=27)box(i,y0+54,16,15,'#e8b45e');
        poly([13,y0+58,58,y0+27,81,y0+27,19,y0+69,13,y0+69],'#94d3d565');
        box(bw*.36,y0+25,4,47,ink);
        box(0,y0-11,bw,24,accent,ink,3);
        box(5,y0-7,bw-10,16,accent,trim,1);
        label(shop,bw/2,y0+2,13,cream,bw-20);
        box(-3,y0+13,bw+6,17,trim,ink);
        for(let i=0;i<bw-9;i+=21)box(i,y0+14,11,15,wall);
        box(-2,y0+25,bw+4,5,'#22213244');
      } else {
        windowAt(22,bh-71,29,42,trim,true);
        windowAt(bw*.4,bh-71,29,42,trim);
        box(bw-56,bh-74,36,64,accent,ink);
        box(bw-50,bh-68,24,24,'#ffc65a',ink);
        box(bw-47,bh-35,4,4,cream);
        for(let i=0;i<3;i++)box(bw-61-i*3,bh-13+5*i,47+i*6,6,'#ae9384',ink,1.5);
      }
      if(porch){
        const p=bw-74;
        box(p,12,74,bh-12,'#0f273f58');
        for(let j=0;j<=floors;j++){
          const yy=j===floors?bh-15:8+level*(j+1);
          for(let i=1;i<12;i++)box(p+i*6,yy-20,2.8,20,trim);
          box(p,yy-21,74,4,accent,ink,1.4);
          box(p-5,yy,84,8,accent,ink);
          box(p-6,yy-2,86,4,trim,ink,1.4);
        }
        for(const a of [p,p+67]) {
          box(a,6,7,bh-16,trim,ink,1.5);box(a+4,9,3,bh-20,accent);
        }
      }
      box(bw-14,7,12,bh-7,'#1b233537');
    });
  }
  house(20,238,118,'#c56549','#ffe1a5','#993e31','ALLSTON PIZZA',false);
  house(845,202,100,'#4d9992','#ffe1ac','#28605e',null,true);
  house(1051,185,125,'#e19655','#ffe3aa','#ab5d3d',null,true);
  house(1248,215,87,'#b65844','#f8d0a0','#2d5955','WASH & FOLD',false);
  house(1469,197,114,'#c97754','#f4c19a','#993733','VINYL RECORDS',false);
  house(1792,190,140,'#85a6a4','#fff1c9','#325873',null,true);
  house(1986,200,116,'#dd985c','#ffe2a3','#944133',null,true);
  house(2193,189,82,'#934f3f','#efb37d','#2d5758','COFFEE',false);
  function pole(x,y,next,ny){
    box(x-5,y,10,389-y,'#80513e',ink);
    box(x-4,y+1,3,387-y,'#d69556');
    for(let j=0;j<2;j++){
      box(x-22,y+14+j*12,44,5,'#5e4643',ink,1.7);
      for(let k=-1;k<=1;k+=2)box(x+17*k-2,y+10+j*12,4,5,ink);
    }
    for(let j=0;j<3;j++){
      c.beginPath();c.moveTo(x,y+13+j*11);
      c.quadraticCurveTo((x+next)/2,(ny+y)/2+52+j*16,next,ny+13+j*11);
      draw(null,'#283445',j===2?2:1.15);
    }
  }
  pole(255,69,846,74);pole(846,74,1459,62);pole(1459,62,1869,88);
  pole(1869,88,2384,81);pole(2384,81,w+255,69);pole(2384-w,81,255,69);

  // Street trees in large clumps, with a chunky linocut highlight.
  function tree(x,y,s){
    move(x,393,()=>{
      c.scale(s,s);
      oval(0,1,53,5,'#27314047');
      poly([-20,0,-10,-22,-9,-y+82,-48,-y+36,-42,-y+31,-8,-y+59,-5,-y,5,-y,6,-y+28,40,-y+7,41,-y+13,8,-y+50,9,-y+101,41,-y+66,52,-y+68,10,-y+125,12,-20,23,0],'#725037',ink,3);
      poly([-14,-2,-8,-23,-6,-y+95,-3,-y+101,-3,-31,-7,-5],'#d58d4e');
      // Accumulate a single scalloped outline for the main canopy.
      const lobes=[];
      for(let k=0;k<14;k++){
        const a=2*Math.PI*k/14;
        lobes.push([68*Math.cos(a),-y+58*Math.sin(a),28+rand()*16]);
      }
      for(const [x,y,r] of lobes)oval(x,y,r,r,'#236052',ink,4);
      oval(0,-y,73,66,'#236052');
      for(const [x,y,r] of lobes)oval(x,y,r,r,'#236052');
      for(const [x,yy,r] of lobes){
        const b=yy+y;
        if(b>43)continue;
        oval(x-4,yy-3,r*.89,r*.83,'#498940');
        if(b<32) oval(x-9,yy-11,r*.72,r*.61,'#8ab847');
        if(b<-9)oval(x-14,yy-16,r*.51,r*.43,'#c1d852');
      }
      oval(-8,-y-5,57,39,'#73a443');
      oval(-38,-y-23,34,26,'#96be43');
      for(let j=0;j<70;j++) {
        const a=rand()*2*Math.PI,r=rand()**.5;
        const lx=r*Math.cos(a)*84,ly=-y+r*Math.sin(a)*69;
        poly([lx-4,ly,lx+2,ly-3,lx+6,ly,lx,ly+3],ly<-y-9?'#d4de5e':'#adc94b8c');
      }
    });
  }
  tree(285,193,1.1);tree(852,207,1.09);tree(1246,213,.86);tree(1720,199,1.04);tree(2142,184,.84);

  function signs(x,street,tStop){
    move(x,392,()=>{
      oval(0,2,21,3,'#21293855');
      box(-3,-157,6,157,'#607477',ink,2);
      box(-9,-8,18,10,'#51696c',ink,2);
      if(tStop) {
        oval(0,-152,21,21,cream,ink,4);
        box(-12,-162,24,6,ink);box(-3,-162,6,23,ink);
        box(-13,-117,26,18,'#2b885a',ink);label('B',0,-107,14,cream,20);
      } else {
        box(-56,-157,112,25,'#0b7854',ink,3);
        box(-53,-154,106,19,null,cream,1.3);
        label(street,0,-143,13,cream,96);
        box(-17,-121,34,36,cream,ink);
        label('TOW',0,-111,10,'#ae3627',30);
        label('ZONE',0,-101,9,'#ae3627',30);
        poly([-11,-91,11,-91,6,-95],null,'#b4352c',2);
      }
    });
  }
  signs(231,'BRIGHTON AVE');signs(905,null,true);signs(1656,'HARVARD AVE');signs(2217,'COMMONWEALTH');
  function boxes(x,free){
    move(x,398,()=>{
      oval(14,0,64,4,'#14293772');
      for(const [x,y,w,h] of [[-31,-28,41,28],[10,-36,36,36],[-24,-53,30,25]]){
        box(x,y,w,h,'#d29856',ink,2);
        box(x+1,y+1,w-2,4,'#f9ce89');
        box(x+w*.41,y+1,w*.2,9,'#fff0b5');
        box(x+w*.1,y+h-10,10,6,'#ecc682');
      }
      if(free)move(14,-41,()=>{
        c.rotate(-.1);
        box(-10,-10,44,21,cream,ink);
        label('FREE',12,2,12,ink,40);
      });
    });
  }
  boxes(331,true);boxes(781);boxes(1395,true);boxes(2021);
  // Thin, varied patches of dappled light.
  for(let i=0;i<104;i++){
    const x=rand()*w,y=385+rand()*22;
    oval(x,y,2+rand()*3,.8,rand()<.4?'#eed39d':'#a47749');
  }
}
function road({box,oval,poly,rand},w,h) {
  box(0,0,w,h,'#495367');
  box(0,0,w,12,'#303e51');
  box(0,0,w,8,'#ab927f');box(0,0,w,3,'#ffdf9d');box(0,6,w,2,'#614f4a');box(0,10,w,3,ink);
  for(let x=0;x<w;x+=96)box(x,1,2,7,'#64575b');
  box(0,13,w,10,'#3e4858');
  for(let x=0;x<w;x+=384) {
    box(x+245,12,66,10,ink);
    for(let i=x+248;i<x+310;i+=6)box(i,13,3,7,'#617180');
    box(x+76,86,150,5,'#f3d48c');
    box(x+73,91,150,2,'#34374466');
  }
  for(let x=0;x<w;x+=768) {
    oval(x+318,54,49,10,'#2b3444',ink,2);
    oval(x+318,53,44,7,'#637487');
    for(let i=0;i<10;i++)box(x+285+i*7,50,4,6,'#3a4653');
    poly([x+42,18,x+74,29,x+109,25,x+116,34,x+177,36],null,'#374153',2);
    poly([x+109,25,x+141,19,x+145,14],null,'#374153',1.5);
    poly([x+440,64,x+480,58,x+505,68,x+535,67,x+574,76],null,'#374153',2);
  }
  for(let i=0;i<780;i++){
    const x=rand()*w,y=16+rand()*(h-16);
    box(x,y,1+rand()**3*11,1+rand(),rand()<.4?'#1623384a':'#b2bbc845');
  }
}
let layers;
export function street(ctx,width,height,floorY,scroll=0,t=0) {
  if(!layers) layers=[tile(1584,408,sky,1),tile(1536,408,skyline),
    tile(2400,408,neighborhood),tile(1536,300,road,1)];
  const curb=floorY-44, s=curb/408;
  const center=width/2;
  ctx.save();
  // Overlap the tiles by a device pixel to avoid seams at fractional zoom.
  const overlap=1/Math.max(.1,ctx.getTransform?.().a||1);
  const repeat=(layer,start,y,w,h)=>{
    const first=((start%w)-w)%w;
    for(let x=first;x<width;x+=w) ctx.drawImage(layer.canvas,x,y,w+overlap,h);
  };
  repeat(layers[0],center-550*s-scroll*.04,0,1584*s,curb);
  repeat(layers[1],center-565*s-scroll*.14,0,1536*s,curb);
  // A small flock drifts above the rooftops.
  ctx.strokeStyle='#254553';ctx.lineWidth=1.65*s;ctx.lineCap='round';
  for(let i=0;i<4;i++){
    const dist=1584*s;
    const x=((center-158*s-scroll*.16+t*10+i*17*s+20)%dist+dist)%dist-20;
    const y=(65-Math.sin(i)*12+i*3+2*Math.cos(t*1.5+i))*s;
    const dy=(2+Math.sin(t*5+i)*2.5)*s;
    ctx.beginPath();ctx.moveTo(x-5*s,y-dy);ctx.lineTo(x,y);ctx.lineTo(x+5*s,y-dy);ctx.stroke();
  }
  repeat(layers[2],center-560*s-scroll*.84,0,2400*s,curb);
  ctx.fillStyle='#495367';ctx.fillRect(0,curb-1,width,height-curb+2);
  repeat(layers[3],-scroll,curb,1536,300);
  ctx.restore();
}
