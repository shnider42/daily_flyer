/** Cached, world-space building surfaces. Rendering never changes collision
 * geometry or advances gameplay randomness. All marks come from the building.
 */
const TAU=Math.PI*2;
function randomFor(o){
  let state=(((Number(o.seed)||0)*4294967295)^(o.x*73856093)^(o.y*19349663)^(o.w*83492791))>>>0;
  return()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}
function rect(g,x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h);}
function segment(g,x1,y1,x2,y2,color,width=1){g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();}

function roofSurface(g,w,h,rng,slate,broken,damage){
  const ridge=h*(.47+rng()*.06),tileW=slate?17:15,tileH=slate?11:10;
  // Two roof planes share a ridge, with the south-facing slope in shade.
  const plane=g.createLinearGradient(0,0,0,h);
  plane.addColorStop(0,slate?'rgba(192,198,176,.11)':'rgba(222,191,143,.13)');
  plane.addColorStop(Math.max(.01,ridge/h-.008),'rgba(223,213,181,.15)');
  plane.addColorStop(Math.min(.99,ridge/h+.008),'rgba(22,30,27,.21)');
  plane.addColorStop(1,'rgba(20,26,23,.09)');
  g.fillStyle=plane;g.fillRect(0,0,w,h);
  g.save();g.beginPath();g.rect(0,0,w,h);g.clip();
  for(let row=0,y=0;y<h;row++,y+=tileH){
    const offset=(row%2)*tileW*.5;
    for(let x=-offset;x<w;x+=tileW){
      const variation=rng();
      if(variation<.23)rect(g,x+1,y+1,tileW-2,tileH-2,'rgba(211,190,153,.09)');
      else if(variation>.75)rect(g,x+1,y+1,tileW-2,tileH-2,'rgba(27,35,30,.12)');
      segment(g,x,y+tileH-.5,x+tileW-.5,y+tileH-.5,'rgba(29,34,29,.25)',.8);
      segment(g,x+.5,y+1,x+.5,y+tileH,'rgba(31,36,30,.19)',.7);
      if(!slate&&variation>.45)segment(g,x+tileW*.33,y+2,x+tileW*.33,y+tileH-2,'rgba(219,196,151,.09)',1.1);
      if(variation>.93)rect(g,x+tileW*.5,y+tileH-2,3,2,'rgba(30,32,27,.27)');
    }
  }
  // Run-off, soot and lichen interrupt the regular tile courses.
  for(let i=0;i<7;i++){
    const x=rng()*w,y=rng()*h,streak=9+rng()*Math.min(36,h*.25);
    g.fillStyle=i%3?'rgba(35,41,29,.075)':'rgba(189,182,145,.085)';
    g.beginPath();g.ellipse(x,y,3+rng()*8,streak,.1,0,TAU);g.fill();
  }
  segment(g,0,ridge+2,w,ridge+2,'rgba(20,27,24,.34)',3.5);
  segment(g,0,ridge-.5,w,ridge-.5,'rgba(218,205,172,.32)',2.5);
  for(let x=5;x<w;x+=16)segment(g,x,ridge-2,x,ridge+2,'rgba(35,40,31,.3)',.8);
  if(broken||damage>.25){
    const cx=w*(.28+rng()*.43),cy=h*(.28+rng()*.43),rx=w*(broken?.22:.11),ry=h*(broken?.31:.16);
    g.save();g.beginPath();
    for(let i=0;i<25;i++){const a=i*TAU/24,r=.71+rng()*.35+(i%2?-.09:.04),x=cx+Math.cos(a)*rx*r,y=cy+Math.sin(a)*ry*r;i?g.lineTo(x,y):g.moveTo(x,y);}
    g.closePath();g.fillStyle='#34372e';g.fill();g.strokeStyle='rgba(159,141,103,.48)';g.lineWidth=2;g.stroke();g.clip();
    rect(g,cx-rx,cy-ry,rx*2,ry*2,'#30352d');
    for(let x=cx-rx;x<cx+rx;x+=19){const end=cy+ry*(rng()>.4?1:.05+rng()*.4);segment(g,x,cy-ry,x+7,end,'#605a43',4);segment(g,x-1,cy-ry,x+6,end,'rgba(167,146,105,.32)',1);}
    for(let i=0;i<20;i++){const x=cx+(rng()-.5)*rx*2,y=cy+(rng()-.5)*ry*2;rect(g,x,y,3+rng()*7,2+rng()*5,i%3?'#706c53':'#a19574');}
    g.restore();
    // A few fractured courses radiate into the surviving roof; the dark gap
    // remains a collapsed roof over an impassable building, not an entrance.
    for(let i=0;i<3;i++){const a=rng()*TAU;g.strokeStyle='rgba(25,30,25,.45)';g.lineWidth=1.2;g.beginPath();g.moveTo(cx+Math.cos(a)*rx*.8,cy+Math.sin(a)*ry*.8);g.lineTo(cx+Math.cos(a)*rx*1.15,cy+Math.sin(a)*ry*1.2);g.lineTo(cx+Math.cos(a)*rx*1.4+5,cy+Math.sin(a)*ry*1.6);g.stroke();}
  }
  g.restore();
}

function chimney(g,x,y,size,p,rng){
  rect(g,x+4,y+7,size+4,size+7,'rgba(20,27,23,.25)');
  rect(g,x,y,size,size+10,p.wall||'#a49a81');
  rect(g,x+size-4,y+2,4,size+8,'rgba(40,41,31,.3)');
  for(let row=4;row<size+9;row+=5){segment(g,x+1,y+row,x+size-1,y+row,'rgba(70,62,45,.36)',.7);segment(g,x+size*(row%2?.35:.62),y+row-4,x+size*(row%2?.35:.62),y+row,'rgba(70,62,45,.3)',.7);}
  rect(g,x-2,y-1,size+4,5,'#8f8770');rect(g,x+1,y,size-2,2,'#393d33');
  if(rng()>.5){rect(g,x+2,y-5,3,5,'#6f6d5a');rect(g,x+size-5,y-5,3,5,'#6f6d5a');}
}

/** Handles intact and damaged house footprints; false lets other obstacle
 * renderers draw their own walls, hedges, sandbags and water boundaries.
 */
export function paintStructure(g,o,palette={}){
  if(!o||(o.type!=='house'&&o.type!=='ruin'))return false;
  const w=Number(o.w),h=Number(o.h);
  if(!(w>12&&h>12))return false;
  const rng=randomFor(o),p=palette,broken=!!o.broken||o.type==='ruin';
  const damage=Number.isFinite(o.health)&&o.maxHealth>0?1-o.health/o.maxHealth:0;
  const church=o.buildingKind==='church',slate=church||rng()>.63;
  const vertical=h>w*1.18,roofX=4,roofY=4,roofW=w-8,roofH=h-15;
  g.save();g.translate(o.x,o.y);
  // Soft contact dirt and a short directional eave shadow give weight without
  // the heavy cartoon perimeter formerly used on every rectangular roof.
  rect(g,5,8,w+4,h+5,'rgba(22,31,23,.19)');
  rect(g,2,3,w+3,h+4,'rgba(26,35,26,.15)');
  for(let i=0;i<8;i++){
    const x=i<4?rng()*w:i%2?-3:w+2,y=i<4?h+3:rng()*h;
    g.fillStyle='rgba(43,47,31,.12)';g.beginPath();g.ellipse(x,y,4+rng()*9,2+rng()*4,rng(),0,TAU);g.fill();
  }
  rect(g,0,0,w,h,p.wall||'#aca18b');
  rect(g,2,2,w-4,h-4,'rgba(49,47,35,.1)');
  rect(g,w-7,4,7,h-4,'rgba(35,41,30,.22)');
  rect(g,3,h-10,w-6,10,'rgba(52,49,35,.21)');
  // Exposed masonry at the foot of the roof, with staggered mortar joints.
  segment(g,3,h-5,w-2,h-5,'rgba(210,200,166,.28)',.8);
  for(let x=7;x<w-7;x+=18){segment(g,x,h-10,x,h-5,'rgba(63,60,43,.28)',.7);segment(g,x+9,h-5,x+9,h,'rgba(58,56,42,.25)',.7);}
  rect(g,roofX-1,roofY-1,roofW+3,roofH+4,'#414638');
  rect(g,roofX,roofY,roofW,roofH,p.roof||'#72675a');
  if(slate)rect(g,roofX,roofY,roofW,roofH,'rgba(46,62,58,.2)');
  g.save();g.translate(roofX,roofY);
  if(vertical){g.translate(roofW,0);g.rotate(Math.PI/2);roofSurface(g,roofH,roofW,rng,slate,broken,damage);}
  else roofSurface(g,roofW,roofH,rng,slate,broken,damage);
  g.restore();
  // Narrow metal gutter, chipped eaves and a downpipe; these remain readable
  // at normal camera scale but do not dominate the ground silhouettes.
  segment(g,4,h-11,w-4,h-11,'rgba(180,179,151,.5)',1.5);
  segment(g,w-4,7,w-4,h-6,'rgba(45,55,46,.5)',1.5);
  for(let i=0;i<5;i++){const x=7+rng()*(w-14);rect(g,x,h-11,2+rng()*3,1,'rgba(215,204,172,.5)');}
  // Window recesses are in the visible south/east wall strips, not decorative
  // dark squares pasted across the roof.
  const doorX=w*(rng()>.5?.32:.68),doorW=Math.min(16,w*.12);
  for(let x=20;x<w-15;x+=35){if(Math.abs(x-doorX)<22)continue;rect(g,x-5,h-9,11,5,'#454d40');rect(g,x-6,h-4,13,1.5,'rgba(213,204,175,.6)');segment(g,x+.5,h-9,x+.5,h-4,'rgba(170,170,139,.4)',.8);}
  for(let y=25;y<h-20;y+=43){rect(g,w-6,y,4,10,'rgba(36,45,38,.62)');rect(g,w-2,y-1,1.3,12,'rgba(196,190,158,.4)');}
  rect(g,doorX-doorW*.5,h-11,doorW,11,'#42483a');
  rect(g,doorX-doorW*.5+1,h-10,doorW-2,8,'#5e6048');
  rect(g,doorX-1,h-9,1,7,'rgba(22,31,25,.4)');
  rect(g,doorX-doorW*.5-3,h,doorW+6,3,'#96917a');
  rect(g,doorX-doorW*.5-5,h+3,doorW+10,3,'#817f69');
  segment(g,doorX-doorW*.5-5,h+3,doorX+doorW*.5+5,h+3,'rgba(214,203,172,.38)',.8);
  if(!church&&w>65&&h>65){
    chimney(g,w*(.19+rng()*.5),h*(.14+rng()*.15),10+rng()*3,p,rng);
    if(w*h>60000&&rng()>.3)chimney(g,w*.78,h*.64,11,p,rng);
  }
  g.restore();return true;
}
