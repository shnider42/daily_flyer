/**
 * Shared art direction for the six parks. Coordinates are simulation metres:
 * +x is first base; renderers mirror x exactly once. These are static visual
 * details, never game rules or RNG. Near-field facades dress existing buildings
 * and home-run collision volumes; large new silhouettes live in the distance.
 */
import { getWallSegments, resolveParkId } from './parks.mjs?v=0.10.0';
import { getExteriorProps } from './home-run.mjs?v=0.10.0';

const point = (x, y, z) => ({ x, y, z });
const mix = (a, b, t) => a + (b - a) * t;
const THEMES = Object.freeze({
  fenway: 'Brick streets, green steel, and roof decks under the lights',
  wrigley: 'Ivy, neighborhood rooftops, pennants, and a classic red marquee',
  harbor: 'A working waterfront, harbor bridge, cranes, and ferry docks',
  maple: 'Porches, garden plots, a treehouse, and a backyard picnic',
  sandlot: 'Weathered rail cars, loading docks, a water tower, and a dusty lot',
  schoolyard: 'A brick campus, playground, court markings, and painted murals',
});

function builder(park) {
  const items = [];
  const add = (name, kind, detail, color, values) => {
    const item = { id: `${park}-${name}`, kind, detail, color, ...values };
    items.push(item); return item;
  };
  const box = (name, x, y, z, width, height, depth, color, detail = 0, rotation = 0) =>
    add(name, 'box', detail, color, { x, y, z, width, height, depth, rotation });
  const cylinder = (name, x, y, z, radius, height, color, detail = 0) =>
    add(name, 'cylinder', detail, color, { x, y, z, radius, height });
  const sphere = (name, x, y, z, radius, color, detail = 1) =>
    add(name, 'sphere', detail, color, { x, y, z, radius });
  const line = (name, a, b, color, radius = .05, detail = 1) =>
    add(name, 'line', detail, color, { a, b, radius });
  const polygon = (name, points, color, detail = 0, ground = false) =>
    add(name, 'polygon', detail, color, { points, ground });
  const label = (name, text, x, y, z, width, height, bg, ink = '#f0e6ca', detail = 0, rotation = 0) =>
    add(name, 'label', detail, bg, { text, x, y, z, width, height, bg, ink, rotation });
  const ground = (name, x, z, width, depth, color, detail = 0, y = .012) =>
    polygon(name, [point(x-width/2,y,z-depth/2),point(x+width/2,y,z-depth/2),point(x+width/2,y,z+depth/2),point(x-width/2,y,z+depth/2)], color, detail, true);
  const railing = (name, x, y, z, width, color = '#687c6c', detail = 1) => {
    line(`${name}-top`, point(x-width/2,y+.9,z), point(x+width/2,y+.9,z), color, .045, detail);
    line(`${name}-middle`, point(x-width/2,y+.45,z), point(x+width/2,y+.45,z), color, .027, detail);
    for (let i=0;i<=Math.ceil(width/2.5);i++) {
      const q=x-width/2+width*i/Math.ceil(width/2.5);
      line(`${name}-post-${i}`,point(q,y,z),point(q,y+.95,z),color,.035,detail);
    }
  };
  const picnic = (name, x, z, color = '#9f8057', detail = 1) => {
    box(`${name}-table`,x,.85,z,3.2,.16,1.25,color,detail);
    for (const side of [-1,1]) {
      box(`${name}-bench-${side}`,x,.47,z+side*.95,3.4,.14,.36,color,detail);
      for (const dx of [-1,1]) line(`${name}-leg-${side}-${dx}`,point(x+dx*.9,.05,z+side*1.1),point(x+dx*.9,.85,z+side*.4),'#605d49',.065,detail);
    }
  };
  const poleFlag = (name,x,z,height,color,width=3,detail=0) => {
    cylinder(`${name}-pole`,x,height/2,z,.06,height,'#b6b9a3',detail);
    polygon(`${name}-flag`,[point(x,height-.3,z),point(x+width,height-.45,z+.14),point(x+width,height-2,z+.25),point(x,height-1.85,z)],color,detail);
  };
  const tree = (name,x,z,r=5,detail=0) => {
    cylinder(`${name}-trunk`,x,4,z,.40,8,'#766046',detail);
    sphere(`${name}-crown`,x,8.5,z,r,'#48683e',detail);
    sphere(`${name}-crown-light`,x-r*.35,10.1,z-r*.12,r*.72,'#698545',Math.min(2,detail+1));
    sphere(`${name}-crown-side`,x+r*.45,8.0,z+r*.25,r*.62,'#567842',Math.min(2,detail+1));
  };
  const pitchedRoof = (name,x,z,width,depth,eave,rise,color,detail=0) => {
    const front=z-depth/2,back=z+depth/2,left=x-width/2,right=x+width/2,top=eave+rise;
    polygon(`${name}-left`,[point(left,eave,front),point(x,top,front),point(x,top,back),point(left,eave,back)],color,detail);
    polygon(`${name}-right`,[point(x,top,front),point(right,eave,front),point(right,eave,back),point(x,top,back)],'#4b5649',detail);
    polygon(`${name}-gable`,[point(left,eave,front+.05),point(x,top,front+.05),point(right,eave,front+.05)],'#cfbc94',detail);
    line(`${name}-fascia-left`,point(left,eave,front-.02),point(x,top,front-.02),'#ddd0ad',.07,detail);
    line(`${name}-fascia-right`,point(x,top,front-.02),point(right,eave,front-.02),'#ddd0ad',.07,detail);
  };
  return { park, items, add, box, cylinder, sphere, line, polygon, label, ground, railing, picnic, poleFlag, tree, pitchedRoof };
}

function dressCollisionBuildings(b) {
  // These trim pieces sit on already visible, collidable exterior facades. No
  // competing approximate buildings are introduced around a home-run landing.
  for (const p of getExteriorProps(b.park).filter(p=>p.kind==='building')) {
    const id=p.id.replace(`${b.park}-`,''), bottom=p.y-p.height/2, front=p.z-p.depth/2-.045, top=p.y+p.height/2;
    const cream=b.park==='schoolyard'?'#d7bb8d':'#c6b99c', mortar=b.park==='sandlot'?'#675446':'#aa8369';
    for (const x of [p.x-p.width/2+.22,p.x+p.width/2-.22])
      b.box(`${id}-corner-${x}`,x,bottom+p.height/2,front,.32,p.height,.07,cream,1).surfaceOf=p.id;
    b.box(`${id}-cornice`,p.x,top-.16,front,p.width,.3,.11,cream,0).surfaceOf=p.id;
    b.box(`${id}-base-course`,p.x,bottom+.28,front,p.width,.26,.08,mortar,1).surfaceOf=p.id;
    for (let row=1;row<Math.floor(p.height/.65);row++)
      b.box(`${id}-course-${row}`,p.x,bottom+row*.65,front,p.width,.027,.028,mortar,2).surfaceOf=p.id;
    // Fine framing of the existing windows, not new opaque window apertures.
    for (let row=0;row<Math.max(1,Math.floor(p.height/2.7));row++) for (let col=-2;col<=2;col++) {
      const x=p.x+col*p.width/6,y=bottom+1.5+row*2.5;
      b.box(`${id}-sill-${row}-${col}`,x,y-.6,front-.035,1.15,.10,.12,cream,1).surfaceOf=p.id;
      if(row===0)b.box(`${id}-lintel-${col}`,x,y+.63,front-.035,1.12,.12,.09,cream,2).surfaceOf=p.id;
    }
  }
}

function fenway(b) {
  const wall=getWallSegments('fenway')[0];
  const at=(t,y,offset=0)=>point(mix(wall.a.x,wall.b.x,t)+wall.normal.x*offset,y,mix(wall.a.z,wall.b.z,t)+wall.normal.z*offset);
  // Finish the Monster deck with a long steel fascia, ladders, and roof trusses.
  for (let i=0;i<12;i++) {
    const t=(i+.5)/12,a=at(t,wall.height+.22,.75),q=at(t,wall.height+.4,4.7);
    b.line(`monster-deck-joist-${i}`,a,q,'#75917b',.075,0);
    if(i%3===0) {
      b.line(`monster-deck-brace-${i}`,at(t,wall.height-1,.55),q,'#284f40',.09,1);
      b.line(`monster-seat-back-${i}`,at(t-.018,wall.height+1.05,3),at(t+.018,wall.height+1.05,3),'#365b49',.16,1);
    }
  }
  b.line('monster-ladder-left',at(.94,.2,-.12),at(.94,wall.height-.2,-.12),'#a3ad91',.045,0);
  b.line('monster-ladder-right',at(.947,.2,-.12),at(.947,wall.height-.2,-.12),'#a3ad91',.045,0);
  for(let y=.5;y<wall.height;y+=.55)b.line(`monster-ladder-rung-${y}`,at(.94,y,-.14),at(.947,y,-.14),'#a3ad91',.032,1);
  for (let i=0;i<5;i++) {
    const p=at(.10+i*.18,0,17),h=8.4+i%2*2.1;
    b.box(`lansdowne-cornice-${i}`,p.x,h-.35,p.z-5.58,12.4,.45,.2,'#c1a082');
    for (const dx of [-4,0,4]) {
      b.box(`lansdowne-sill-${i}-${dx}`,p.x+dx,h-3.45,p.z-5.7,1.6,.15,.28,'#c4ab86',1);
      b.box(`lansdowne-awning-${i}-${dx}`,p.x+dx,2.9,p.z-5.9,2.8,.25,.65,i%2?'#744435':'#2a5545',1);
    }
    for(let row=1;row<5;row++)b.box(`lansdowne-brick-${i}-${row}`,p.x,row*1.45,p.z-5.63,11.7,.035,.035,'#ab7d60',2);
    const x=p.x+3;
    b.box(`roof-vent-${i}`,x,h+.6,p.z+1,1.8,.8,1.3,'#6d7564',1);
    if(i<2)b.label(`lansdowne-sign-${i}`,i?'BASEBALL TONIGHT':'LANSDOWNE',p.x,h-1.2,p.z-5.8,9.8,1.1,'#754836');
  }
  // A roof-level sign frame and little city street scenes give the perimeter
  // its scale without moving a wall or hiding the dark center-field backdrop.
  const sign=at(.38,38,120);
  b.box('rooftop-sign-frame',sign.x,sign.y,sign.z,22,8,.55,'#333f3d');
  b.label('rooftop-sign','BOSTON BASEBALL',sign.x,sign.y+.3,sign.z-.30,20.2,6.6,'#983f36','#f2dfb8');
  for(const dx of[-8,8])b.line(`rooftop-sign-support-${dx}`,point(sign.x+dx,24,sign.z+4),point(sign.x+dx,42,sign.z),'#667064',.15,0);
  for(const side of[-1,1]) {
    b.ground(`brick-concourse-${side}`,side*49,7,12,36,'#695248');
    b.box(`concourse-stall-${side}`,side*51,1.6,1,9,3.2,3,'#784b3c');
    b.box(`concourse-canopy-${side}`,side*51,3.35,.1,10,.25,5,'#1c4d3b');
    b.label(`concourse-name-${side}`,side<0?'PEANUTS & POPCORN':'TICKETS',side*51,2.55,-.65,7.8,.8,'#1c4d3b');
    for(let i=0;i<4;i++)b.cylinder(`concourse-bollard-${side}-${i}`,side*45,.65,-8+i*5,.13,1.3,'#92856e',1);
  }
  b.label('roof-deck-lettering','GREEN MONSTER',at(.40,wall.height+1.2,4.3).x,wall.height+1.2,at(.40,0,4.3).z,18,1.1,'#204b3b','#d6ddba',1,-Math.atan2(wall.b.z-wall.a.z,wall.b.x-wall.a.x));
}

function wrigley(b) {
  // Residential streets and a continuous low-rise block ground the rooftops.
  // Keep the skyline a neighborhood, with generous gaps around the scoreboard.
  b.ground('rooftop-neighborhood-lawn',0,173,330,90,'#8f9476',0,.023);
  b.ground('rooftop-street',0,154,310,11,'#6b7169',0,.030);
  for(const dz of[-6.2,6.2])b.ground(`rooftop-sidewalk-${dz}`,0,154+dz,310,1.4,'#b7ad92',0,.035);
  for(let i=0;i<15;i++)b.ground(`rooftop-street-dash-${i}`,-142+i*20,154,7,.15,'#c7b996',1,.045);
  for(const side of[-1,1])for(let i=0;i<4;i++) {
    const x=side*(54+i*22),z=176-i%2*3,h=13+i%3*2.2,brick=i%2?'#9b7157':'#a58261';
    b.box(`residential-block-${side}-${i}`,x,h/2,z,18,h,17,brick);
    b.box(`residential-cornice-${side}-${i}`,x,h+.25,z,19,.5,18,'#bfa98a');
    b.box(`residential-parapet-${side}-${i}`,x,h+.8,z-8.5,19,1.1,.45,'#8b775d');
    for(let row=0;row<3;row++)for(const dx of[-6,-2,2,6])b.box(`residential-window-${side}-${i}-${row}-${dx}`,x+dx,2.5+row*4,z-8.6,1.4,2.2,.12,'#3d5c60',1);
    for(let row=0;row<3;row++)b.box(`residential-roof-seat-${side}-${i}-${row}`,x,h+1.3+row*.8,z+row*1.4,14,.3,.8,'#5f776a',0);
    b.railing(`residential-roof-rail-${side}-${i}`,x,h+3.1,z+5,17,'#527166',1);
    if(i%2===0)b.poleFlag(`residential-flag-${side}-${i}`,x+6,z+5,h+7,side<0?'#bd5745':'#486b8c',3,1);
  }
  // The existing rooftop buildings keep their original mass. Cornices, window
  // bays, rooftop rails, and terrace access make them read as a neighborhood.
  for(const side of[-1,1])for(let i=0;i<5;i++) {
    const x=side*(42+i*12),z=125-i*8,h=8+i%3*1.3;
    b.box(`rooftop-cornice-${side}-${i}`,x,h-.35,z-6.1,10.5,.42,.30,'#c0a488');
    b.box(`rooftop-belt-${side}-${i}`,x,3.3,z-6.1,10,.15,.13,'#a98a6b',1);
    b.railing(`rooftop-rail-${side}-${i}`,x,h+.55,z-5.5,10,'#52665a',i%2?1:0);
    for(let row=0;row<3;row++)b.box(`rooftop-upper-seat-${side}-${i}-${row}`,x,h+2.6+row*.8,z+3+row*1.2,8.7,.26,.75,'#688174',i%2?1:0);
    b.railing(`rooftop-upper-rail-${side}-${i}`,x,h+4.5,z+6.2,10,'#5d7969',i%2?1:0);
    for(const dx of[-3,0,3]) {
      b.box(`rooftop-sill-${side}-${i}-${dx}`,x+dx,h-3.05,z-6.2,1.55,.12,.22,'#c2aa89',1);
      b.box(`rooftop-window-mullion-${side}-${i}-${dx}`,x+dx,h-2.1,z-6.16,.055,1.65,.055,'#a6a48d',2);
    }
    if(i%2===0) {
      b.box(`rooftop-door-${side}-${i}`,x-3,h+1.2,z+4,1.3,2.2,1.2,'#646d5c',1);
      b.poleFlag(`rooftop-pennant-${side}-${i}`,x+4,z+4,h+5,side<0?'#294f78':'#bb4e40',2.5,1);
    }
  }
  // Clock and finials frame the existing live manual scoreboard; its score
  // face remains uncovered and controlled by the normal scoreboard renderer.
  b.box('manual-board-header-backing',0,21.6,123,30,6.4,.65,'#385b44');
  b.box('manual-board-crown',0,23.7,123,20,.65,1.8,'#385b44');
  b.box('manual-board-crown-step',0,24.4,123,10,.8,1.6,'#385b44');
  b.label('manual-board-header','IVY & BRICK',0,20.7,122.0,26.4,2.0,'#385b44');
  b.poleFlag('manual-board-win-flag',0,123,31,'#f0ead4',3.4);
  b.label('win-flag-letter','W',1.5,29.55,122.92,1.5,1.3,'#eee8d1','#2e4b68',1);
  for(const x of[-15.5,15.5]) {
    b.box(`scoreboard-column-${x}`,x,12,122,.32,14.5,.6,'#b7b29a',0);
    b.poleFlag(`scoreboard-pennant-${x}`,x,123,25.4,x<0?'#b84b3d':'#2e5a7d',2.8);
  }
  const clockZ=122.0;
  b.polygon('scoreboard-clock-face',Array.from({length:16},(_,i)=>point(Math.sin(i*Math.PI/8)*1.15,23.2+Math.cos(i*Math.PI/8)*1.15,clockZ)),'#e1dcc3',1);
  b.line('scoreboard-clock-hour',point(0,23.2,clockZ-.04),point(-.55,23.6,clockZ-.04),'#2c4b3a',.07,1);
  b.line('scoreboard-clock-minute',point(0,23.2,clockZ-.05),point(.15,24.1,clockZ-.05),'#2c4b3a',.055,1);
  for (const [index,wall] of getWallSegments('wrigley').entries()) {
    const count=Math.ceil(wall.length/7);
    for(let j=0;j<count;j++) {
      const t=(j+.5)/count,x=mix(wall.a.x,wall.b.x,t)-wall.normal.x*.10,z=mix(wall.a.z,wall.b.z,t)-wall.normal.z*.10;
      b.line(`ivy-vine-${index}-${j}`,point(x,.18,z),point(x+.45,wall.height-.25,z),'#2f5634',.10,1);
      if(j%2===0)b.sphere(`ivy-clump-${index}-${j}`,x+.2,wall.height-.6,z,.33,'#72904a',2);
    }
  }
  b.ground('marquee-paving',43,-22,23,20,'#8c7f6c');
  b.box('red-marquee',43,6.2,-25,19,5.3,1.3,'#aa3b32');
  b.box('marquee-cream-cap',43,9.0,-25,20,.35,1.5,'#eadcc0');
  b.label('marquee-title','WRIGLEY FIELD',43,7.25,-25.72,17.3,1.4,'#aa3b32');
  b.label('marquee-message','HOME OF CHICAGO BASEBALL',43,5.3,-25.73,17.3,.9,'#eee4c9','#304b45');
  for(const x of[34.5,51.5])b.box(`marquee-column-${x}`,x,3,-25,.6,6,.8,'#c29b79');
  for(let i=0;i<14;i++)b.sphere(`marquee-bulb-${i}`,34.5+i*1.3,8.7,-25.8,.09,'#ffe6a2',2);
}

function harbor(b) {
  // Water and far-bank silhouettes replace the anonymous city backdrop. Broad
  // flat water is presentation ground; far bridge/cranes are scenic horizon.
  b.ground('harbor-water',0,248,570,175,'#477780',0,.018);
  b.ground('quayside',0,163,330,12,'#817e71',0,.021);
  for(let i=0;i<15;i++)b.box(`water-reflection-${i}`,-160+i*24,.025,188+(i%4)*18,10+i%3*5,.012,.5,'#789594',1);
  b.box('harbor-bridge-deck',0,13.5,246,350,1.4,8,'#687e7b');
  for(const x of[-105,105]) {
    b.box(`bridge-tower-${x}`,x,20,246,4.3,40,5,'#607a77');
    b.box(`bridge-tower-cap-${x}`,x,40.3,246,6,.8,7,'#92a496',1);
    for(const side of[-1,1])for(let i=0;i<8;i++) {
      const q=x+side*(i+1)*10;
      b.line(`bridge-cable-${x}-${side}-${i}`,point(x,37,244.5),point(q,14.3,244.5),'#b1bca9',.095,i%2?1:0);
    }
  }
  b.line('bridge-top-rail',point(-175,15,241.8),point(175,15,241.8),'#b2bba4',.12,0);
  for(let i=0;i<20;i++)b.line(`bridge-rail-${i}`,point(-171+i*18,14,241.8),point(-171+i*18,15.5,241.8),'#bbc3ad',.07,2);
  for(const side of[-1,1]) {
    const x=side*165,z=214;
    b.box(`crane-base-${side}`,x,5,z,10,10,8,'#586b66');
    b.line(`crane-tower-${side}`,point(x,5,z),point(x,37,z),'#c3a566',.75,0);
    b.line(`crane-jib-${side}`,point(x-side*9,34,z),point(x+side*30,38,z),'#c3a566',.55,0);
    b.line(`crane-brace-${side}`,point(x,20,z),point(x+side*24,37.5,z),'#a68d5a',.24,1);
    b.line(`crane-cable-${side}`,point(x+side*26,37.5,z),point(x+side*26,12,z),'#54625e',.055,1);
    b.box(`crane-cab-${side}`,x+side*3,31,z,4,3.2,4,'#d5bd7e',1);
  }
  // A ferry is a complete small silhouette instead of an isolated rectangle.
  const fx=-81,fz=222;
  b.polygon('ferry-hull', [point(fx-19,1,fz-5),point(fx+19,1,fz-5),point(fx+15,-.4,fz-5),point(fx-15,-.4,fz-5)],'#d2d2b6');
  b.box('ferry-cabin',fx,3,fz,25,4,8,'#dad8bd');
  b.box('ferry-roof',fx,5.3,fz,27,.55,9,'#304e61');
  b.box('ferry-wheelhouse',fx+8,6.4,fz,7,2,6,'#d5d4b9');
  b.box('ferry-stripe',fx,1.4,fz-4.1,25,.65,.12,'#9a4e3f');
  for(let i=0;i<8;i++)b.box(`ferry-window-${i}`,fx-10+i*2.8,3.6,fz-4.1,1.8,1.15,.08,'#395d67',1);
  b.label('ferry-name','HARBOR LINE',fx-1,2.0,fz-4.2,15,.65,'#d9d6ba','#375261',1);
  for(const side of[-1,1]) {
    b.ground(`dock-${side}`,side*107,182,16,34,'#8e8870',0,.04);
    for(let i=0;i<6;i++)for(const dx of[-8,8])b.cylinder(`dock-post-${side}-${i}-${dx}`,side*107+dx,1,167+i*5,.22,2,'#6c705f',1);
    for(let i=0;i<4;i++)b.box(`dock-plank-${side}-${i}`,side*107,.055,168+i*8,15.6,.018,.08,'#655f4e',2);
  }
  for(const side of[-1,1]) {
    b.ground(`harbor-promenade-${side}`,side*49,7,14,38,'#8f8c78');
    b.box(`seafood-stall-${side}`,side*51,1.8,0,10,3.6,4,'#6f8c87');
    b.box(`seafood-awning-${side}`,side*51,3.7,-1,11,.25,6,'#a94f3e');
    b.label(`seafood-sign-${side}`,side<0?'HARBOR CHOWDER':'FERRY TICKETS',side*51,2.8,-2.08,9.1,1.0,'#315663');
    b.railing(`promenade-rail-${side}`,side*49,0,-13,13,'#c6c3a4');
  }
}

function maple(b) {
  // Yards, streets, and the tree line replace the former uninterrupted striped
  // lawn. All broad ground patches start beyond the furthest playable fence.
  b.ground('backyard-neighborhood-ground',0,147,340,103,'#87975a',0,.025);
  b.ground('backyard-street',0,147,330,10,'#737b6d',0,.04);
  b.ground('backyard-sidewalk',0,140.9,330,1.8,'#c0b18d',0,.045);
  for(const side of[-1,1])b.ground(`side-yard-ground-${side}`,side*105,86,48,108,'#87975a',0,.025);
  for(let i=0;i<15;i++)b.ground(`street-dash-${i}`,-144+i*20,147,7,.15,'#d5c89d',1,.05);
  for(let i=0;i<13;i++) {
    const x=-148+i*25,z=163+(i%3)*9;
    b.tree(`neighborhood-tree-${i}`,x,z,6+i%3, i%2?1:0);
  }
  for(const side of[-1,1])for(let i=0;i<4;i++)b.tree(`side-yard-tree-${side}-${i}`,side*(96+i%2*17),53+i*23,6.5+i%2,i%2?1:0);
  // Dress the existing five homes with gables, porch posts and garden borders.
  // These neighborhood houses are distinct from the exact collidable shed/roof
  // props. Only their roof silhouettes are changed; collider roofs stay flat.
  const siding=['#c1af8b','#93a8a1','#b8a391'];
  for(let i=0;i<5;i++) {
    const x=-70+i*34,z=108+i%2*9,h=5+i%2*1.7;
    b.pitchedRoof(`house-roof-${i}`,x,z,21.4,15.4,h+1.43,3.1,['#6c6b51','#5b6958','#746b53'][i%3]);
    b.box(`house-chimney-${i}`,x+6,h+3.6,z+2,1.4,2.4,1.3,'#9a7050',1);
    b.box(`house-gable-window-${i}`,x,h+2.55,z-7.75,1.3,1.3,.10,'#536f70',1);
    b.box(`house-porch-fascia-${i}`,x,2.65,z-9,12.2,.22,5,'#e0d0aa');
    for(const dx of[-5.5,5.5])b.box(`porch-post-${i}-${dx}`,x+dx,1.45,z-10.8,.18,2.5,.18,'#d9c8a3');
    b.box(`house-door-${i}`,x,1.4,z-6.63,1.4,2.5,.12,i%2?'#795845':'#47675c',1);
    for(const dx of[-6,6]) {
      b.box(`window-box-${i}-${dx}`,x+dx,1.76,z-6.8,2.8,.3,.5,'#896b4d',1);
      for(const s of[-1,1])b.box(`shutter-${i}-${dx}-${s}`,x+dx+s*1.45,2.8,z-6.68,.5,2.1,.1,'#5c7056',1);
      b.box(`flower-top-${i}-${dx}`,x+dx,1.99,z-6.8,2.6,.18,.4,i%2?'#c17b63':'#bfaa62',2);
    }
    for(let j=0;j<4;j++)b.box(`siding-course-${i}-${j}`,x,1+j*.9,z-6.59,18.5,.028,.025,'#b4ad8b',2);
    b.ground(`garden-bed-${i}`,x+10,z-11,4,6,'#80694b',1);
    for(let j=0;j<3;j++)b.box(`garden-row-${i}-${j}`,x+8.7+j*1.2,.17,z-11,.45,.3,5.4,'#49683e',1);
    b.ground(`yard-path-${i}`,x,z-11,1.3,9,'#c2ae82',0,.050);
    b.ground(`yard-driveway-${i}`,x-12,126,4.5,27,'#b7b299',0,.046);
    b.box(`yard-rear-hedge-${i}`,x,1.05,135,26,2.1,1.2,'#5d7544');
    for(const dx of[-15.5,15.5])b.box(`yard-divider-hedge-${i}-${dx}`,x+dx,.80,z+6,1.15,1.6,29,'#657b47',1);
    b.box(`yard-gate-post-${i}`,x-14,1.15,137,.24,2.3,.24,'#b8a275',1);
    for(let j=0;j<5;j++)b.box(`yard-fence-rail-${i}-${j}`,x-9+j*3,.7,98,2.9,.15,.14,'#b59d6d',2);
    b.tree(`house-shade-tree-${i}`,x+13,z+9,4.6,i%2?1:0);
  }
  // Treehouse attaches to the already-rendered large tree outside left field;
  // open rail/ladder construction leaves its tree and game sightlines legible.
  b.box('treehouse-floor',-80,7.2,75,5,.2,4,'#a38459');
  b.railing('treehouse-front',-80,7.3,72.9,5,'#b49a6d',0);
  for(const dx of[-2.2,2.2])b.box(`treehouse-post-${dx}`,-80+dx,8.2,75,.18,2.2,.18,'#b0986d');
  b.polygon('treehouse-roof-left',[point(-83,9.4,72.6),point(-80,10.7,72.6),point(-80,10.7,77.4),point(-83,9.4,77.4)],'#875a44');
  b.polygon('treehouse-roof-right',[point(-80,10.7,72.6),point(-77,9.4,72.6),point(-77,9.4,77.4),point(-80,10.7,77.4)],'#a67451');
  for(const dx of[-.65,.65])b.line(`treehouse-ladder-${dx}`,point(-79+dx,.1,71),point(-79+dx,7.3,73.1),'#c5aa76',.065,0);
  for(let i=0;i<10;i++)b.line(`treehouse-rung-${i}`,point(-79.65,.5+i*.65,71.12+i*.19),point(-78.35,.5+i*.65,71.12+i*.19),'#c5aa76',.04,1);
  b.label('treehouse-sign','THE CLUBHOUSE',-80,8.35,72.75,4.1,.62,'#816b49','#f0ddad',1);
  for(const side of[-1,1]) {
    b.ground(`family-picnic-patch-${side}`,side*49,4,12,18,'#7b9254',0,.025);
    b.picnic(`family-picnic-${side}`,side*48,1,'#a48556',0);
    b.picnic(`family-picnic-back-${side}`,side*49,7,'#927348',1);
    b.box(`picnic-cooler-${side}`,side*46,.4,3,1.0,.8,.65,'#bd6450',1);
    b.box(`picnic-cooler-lid-${side}`,side*46,.84,3,1.04,.12,.69,'#e4d6ae',1);
  }
  const sx=65,sz=80;
  b.line('tire-swing-rope',point(sx,8.5,sz),point(sx,2.5,sz),'#a68d5c',.028,0);
  const tire=[];for(let i=0;i<=12;i++){const a=i*Math.PI/6;tire.push(point(sx+Math.sin(a)*.7,1.85+Math.cos(a)*.7,sz));}
  for(let i=0;i<12;i++)b.line(`tire-swing-${i}`,tire[i],tire[i+1],'#3c4439',.16,0);
  b.label('yard-welcome','MAPLE YARD',-46,2.8,-4,6.5,1.05,'#8d714a');
  for(const x of[-49,-43])b.box(`yard-welcome-post-${x}`,x,1.5,-4,.15,3,.15,'#b49a70');
}

function sandlot(b) {
  b.ground('rail-yard-gravel',0,158,340,98,'#a59979',0,.026);
  b.ground('warehouse-loading-apron',55,106,48,7,'#8b8d76',0,.032);
  b.ground('rail-corridor-gravel',-25,128,111,14,'#8c846a',0,.028);
  b.ground('industrial-street',0,176,320,12,'#777c6c',0,.032);
  for(const side of[-1,1])b.ground(`industrial-side-lot-${side}`,side*108,84,38,103,'#b0a080',0,.027);
  for(let i=0;i<18;i++)b.ground(`gravel-scar-${i}`,-146+i*17,144+i%4*5,10+i%3*3,1.3,'#8a8166',1,.035);
  for(let i=0;i<8;i++)b.box(`loading-bay-marking-${i}`,35+i*5,0.045,106,.10,.016,5,'#c9bb8c',1);
  // Siding, sliding doors and hardware decorate the three existing rail cars.
  for(let i=0;i<3;i++) {
    const x=15-i*31,z=127.5,color=i%2?'#a17b54':'#986650';
    b.box(`boxcar-door-${i}`,x,3.8,z-2.56,6.2,5.1,.12,'#5c5546');
    b.box(`boxcar-upper-track-${i}`,x,6.45,z-2.65,10,.16,.15,'#a28d6c',1);
    b.box(`boxcar-lower-track-${i}`,x,1.2,z-2.65,10,.14,.15,'#a28d6c',1);
    for(let j=-6;j<=6;j++)b.box(`boxcar-rib-${i}-${j}`,x+j*1.95,3.8,z-2.59,.10,5.4,.12,color,j%2?2:1);
    b.label(`railcar-letter-${i}`,['NORTH LINE','FREIGHT 032','RAILWAY CO.'][i],x-8,4.5,z-2.7,7,1.1,color,'#dbca9c',1);
    for(const dx of[-11.5,11.5])for(let step=0;step<5;step++)b.box(`boxcar-ladder-${i}-${dx}-${step}`,x+dx,1.9+step*.76,z-2.7,.6,.07,.12,'#c0a47b',2);
  }
  // Existing warehouse gets clerestory trim, loading-door framing and a faded
  // painted name. All panels remain flush with its original facade.
  for(let i=0;i<4;i++) {
    const x=40+i*10;
    b.box(`warehouse-lintel-${i}`,x,9.25,109.75,6.6,.4,.25,'#a89673');
    for(const side of[-1,1])b.box(`warehouse-jamb-${i}-${side}`,x+side*3.2,5,109.75,.3,8,.25,'#a18b6b',1);
    for(let row=0;row<5;row++)b.box(`warehouse-shutter-${i}-${row}`,x,1.5+row*1.5,109.68,5.8,.045,.035,'#74806b',2);
  }
  b.label('warehouse-name','NORTH LINE FREIGHT',55,10.7,109.65,33,1.55,'#8c735f','#d6c395');
  b.box('warehouse-cornice',55,11.9,109.65,42.5,.4,.4,'#ba9b73');
  // The water tower and distant bridge make a recognisable industrial skyline.
  const tx=-109,tz=199;
  for(const dx of[-5,5])for(const dz of[-5,5])b.line(`water-tower-leg-${dx}-${dz}`,point(tx+dx,0,tz+dz),point(tx+dx*.65,28,tz+dz*.65),'#6d786b',.24,0);
  b.cylinder('water-tower-tank',tx,30,tz,7,9,'#a48f69');
  b.cylinder('water-tower-lid',tx,34.8,tz,7.2,.55,'#606f65');
  for(const h of[25.8,28.7,31.8,34])b.cylinder(`water-tower-band-${h}`,tx,h,tz,7.07,.10,'#5d685b',1);
  for(const h of[6,15])for(const dx of[-1,1])b.line(`tower-crossbrace-${h}-${dx}`,point(tx-5,h,tz+dx*5),point(tx+4,h+10,tz+dx*4),'#839180',.10,1);
  b.label('tower-lettering','NORTH LINE',tx,30,tz-7.05,11,2.6,'#a48f69','#e7d3a3');
  b.box('rail-bridge-deck',65,10,211,210,2,8,'#615e51');
  // The raised truss has visible masonry piers instead of floating above the yard.
  for(const x of[-24,33,90,147]) {
    b.box(`rail-bridge-pier-${x}`,x,4.5,211,4.2,9,7,'#857c66');
    b.box(`rail-bridge-pier-cap-${x}`,x,8.75,211,6.0,.6,8.4,'#aaa086',1);
  }
  for(let i=0;i<9;i++) {
    const x=-35+i*25;
    b.line(`rail-bridge-diagonal-${i}`,point(x,10,206),point(x+12.5,18,206),'#89795e',.25,0);
    b.line(`rail-bridge-return-${i}`,point(x+12.5,18,206),point(x+25,10,206),'#89795e',.25,0);
  }
  b.line('rail-bridge-upper-chord',point(-35,18,206),point(190,18,206),'#817258',.3,0);
  for(const side of[-1,1]) {
    b.ground(`dust-apron-${side}`,side*47,8,16,28,'#b39a70');
    b.box(`bench-plank-${side}`,side*47,.6,3,6,.2,.9,'#8d7756');
    for(const dx of[-2,2])b.box(`bench-block-${side}-${dx}`,side*47+dx,.28,3,.7,.56,.8,'#8b8973');
    for(let i=0;i<3;i++) {
      b.box(`pallet-${side}-${i}`,side*49,.15+i*.25,11,2.5,.14,1.8,'#9e8860',1);
      b.box(`pallet-slat-${side}-${i}`,side*49+.4,.25+i*.25,11,.18,.08,1.8,'#b9a174',2);
    }
    b.cylinder(`oil-drum-${side}`,side*45,.65,10,.48,1.3,'#777a5b',1);
  }
  b.label('sandlot-painted-sign','NO GLASS ON THE FIELD',-43,2.3,-6,9,1.2,'#7b6548','#ddd0aa',1);
}

function schoolyard(b) {
  b.ground('campus-grounds',0,139,330,88,'#92967b',0,.028);
  b.ground('campus-front-walk',-20,101,88,4.5,'#c0b79c',0,.040);
  b.ground('campus-driveway',27,122,7,49,'#8a9183',0,.035);
  b.ground('campus-street',0,151,320,12,'#787f75',0,.035);
  for(const side of[-1,1])b.ground(`campus-side-grounds-${side}`,side*102,82,34,100,'#92967b',0,.028);
  for(let i=0;i<10;i++) {
    const x=-121+i*27;
    b.tree(`campus-tree-${i}`,x,163+i%2*5,5.5+i%2,i%2?1:0);
  }
  for(let i=0;i<7;i++)b.ground(`campus-crosswalk-${i}`,27,145+i*1.4,6,.65,'#c9c8af',1,.050);
  for(let i=0;i<9;i++)b.box(`campus-hedge-${i}`,-70+i*11,1.0,98,8.8,2,1.1,'#61794d',i%2?1:0);
  // Existing campus facade: entry stairs, masonry bands, mullions, clock.
  b.box('campus-stone-band',-21,6.45,104.82,73,.38,.18,'#c7b38d');
  b.box('campus-cornice',-21,12.7,104.78,74,.42,.25,'#d0bd98');
  for(let i=0;i<12;i++)for(const y of[4,9]) {
    const x=10-i*5.6;
    b.box(`campus-window-sill-${i}-${y}`,x,y-1.47,104.72,3,.15,.26,'#d3bd93',1);
    b.box(`campus-window-crossbar-${i}-${y}`,x,y,104.72,2.5,.085,.10,'#b2baaa',1);
    b.box(`campus-window-mullion-${i}-${y}`,x,y,104.71,.09,2.65,.10,'#b2baaa',2);
  }
  b.box('campus-entry-door',-21,1.5,102.42,3.8,3,.12,'#34585b');
  b.box('campus-entry-door-bar',-21,1.4,102.31,3.6,.10,.06,'#c2c4a8',1);
  b.box('campus-entry-transom',-21,4.05,102.43,5.6,.7,.16,'#78918a');
  b.label('campus-name','COMMONS ELEMENTARY',-21,11.2,104.64,29,1.3,'#a06c55','#f0dfb8');
  const clockX=-21,clockY=8,clockZ=104.65;
  b.polygon('campus-clock',Array.from({length:16},(_,i)=>point(clockX+Math.sin(i*Math.PI/8)*1.22,clockY+Math.cos(i*Math.PI/8)*1.22,clockZ)),'#e9dfbf');
  b.line('campus-clock-hour',point(clockX,clockY,clockZ-.04),point(clockX-.55,clockY+.35,clockZ-.04),'#39575a',.065,0);
  b.line('campus-clock-minute',point(clockX,clockY,clockZ-.06),point(clockX+.25,clockY+.95,clockZ-.06),'#39575a',.05,0);
  // The already-rendered asphalt court is outside the foul line. Painted lines
  // remain flat so no added object can obstruct a fielder or a runner.
  const x=63,z=45;
  b.ground('court-key-left',x,35.5,8,7,'#547f82',0,.056);
  b.ground('court-key-right',x,54.5,8,7,'#547f82',0,.056);
  const y=.072;
  for(const a of[-1,1]) {
    b.line(`court-sideline-${a}`,point(x+a*11,y,30),point(x+a*11,y,60),'#ded6b7',.055,0);
    b.line(`court-baseline-${a}`,point(x-11,y,z+a*15),point(x+11,y,z+a*15),'#ded6b7',.055,0);
    b.line(`court-key-line-${a}`,point(x-4,y,z+a*6.5),point(x+4,y,z+a*6.5),'#ded6b7',.045,1);
  }
  b.line('court-midline',point(x-11,y,z),point(x+11,y,z),'#ded6b7',.045,0);
  for(let i=0;i<18;i++) {
    const a=i*Math.PI/9,c=(i+1)*Math.PI/9;
    b.line(`court-circle-${i}`,point(x+Math.sin(a)*3.4,y,z+Math.cos(a)*3.4),point(x+Math.sin(c)*3.4,y,z+Math.cos(c)*3.4),'#ded6b7',.04,1);
  }
  // Mural and playground landmarks sit beside the existing swings.
  b.box('playground-mural-panel',-66,1.5,81,16,3,.15,'#cfb071');
  b.label('playground-mural-word','PLAY EVERY DAY',-66,2.1,80.89,13,1,'#cfb071','#355f63');
  for(let i=0;i<7;i++)b.box(`mural-color-${i}`,-72+i*2,.55,80.88,1.6,.6,.035,['#a8614f','#79996d','#6b8b9c'][i%3],1);
  b.ground('playground-soft-surface',-69,68,21,17,'#a28b65',0,.028);
  b.line('playground-monkeybar-top',point(-78,2.9,61),point(-78,2.9,73),'#c19a59',.12,0);
  for(const q of[61,73])for(const dx of[-1,1])b.line(`climber-upright-${q}-${dx}`,point(-78+dx,0,q),point(-78+dx,2.9,q),'#a26448',.1,0);
  for(let i=0;i<8;i++)b.line(`climber-rung-${i}`,point(-79,2.9,61+i*1.7),point(-77,2.9,61+i*1.7),'#c19a59',.065,1);
  for(const side of[-1,1]) {
    b.picnic(`school-picnic-${side}`,side*47,7,'#6f8e7a',0);
    b.box(`school-bin-${side}`,side*44,.65,12,.9,1.3,.9,'#537b73',1);
  }
  b.ground('hopscotch-patch',-48,16,9,11,'#899084',1,.026);
  for(let i=0;i<8;i++) {
    const xx=-48+(i>2&&i%3!==0?(i%2?-.7:.7):0),zz=12+i*.9;
    const corners=[point(xx-.6,.045,zz-.4),point(xx+.6,.045,zz-.4),point(xx+.6,.045,zz+.4),point(xx-.6,.045,zz+.4)];
    for(let j=0;j<4;j++)b.line(`hopscotch-${i}-${j}`,corners[j],corners[(j+1)%4],'#d9ca9d',.025,2);
  }
}

const BUILDERS = { fenway, wrigley, harbor, maple, sandlot, schoolyard };
function freezeDeep(value) {
  if(value && typeof value==='object' && !Object.isFrozen(value)) {
    for(const child of Object.values(value))freezeDeep(child);
    Object.freeze(value);
  }
  return value;
}
const MASTER = Object.freeze(Object.fromEntries(Object.keys(BUILDERS).map(id=>{
  const b=builder(id);dressCollisionBuildings(b);BUILDERS[id](b);
  return [id,freezeDeep({id,theme:THEMES[id],items:b.items})];
})));
const CACHE = new Map();

/** Identity landmarks persist at Performance; only fine detail is reduced. */
export function getParkScenery(parkId='harbor', quality='auto') {
  const id=resolveParkId(parkId),level=quality==='low'?0:quality==='high'?2:1,key=`${id}:${level}`;
  if(!CACHE.has(key))CACHE.set(key,freezeDeep({id,theme:THEMES[id],items:MASTER[id].items.filter(item=>item.detail<=level)}));
  return CACHE.get(key);
}

export const PARK_SCENERY_THEMES = THEMES;
