/**
 * Shared art direction for every park. Coordinates are simulation metres:
 * +x is first base; renderers mirror x exactly once. These are static visual
 * details, never game rules or RNG. Near-field facades dress existing buildings
 * and home-run collision volumes; large new silhouettes live in the distance.
 */
import { getWallSegments, resolveParkId } from './parks.mjs?v=0.16.0';
import { getExteriorProps } from './exterior-props.mjs?v=0.16.0';
import { SHEA_BOWL, sheaBowlPoint } from './stadium-bowl.mjs?v=0.16.0';

const point = (x, y, z) => ({ x, y, z });
const mix = (a, b, t) => a + (b - a) * t;
const THEMES = Object.freeze({
  fenway: 'Brick streets, green steel, and roof decks under the lights',
  wrigley: 'Ivy, neighborhood rooftops, pennants, and a classic red marquee',
  harbor: 'A working waterfront, harbor bridge, cranes, and ferry docks',
  maple: 'Porches, garden plots, a treehouse, and a backyard picnic',
  sandlot: 'Weathered rail cars, loading docks, a water tower, and a dusty lot',
  schoolyard: 'A brick campus, playground, court markings, and painted murals',
  shea: 'A broad circular bowl, four deep colored decks, and an open Queens outfield',
  yankee: 'White frieze, Monument Park, the elevated train and a short right-field porch',
  pnc: 'Golden bridge cables, a limestone riverwalk, and the Pittsburgh skyline',
  oracle: 'Brick arches, the bay and sailboats, a giant glove, and the Fan Lot bottle',
  cascade: 'Cedar decks, evergreen groves, open steel canopies, and a mountain-backed rail viaduct',
  mesa: 'Copper shade roofs, a sunburst scoreboard, sandstone terraces, and a desert garden',
  tidewater: 'Art-deco pavilions, a turquoise wave terrace, palms, and a sunlit marina',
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
  // Kenmore Square is beyond Lansdowne. The light box sits forward of the
  // distant skyline so its sign and lattice are legible from home plate.
  const sx=-98,sz=167;
  b.box('kenmore-brick',sx,10,sz,38,20,24,'#9c6550');
  b.box('kenmore-trim',sx,20,sz,39,1.1,25,'#bf9974');
  for(let row=0;row<3;row++)for(let window=0;window<8;window++)
    b.box(`kenmore-window-${row}-${window}`,sx-15+window*4.3,5+row*5,sz-12.1,2.25,2.75,.12,
      (row+window*3)%5<2?'#ffc982':'#30484c',1);
  b.box('rooftop-sign-frame',sx,37,sz,21,21,.8,'#324d4f');
  b.box('rooftop-sign-lightbox',sx,37,sz-.5,20,20,.3,'#fff9e5');
  const top=point(sx,46,sz-.85),left=point(sx-8.6,32.7,sz-.85),right=point(sx+8.6,32.7,sz-.85),mid=point(sx,37,sz-.85);
  b.polygon('kenmore-east',[top,right,mid],'#f74325');
  b.polygon('kenmore-west',[top,mid,left],'#e2251a');
  b.polygon('kenmore-base',[left,mid,right],'#9e251e');
  b.label('rooftop-sign','C I T G O',sx,30,sz-1.6,19,5,'#fff9e5','#0c4279');
  for(const side of[-1,1]) {
    b.line(`rooftop-sign-support-${side}`,point(sx+side*8,20,sz),point(sx+side*8,27,sz),'#52716a',.34,0);
    b.line(`rooftop-sign-girder-${side}`,point(sx+side*8,20,sz),point(sx-side*8,27,sz),'#52716a',.2,0);
  }

  // Exposed steel towers with two angled braces and individual lamp banks.
  for(const [i,[x,z,y]] of [[-83,94,36],[-37,126,37],[72,124,37]].entries()) {
    const name=`light-tower-${i}`,p=(dx,h,dz=0)=>point(x+dx,h,z+dz);
    for(const side of[-1,1]) {
      b.line(`${name}-leg-${side}`,p(side*4,0),p(side*2,y-3),'#608b7e',.32,0);
      b.line(`${name}-stay-${side}`,p(side*2,y-10),p(side*8,y-2.8),'#55816f',.23,0);
      for(let row=0;row<5;row++){
        const radius=3.5-row*.3,h=y-27+5*row;
        b.line(`${name}-truss-${side}-${row}`,p(side*radius,h),p(side*(.3-radius),h+5),'#678b79',.16,1);
        if(side===1)b.line(`${name}-bar-${row}`,p(-radius,h),p(radius,h),'#759582',.17,0);
      }
    }
    // Individual bezels also keep the compatibility painter from sorting
    // a single wide backing over the side lamps on an oblique camera.
    for(let bank=0;bank<3;bank++) {
      const cx=x+(bank-1)*5.65;
      b.box(`${name}-back-${bank}`,cx,y,z,5.65,6,1,'#376252');
      b.box(`${name}-light-${bank}`,cx,y,z-.65,5.15,5,.25,'#fff9e2');
      for(let row=1;row<4;row++){
        const delta=(row-2)*1.3;
        b.box(`${name}-shade-${bank}-${row}`,cx,y+delta,z-.92,5.3,.22,.14,'#547162',1);
        b.box(`${name}-grid-${bank}-${row}`,cx+delta,y,z-.94,.2,5,.12,'#547162',1);
      }
    }
    b.box(`${name}-walk`,x,y-3.25,z,19,.5,2.7,'#578777');
    b.railing(`${name}-rail`,x,y-3,z-1.4,19,'#8ca899',2);
  }

  // The outfield angles sharply into the triangle, then runs down to Pesky's
  // Pole. Continue the bleachers behind that bend in separate structural bays.
  const bays=[[-20,135,11],[-8,138,12],[13,144,12],[34,140,11],[56,124,8],[69,107,8],[82,86,8]];
  // Derive each corner once so neighboring tiers share both front and back.
  const corners=bays.map(([x,z,h],i)=>{
    const [x0,z0]=bays[Math.max(0,i-1)],[x1,z1]=bays[Math.min(i+1,bays.length-1)];
    const scale=8/Math.hypot(x1-x0,z1-z0);
    return point(x+(z0-z1)*scale,h+4.4,z+(x1-x0)*scale);
  });
  for(let i=0;i<bays.length-1;i++){
    const [x,z,h]=bays[i],[x1,z1,h1]=bays[i+1],a=corners[i],q=corners[i+1];
    const seat=(t,row)=>point(mix(mix(x,x1,t),mix(a.x,q.x,t),row/8),mix(h,h1,t)+row*.55,mix(mix(z,z1,t),mix(a.z,q.z,t),row/8));
    b.polygon(`upper-bleachers-${i}`,[seat(0,0),seat(1,0),seat(1,8),seat(0,8)],i===1?'#173729':'#47736a');
    b.polygon(`upper-fascia-${i}`,[point(x,3,z),point(x1,3,z1),seat(1,0),seat(0,0)],'#265641');
    b.line(`upper-rail-${i}`,seat(0,8),seat(1,8),'#aec4b5',.18,0);
    if (i===1) continue; // One unbroken, quiet green batter's eye.
    for(let row=0;row<8;row++) {
      const a=seat(0,row),q=seat(1,row);
      a.y+=.19;q.y+=.19;
      b.line(`bleacher-row-${i}-${row}`,a,q,row%2?'#759083':'#274a3a',.17,1);
    }
    for(const aisle of[.06,.94])b.line(`bleacher-aisle-${i}-${aisle}`,seat(aisle,0),seat(aisle,8),'#bfad8e',.27,1);
  }
  // Keep the right-center video screen clear. Both renderers place their
  // live panel on this permanent, collidable backing.
  b.box('right-center-board',38,23.5,148,36,12,1,'#245542');
  b.box('right-center-board-cap',38,29.7,148,37,.55,1.5,'#528473');
  b.box('right-center-board-fascia',38,17.1,148,37,1.2,2,'#154232');
  for(const side of[-1,1]){
    b.box(`video-support-${side}`,38+side*15,8.75,148,1,17.5,1.5,'#32564d');
    b.line(`video-brace-${side}`,point(38+side*15,9.5,148),point(38,17.5,148),'#32564d',.27,1);
  }
  for(let i=0;i<6;i++) {
    if(i===3)continue;
    b.poleFlag(`pennant-${i}`,-14+i*5.5,144,22+i%2*2,['#e1dac4','#ba3c36','#51789e'][i%3],3.6);
  }
  b.cylinder('center-flagpole',2.5,15,144,.11,30,'#cfceaf');
  // Keep the stripes on the same slightly pitched plane as the canton.
  const flag=(t,v)=>point(2.5+6*t,29.8-.3*t-3.25*v,144+.65*t);
  for(let row=0;row<13;row++){
    const t=row<7?.4:0,a=row/13,q=(row+1)/13;
    b.polygon(`flag-stripe-${row}`,[flag(t,a),flag(1,a),flag(1,q),flag(t,q)],row%2?'#fff3df':'#cc312b');
  }
  b.polygon('flag-canton',[flag(0,0),flag(.4,0),flag(.4,7/13),flag(0,7/13)],'#284779');
  for(let row=0;row<9;row++)for(let column=0;column<6-row%2;column++){
    const u=(column+.5+.5*(row%2))/15,v=(row+.5)*7/117;
    const diamond=[flag(u-.012,v),flag(u,v-.023),flag(u+.012,v),flag(u,v+.023)];
    for(const p of diamond)p.z-=.05;
    b.polygon(`flag-star-${row}-${column}`,diamond,'#fff3df',1);
  }
  // The projecting canopy and red seats sit atop the right-field grandstand.
  const roof=(t,y,d=0)=>point(83-9*t+d,y,83-48*t);
  b.polygon('right-field-pavilion',[roof(0,10),roof(1,10),roof(1,10,12),roof(0,10,12)],'#506f5f');
  b.polygon('right-field-rake',[roof(0,10),roof(1,10),roof(1,15.4,9),roof(0,15.4,9)],'#733e34');
  b.polygon('right-field-fascia',[roof(0,8.65),roof(1,8.65),roof(1,10),roof(0,10)],'#1f503c');
  b.polygon('right-field-rear',[roof(0,10,12),roof(1,10,12),roof(1,18,12),roof(0,18,12)],'#305743');
  b.line('right-field-railing',roof(0,11,-.2),roof(1,11,-.2),'#b3c0a1',.11,0);
  b.polygon('right-field-canopy',[roof(0,19,-2),roof(1,19,-2),roof(1,21,12),roof(0,21,12)],'#385852');
  b.polygon('right-field-canopy-edge',[roof(0,19,-2),roof(1,19,-2),roof(1,18,-2),roof(0,18,-2)],'#d9ceae');
  for(let i=0;i<=6;i++){
    b.line(`pavilion-column-${i}`,roof(i/6,.1),roof(i/6,19),'#4b7e6b',.29,0);
    b.line(`pavilion-brace-${i}`,roof(i/6,13),roof(i/6,21,12),'#53856e',.2,1);
    b.line(`pavilion-rafter-${i}`,roof(i/6,18.6,-2),roof(i/6,20.6,12),'#90a896',.2,1);
  }
  for(let row=0;row<8;row++)b.line(`pavilion-seats-${row}`,roof(0,10.5+row*.6,row+1),roof(1,10.5+row*.6,row+1),'#ab5747',.38,1);

  // Streets run outside the stadium. Keep vendors behind the stands.
  b.ground('outfield-street',0,183,380,76,'#4c5759',0,.02);
  b.ground('cross-street',0,159,370,9,'#707073',0,.025);
  for(let i=0;i<30;i++)b.ground(`lane-mark-${i}`,-165+i*11,159,4,.22,'#bdb18c',1,.03);
  for(const side of[-1,1]) {
    b.ground(`brick-concourse-${side}`,side*134,82,98,163,'#595255',0,.02);
    b.box(`concourse-stall-${side}`,side*94,1.6,15,9,3.2,3,'#784b3c');
    b.box(`concourse-canopy-${side}`,side*94,3.35,14,10,.25,5,'#1c4d3b');
    b.label(`concourse-name-${side}`,side<0?'PEANUTS & POPCORN':'TICKETS',side*94,2.55,13.35,7.8,.8,'#1c4d3b');
    for(let i=0;i<4;i++)b.cylinder(`concourse-bollard-${side}-${i}`,side*87,.65,6+i*5,.13,1.3,'#92856e',1);
    for(let i=0;i<5;i++){
      const x=side*(114+(i%3)*6),z=39+i*24,h=12+(i*7)%12;
      b.box(`factory-${side}-${i}`,x,h/2,z,25,h,22,i%2?'#865a49':'#a0705c');
      b.box(`factory-roof-${side}-${i}`,x,h,z,26,.6,23,'#4b5b57');
      for(let row=0;row<3;row++)b.box(`factory-strip-${side}-${i}-${row}`,x-side*12.6,h-2-row*4,z,.16,1.35,18,'#d9b975',1);
    }
  }
  const lettering=at(.32,8.2,-.16);
  b.label('monster-lettering','GREEN MONSTER',lettering.x,lettering.y,lettering.z,19,2,'#235647','#e1dfbc',0,-Math.atan2(wall.b.z-wall.a.z,wall.b.x-wall.a.x));
}

function wrigley(b) {
  // Residential streets and a continuous low-rise block ground the rooftops.
  // Keep the skyline a neighborhood, with generous gaps around the scoreboard.
  b.ground('rooftop-neighborhood-lawn',0,173,330,90,'#8f9476',0,.023);
  b.ground('rooftop-street',0,154,310,11,'#6b7169',0,.030);
  for(const dz of[-6.2,6.2])b.ground(`rooftop-sidewalk-${dz}`,0,154+dz,310,1.4,'#b7ad92',0,.035);
  for(let i=0;i<15;i++)b.ground(`rooftop-street-dash-${i}`,-142+i*20,154,7,.15,'#c7b996',1,.045);
  for(const side of[-1,1])for(let i=0;i<4;i++) {
    const x=side*(35+i*22),z=176-i%2*3,h=15+(i*5)%8,brick=i%2?'#9b7157':'#a58261';
    b.box(`residential-block-${side}-${i}`,x,h/2,z,18,h,17,brick);
    b.box(`residential-cornice-${side}-${i}`,x,h+.25,z,19,.5,18,'#bfa98a');
    b.box(`residential-parapet-${side}-${i}`,x,h+.8,z-8.5,19,1.1,.45,'#8b775d');
    for(let row=0;row<3;row++)for(const dx of[-6,-2,2,6])b.box(`residential-window-${side}-${i}-${row}-${dx}`,x+dx,h-3-row*4,z-8.6,1.6,2.6,.12,'#3d5c60',row?2:1);
    for(let row=0;row<3;row++)b.box(`residential-roof-seat-${side}-${i}-${row}`,x,h+1.3+row*.8,z+row*1.4,14,.3,.8,'#5f776a',0);
    b.polygon(`residential-seat-rake-${side}-${i}`,[point(x-7,h+.5,z-1.2),point(x+7,h+.5,z-1.2),
      point(x+7,h+3.6,z+4.3),point(x-7,h+3.6,z+4.3)],'#3d534c');
    b.railing(`residential-roof-rail-${side}-${i}`,x,h+3.1,z+5,17,'#527166',2);
    b.line(`residential-roof-cap-${side}-${i}`,point(x-8.5,h+4,z+5),point(x+8.5,h+4,z+5),'#658373',.16,0);
    if(i===1)b.label(`rooftop-address-${side}`,side<0?'WAVELAND AVE':'SHEFFIELD AVE',x,h-2.8,z-8.85,16,2.8,side<0?'#245481':'#aa3831');
    if(i%2===0)b.poleFlag(`residential-flag-${side}-${i}`,x+6,z+5,h+7,side<0?'#bd5745':'#486b8c',3,1);
  }
  // The existing rooftop buildings keep their original mass. Cornices, window
  // bays, rooftop rails, and terrace access make them read as a neighborhood.
  for(const side of[-1,1])for(let i=0;i<5;i++) {
    const x=side*(42+i*12),z=125-i*8,h=8+i%3*1.3;
    b.box(`rooftop-cornice-${side}-${i}`,x,h-.35,z-6.1,10.5,.42,.30,'#c0a488');
    b.box(`rooftop-belt-${side}-${i}`,x,3.3,z-6.1,10,.15,.13,'#a98a6b',1);
    b.railing(`rooftop-rail-${side}-${i}`,x,h+.55,z-5.5,10,'#52665a',2);
    for(const d of[-4,4]){
      b.line(`rooftop-raker-${side}-${i}-${d}`,point(x+d,h+.5,z-.3),point(x+d,h+4.1,z+5.6),'#394e4d',.14,0);
      b.line(`rooftop-girder-${side}-${i}-${d}`,point(x+d,h+.5,z+5.6),point(x+d,h+4.2,z+5.6),'#394e4d',.16,0);
    }
    for(let row=0;row<3;row++)b.box(`rooftop-upper-seat-${side}-${i}-${row}`,x,h+2.6+row*.8,z+3+row*1.2,8.7,.26,.75,'#688174',i%2?1:0);
    b.railing(`rooftop-upper-rail-${side}-${i}`,x,h+4.3,z+5.45,10,'#5d7969',i%2?2:1);
    for(const dx of[-3,0,3]) {
      b.box(`rooftop-sill-${side}-${i}-${dx}`,x+dx,h-3.05,z-6.2,1.55,.12,.22,'#c2aa89',1);
      b.box(`rooftop-window-mullion-${side}-${i}-${dx}`,x+dx,h-2.1,z-6.16,.055,1.65,.055,'#a6a48d',2);
    }
    if(i%2===0) {
      b.box(`rooftop-door-${side}-${i}`,x-3,h+1.2,z+4,1.3,2.2,1.2,'#646d5c',1);
      b.poleFlag(`rooftop-pennant-${side}-${i}`,x-side*4,z+4,h+8,side<0?'#294f78':'#bb4e40',2.5,1);
    }
  }
  // Clock and finials frame the existing live manual scoreboard; its score
  // face remains uncovered and controlled by the normal scoreboard renderer.
  b.box('manual-board-header-backing',0,20.4,122,30,3.6,.85,'#39664f');
  b.box('manual-board-crown',0,22.95,122,18,1.5,.85,'#39664f');
  b.box('manual-board-crown-step',0,24.5,122,9,1.6,.85,'#39664f');
  b.label('manual-board-header','WRIGLEY FIELD',0,20.7,121.35,23,2.35,'#39664f');
  b.poleFlag('manual-board-win-flag',0,123,36,'#fdf5d9',4.3);
  // The wide sign typeface compresses single letters. Stitch the W into the
  // pennant itself to retain its silhouette at handheld sizes.
  const stitches=[[1.1,35.45],[1.58,34.32],[2.12,35.25],[2.68,34.3],[3.17,35.39]];
  for(let i=0;i<4;i++)b.line(`win-flag-letter-${i}`,point(...stitches[i],122.6),point(...stitches[i+1],122.6),'#173975',.15,0);
  const clock=(radius,angle,z)=>point(Math.sin(angle)*radius,24.5+Math.cos(angle)*radius,z);
  const disc=(radius,z)=>Array.from({length:24},(_,i)=>clock(radius,i*Math.PI/12,z));
  b.polygon('scoreboard-clock-rim',disc(2.7,121.2),'#dfcd9c');
  b.polygon('scoreboard-clock-face',disc(2.35,121.04),'#225446');
  b.line('scoreboard-clock-hour',clock(0,0,120.55),clock(1.15,-.96,120.55),'#fff2d6',.15,0);
  b.line('scoreboard-clock-minute',clock(0,0,120.55),clock(1.72,Math.PI/3,120.55),'#fff2d6',.11,0);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    b.line(`clock-tick-${i}`,clock(i%3?1.88:1.65,a,120.4),clock(2.19,a,120.4),'#fff0d4',i%3?.07:.11,1);
  }
  // Team-colored pennants rigged to each side of the clock tower.
  for(const side of[-1,1]) {
    b.box(`scoreboard-column-${side}`,side*15.5,12,122,.32,14.5,.6,'#b7b29a');
    b.poleFlag(`scoreboard-pennant-${side}`,side*15.5,123,28,side<0?'#c33733':'#2e5a93',3.1);
    b.line(`scoreboard-halyard-${side}`,point(side*15.5,26,122),point(0,33.5,122),'#d5d3bc',.09,0);
    for(let i=0;i<6;i++){
      const x=side*(1.7+i*2.4),y=33.5-Math.abs(x)*7.5/15.5;
      b.polygon(`standing-flag-${side}-${i}`,[point(x,y-1.88,122),point(x-side*.9,y-2.45,122),
        point(x-side*.9,y+.44,122),point(x+side*.9,y-.44,122),point(x+side*.9,y-2.6,122)],
        ['#d93428','#f9f2d4','#4073ad','#d5b455','#892d24','#efecd6'][side===1?i:5-i]);
    }
    // The masonry and light steel above the line stands frame the rooftops.
    const x=side*82,z=106;
    for(const d of[-1,1]){
      b.line(`light-frame-${side}-${d}`,point(x+d*3,0,z),point(x+d*1.4,31,z),'#829e9d',.32,0);
      b.line(`light-outrigger-${side}-${d}`,point(x+d*1.7,23,z),point(x+d*7,29,z),'#719491',.24,0);
      for(let i=0;i<4;i++){
        const r=2.6-i*.3;
        b.line(`light-truss-${side}-${d}-${i}`,point(x+d*r,11+i*4.5,z),point(x-d*(r-.3),15.5+i*4.5,z),'#809e96',.13,1);
      }
    }
    b.box(`light-bank-${side}`,x,31,z,15,5,.85,'#537568');
    for(let i=0;i<8;i++)for(let row=0;row<2;row++)
      b.box(`lamp-${side}-${row}-${i}`,x+(i-3.5)*1.74,30+row*2,z-.56,1.35,1.55,.16,'#d8dccf',1);
    b.ground(`wrigleyville-${side}`,side*138,77,82,130,'#a5957f',0,.021);
    b.ground(`side-street-${side}`,side*109,82,11,130,'#797b74',0,.023);
    for(let i=0;i<4;i++){
      const y=14+i%3*2;
      b.box(`side-houses-${side}-${i}`,side*126,y/2,60+i*22,19,y,19,i%2?'#9f5c3e':'#af8967');
      b.box(`side-roof-${side}-${i}`,side*126,y,60+i*22,20,.7,20,'#4d655e');
      for(let row=0;row<3;row++)b.box(`side-window-${side}-${i}-${row}`,side*116.4,y-3-row*4,60+i*22,.15,2,14,'#36535b',1);
    }
  }
  for (const [index,wall] of getWallSegments('wrigley').entries()) {
    const edge=(t,h,offset)=>point(mix(wall.a.x,wall.b.x,t)+wall.normal.x*offset,h,mix(wall.a.z,wall.b.z,t)+wall.normal.z*offset);
    b.polygon(`bleacher-brick-${index}`,[edge(0,3.5,.35),edge(1,3.5,.35),edge(1,3.95,.35),edge(0,3.95,.35)],'#a55e3c');
    b.polygon(`bleacher-coping-${index}`,[edge(0,3.95,.35),edge(1,3.95,.35),edge(1,3.95,1.1),edge(0,3.95,1.1)],'#c2b89d');
    b.line(`bleacher-rail-${index}`,edge(0,4.78,.9),edge(1,4.78,.9),'#39675a',.08,0);
    for(let post=0;post<=12;post++)b.line(`bleacher-post-${index}-${post}`,edge(post/12,3.95,.9),edge(post/12,4.8,.9),'#496d60',.065,1);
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

function shea(b) {
  b.ground('queens-parking',0,210,350,116,'#777f7f',0,.020);
  b.ground('outfield-concourse',0,150,240,12,'#adb09d',0,.025);
  for(let i=0;i<16;i++)b.ground(`parking-stripe-${i}`,-147+i*19,180,10,.20,'#d0ccad',1,.030);
  // The bowl has its own center forward of home. All decks share concentric
  // circular arcs, rather than shrinking toward a second tiny circle at home.
  // Broad orange field boxes and the steep red upper tier carry the silhouette.
  const at=sheaBowlPoint,count=SHEA_BOWL.sections,upper=SHEA_BOWL.levels.at(-1);
  const lower=SHEA_BOWL.levels[0];
  const apronRadius=a=>Math.max(68,(SHEA_BOWL.centerZ+1.5)/(Math.abs(Math.sin(a))-Math.cos(a)));
  for(let section=0;section<count;section++){
    const span=Math.PI*2-lower.startAngle*2,a=lower.startAngle+section/count*span,c=lower.startAngle+(section+1)/count*span;
    b.polygon(`bowl-foul-apron-${section}`,[at(a,apronRadius(a),.04),at(c,apronRadius(c),.04),at(c,lower.innerRadius,.04),at(a,lower.innerRadius,.04)],'#ac9074',0,true);
  }
  for(const [level,d] of SHEA_BOWL.levels.entries())for(let section=0;section<count;section++){
    const span=Math.PI*2-d.startAngle*2,a=d.startAngle+section/count*span,c=d.startAngle+(section+1)/count*span;
    const p=at(a,d.innerRadius,d.frontY),q=at(c,d.innerRadius,d.frontY),r=at(c,d.outerRadius,d.backY),s=at(a,d.outerRadius,d.backY);
    b.polygon(`horseshoe-deck-${section}-${level}`,[p,q,r,s],d.color);
    b.polygon(`horseshoe-fascia-${section}-${level}`,[at(a,d.innerRadius,d.frontY-1.65),at(c,d.innerRadius,d.frontY-1.65),q,p],'#2f6d9c');
    if(level>0&&(section<4||section>=count-4))b.polygon(`bowl-underside-${section}-${level}`,[at(a,d.innerRadius,d.frontY-1.68),at(c,d.innerRadius,d.frontY-1.68),at(c,d.outerRadius,d.frontY-1.1),at(a,d.outerRadius,d.frontY-1.1)],'#263c43');
    if(level===3)b.line(`horseshoe-rail-${section}-${level}`,at(a,d.innerRadius,d.frontY+.65),at(c,d.innerRadius,d.frontY+.65),'#c4c6b5',.065,1);
    {
      const radius=mix(d.innerRadius,d.outerRadius,.5),height=mix(d.frontY,d.backY,.5)+.12;
      b.line(`horseshoe-seat-row-${section}-${level}`,at(a+.002,radius,height),at(c-.002,radius,height),level===3?'#9b4037':level===0?'#b86323':'#284f57',.16,2);
    }
    if(section%4===0)b.line(`bowl-aisle-${section}-${level}`,at(a+.009,d.innerRadius+.2,d.frontY+.04),at(a+.009,d.outerRadius-.3,d.backY+.04),'#b8b7a7',.35,2);
    if(section%2===0){
      const mid=(a+c)/2;
      const radius=mix(d.innerRadius,d.outerRadius,.6);
      const y=mix(d.frontY,d.backY,.6);
      b.polygon(`entry-${section}-${level}`,[at(mid-.019,radius,y),at(mid+.019,radius,y),at(mid+.019,radius,y+1.6),at(mid-.019,radius,y+1.6)],'#142f48',2);
    }
    if(section===0||section===count-1){
      const edge=section===0?a:c;
      b.polygon(`bowl-end-cap-${section}-${level}`,[at(edge,d.innerRadius,d.frontY-1.65),at(edge,d.outerRadius,d.frontY-1.1),at(edge,d.outerRadius,d.backY),at(edge,d.innerRadius,d.frontY)],'#9ca99f');
    }
  }
  for(let section=0;section<count;section++){
    const span=Math.PI*2-upper.startAngle*2,a=upper.startAngle+section/count*span,c=upper.startAngle+(section+1)/count*span,middle=(a+c)/2;
    b.polygon(`bowl-outer-shell-${section}`,[at(a,132.4,0),at(c,132.4,0),at(c,132.4,49.7),at(a,132.4,49.7)],section%4?'#33749d':'#a2aea7');
    b.polygon(`bowl-rim-${section}`,[at(a,129.5,49.8),at(c,129.5,49.8),at(c,135,49.8),at(a,135,49.8)],'#c5c9ba');
    if(section%2===0)b.line(`bowl-concrete-rib-${section}`,at(a,132.7,.2),at(a,132.7,49.7),'#b6c0b4',.22,2);
    if(section%4===0){
      const p=at(middle,133,52);
      b.line(`rim-lamp-post-${section}`,at(middle,133,49.8),at(middle,133,53.4),'#84958d',.23,0);
      b.box(`rim-lamp-bank-${section}`,p.x,p.y,p.z,6.2,2.3,.8,'#d1d2bd',0,middle);
      for(let lamp=0;lamp<4;lamp++){
        const lampPoint=at(middle+(lamp-1.5)*.011,132.55,52);
        b.box(`rim-lamp-${section}-${lamp}`,lampPoint.x,lampPoint.y,lampPoint.z,1.15,1.5,.15,'#fff0c0',2,middle);
      }
    }
  }
  // Open ends of the four tiers expose concrete switchback ramps and
  // the paired service towers. Keep the gap over the outfield wall clear.
  for(const sign of [-1,1]){
    const x=sign*85;
    const atEnd=(level,offset,y)=>at(sign*SHEA_BOWL.levels[level].startAngle,SHEA_BOWL.levels[level].innerRadius+offset,y);
    // Solid service bays support the projecting tiers at the open end.
    for(let tier=1;tier<=3;tier++){
      const top=SHEA_BOWL.levels[tier].frontY-1.58;
      b.polygon('service-bay-'+sign+'-'+tier,[
        atEnd(tier-1,2,0),atEnd(tier,3,0),atEnd(tier,3,top),atEnd(tier-1,2,top)
      ],tier===1?'#235182':'#244a6a');
      b.line('service-pillar-'+sign+'-'+tier,atEnd(tier,2.8,0),atEnd(tier,2.8,top),'#bcc2bb',.53,0);
    }
    b.box('service-tower-'+sign,x,16,112,8,32,11,'#a9b2b4');
    b.box('end-trim-'+sign,x,15,106,7.8,30,.45,'#165790');
    for(let i=0;i<5;i++){
      const base=2+i*5;
      b.line(`ramp-${sign}-${i}`,point(x-sign*5,base,98),point(x+sign*5,base+2.5,98),'#acbcc1',.55);
      b.line(`ramp-return-${sign}-${i}`,point(x+sign*5,base+2.5,98),point(x-sign*5,base+5,98),'#c6cdc9',.55);
    }
    const a=point(sign*72.9,0,72.7),q=point(sign*75,0,65.2);
    b.polygon('corner-wall-'+sign,[a,q,{...q,y:2.4},{...a,y:2.4}],'#215997');
  }
  // Flushing Meadows beyond the left-center bleachers. A broken tree line
  // separates the blue wall, bullpen and airport from the horizon.
  for(let i=0;i<21;i++){
    const x=-108+10.5*i;
    b.sphere('queens-canopy-'+i,x,3+i*7%4,164+i*5%9,6+i%3,['#406944','#3f6347','#577c4d'][i%3],0);
  }
  b.box('picnic-terrace',-46,6.4,142,41,.38,6,'#285995');
  for(const x of [-64,-55,-46,-37,-28])b.box('picnic-post-'+x,x,4.8,140,.28,3.2,.32,'#376389');
  b.box('clubhouse-shadow',-46,5.2,145,41,2.4,.28,'#163f59');
  b.box('pennant-rail',-64,4,113,17,.45,.45,'#eef0de');
  b.label('pennant-years','1969    WORLD CHAMPIONS    1986',-64,5.7,112.85,17,3.1,'#154f95','#f5ecdc');
  for(const x of [-72,-56])b.box('pennant-upright-'+x,x,3.5,113,.36,7,.36,'#295a7f');
  const board=getExteriorProps('shea').find(p=>p.kind==='scoreboard');
  b.box('scoreboard-orange-crown',board.x,board.y+board.height/2-.15,board.z-.67,board.width+.5,.42,.15,'#d68b42');
  b.label('shea-name','SHEA STADIUM',board.x,board.y+board.height/2+1.1,board.z-.7,28,1.5,'#285985','#f2dec4');
  for(const skyline of getExteriorProps('shea').filter(p=>p.kind==='skyline')){
    const front=skyline.z-skyline.depth/2-.04;
    b.line(`${skyline.id}-neon-left`,point(skyline.x-skyline.width/2+.2,skyline.y-skyline.height/2,front),
      point(skyline.x-skyline.width/2+.2,skyline.y+skyline.height/2-.2,front),'#e4b66d',.06,1);
    b.line(`${skyline.id}-neon-roof`,point(skyline.x-skyline.width/2+.2,skyline.y+skyline.height/2-.2,front),
      point(skyline.x+skyline.width/2-.2,skyline.y+skyline.height/2-.2,front),'#d9a961',.06,1);
  }
  b.label('apple-hat-lettering','HOME RUN',12,1.7,132.76,5.5,1.2,'#283a40','#f1e4bd');
  b.line('apple-stem',point(12,7.35,136),point(12.25,8.1,136),'#715840',.13,0);
  b.polygon('apple-leaf',[point(12.1,7.8,136),point(13.8,8.3,136.1),point(13.2,7.5,136.15)],'#6b9251');
  b.label('left-field-banner','SHEA',-89,28.7,105,7.7,3.6,'#16437b','#ffdb9e');
  b.label('right-field-banner','QUEENS',89,28.7,105,7.7,3.6,'#16437b','#ffdb9e');
  b.label('queens-sign','WELCOME TO QUEENS',-46,6.7,138.80,31,1.8,'#285c98','#edddbf');
  for(const [index,x] of[-42,-29,-16,0,22].entries())b.poleFlag(`outfield-flag-${index}`,x,153,14+index%2*2,index%2?'#dfd8bb':'#3976a7',3.4,0);
  b.ground('left-bullpen',-33,134,18,8,'#ae946d',0,.027);
  for(let i=0;i<6;i++)b.line(`bullpen-fence-post-${i}`,point(-43+i*4,0,139),point(-43+i*4,2.2,139),'#728878',.075,1);
  b.line('bullpen-fence-top',point(-43,2.2,139),point(-23,2.2,139),'#9ca994',.055,0);
  b.box('bullpen-bench',-33,.55,137,12,.2,.6,'#647b78',1);
  // Quiet airport context: one aircraft silhouette and a distant terminal,
  // rather than moving scenery or a new per-frame animation workload.
  b.box('airport-terminal',-94,7,263,80,14,22,'#899c9e');
  b.box('airport-glass',-94,8,251.85,73,6,.15,'#506f81',1);
  b.box('airport-control-tower',-141,19,264,4,38,4,'#acb5ae');
  b.box('airport-control-cab',-141,38,264,10,5,8,'#5f7d89');
  b.polygon('queens-airplane-wings',[point(-65,58,239),point(-49,58,233),point(-62,58,245),point(-81,58,244)],'#d5d7c8');
  b.line('queens-airplane-body',point(-67,57.9,231),point(-62,57.9,252),'#d9ddcf',.60,0);
  b.polygon('queens-airplane-tail',[point(-63,58,247),point(-63,63,251),point(-61.5,58,251)],'#557da1');
  for(let i=0;i<8;i++){
    const x=-133+i*35,z=174+i%2*17,color=['#b9b69f','#596c7c','#9e6955','#dad2b6'][i%4];
    b.box(`parking-car-${i}`,x,.75,z,4.6,1.5,2.2,color,1);
    b.box(`parking-car-roof-${i}`,x,1.65,z,2.4,.7,1.9,'#526c74',2);
  }
}

// The section ends track the foul lines and stop above the two bullpens.
// A continuous white frieze hangs 41 m above field level. Its inset arches
// and seating strips are batched geometry, kept independent of the live board.
const bronxFlank=[[50,119],[65,102],[77,82],[84,65],[86,45],[85,24],[79,5],[70,-12],[58,-25],[44,-33],[29,-40],[14,-43],[0,-44]];
const bronxEdge=[...bronxFlank,...bronxFlank.slice(0,-1).reverse().map(([x,z])=>[-x,z])];
const bronxBays=bronxEdge.slice(1).map(([X,Z],i)=>{
  const [x,z]=bronxEdge[i];
  const near=Math.hypot(x,z),far=Math.hypot(X,Z);
  const at=(u,offset,y)=>point(
    (1-u)*x*(1+offset/near)+u*X*(1+offset/far),y,
    (1-u)*z*(1+offset/near)+u*Z*(1+offset/far));
  return {at,count:Math.round(Math.hypot(X-x,Z-z)/4.2)};
});

// Reuse the exact deck profile in the two pictures. Keep the center stair
// and sightline clear even as the renderer varies attendance by quality.
export function yankeeSpectator(index) {
  const bay=bronxBays[index*7%bronxBays.length],upper=Math.floor(index/bronxBays.length)%3!==1;
  const u=.035+(index*.41421356237%1)*.83,seat=u<.45?u:u+.1;
  const n=upper?17:7,row=(Math.floor((index*.61803398875%1)*n)+.5)/n;
  const p=upper?bay.at(seat,5+22*row,21.85+14.6*row):bay.at(seat,7.6*row,11.95+4.1*row);
  return {...p,angle:Math.atan2(p.x,p.z)};
}

function bronxGrandstand(b){
  for(const [i,{at,count}] of bronxBays.entries()){
    const strip=(id,front,y,rear,h,color,detail=0)=>
      b.polygon(id+'-'+i,[at(0,front,y),at(1,front,y),at(1,rear,h),at(0,rear,h)],color,detail);
    strip('loge-fascia',0,8,0,11.5,'#162b47');
    strip('loge-deck',0,11.5,13,18.5,'#284567');
    strip('suite-glass',8,15.8,8,21,'#0a233b');
    strip('upper-fascia',5,19.5,5,21.4,'#e6e9e7');
    strip('upper-deck',5,21.4,27,36,'#223f64');
    strip('upper-shell',27,0,27,40,'#8b939d');
    strip('roof',8,40.5,27,40,'#cbd2da');
    // One convex arch per bay. The inset is a contrasting face, so the two
    // backends preserve the negative space without alpha masking or textures.
    for(let j=0;j<count;j++){
      const u=j/count,v=(j+1)/count;
      b.polygon('frieze-'+i+(j?'-'+j:''),[at(u,8,36.4),at(v,8,36.4),at(v,8,41),at(u,8,41)],'#fffdf3');
      const arch=(t,h)=>at((j+t)/count,7.78,h);
      b.polygon('frieze-arch-'+i+'-'+j,[
        arch(.15,36.68),arch(.15,39),arch(.23,39.89),arch(.5,40.45),
        arch(.77,39.89),arch(.85,39),arch(.85,36.68),
      ],'#31485d');
    }
    strip('loge-ribbon',-.08,10, -.08,11.12,i%3?'#457bb0':'#b93843',2);
    strip('suite-trim',7.93,18.15,7.93,18.69,'#c6d3e1',2);
    strip('upper-aisle',15.5,28.48,16.6,29.21,'#788b9b',2);
    b.line('upper-steps-'+i,at(.5,5,21.52),at(.5,27,36.12),'#99a7ad',.44,i>4&&i<19?2:1);
    b.line('loge-steps-'+i,at(.5,0,11.62),at(.5,8,16),'#99a7ad',.37,2);
    if(i%2===0){
      b.polygon('roof-lamps-'+i,[at(.11,8,41),at(.89,8,41),at(.89,8,42.8),at(.11,8,42.8)],'#fff5ce');
      b.line('roof-light-frame-'+i,at(.1,8,42.8),at(.9,8,42.8),'#53677b',.14,2);
    }
    for(let row=1;row<5;row++){
      const t=row/5;
      b.line('seat-row-'+i+'-'+row,at(0,5+22*t,21.55+14.6*t),at(1,5+22*t,21.55+14.6*t),'#3c6083',.12,2);
    }
  }
}

function yankee(b) {
  bronxGrandstand(b);
  const props=getExteriorProps(b.park),board=props.find(p=>p.kind==='scoreboard');
  const navy='#132c50',white='#f4f6f4',red='#bb3442',front=board.z-board.depth/2;
  // Center-field video board flanked by stepped signs and pennant poles.
  b.box('center-crown',0,36.9,board.z,34,4.4,1.6,navy);
  b.label('stadium-sign','YANKEE STADIUM',0,36.9,front-.3,33.9,4.3,navy,white);
  b.box('center-crown-cap',0,39.15,board.z,34.6,.27,1.7,white);
  b.box('center-ribbon',0,14.35,board.z,32,1.8,1.3,'#3f6d9d');
  for(const side of [-1,1]){
    const x=side*27;
    b.box('wing-trim-'+side,x,30.7,148,21.6,.35,1.5,white);
    b.label('wing-name-'+side,side===1?'161 ST':'BRONX',x,27.1,front-.1,20.2,6,side===1?'#196647':'#154781',white);
    b.label('wing-club-'+side,side===1?'NEW YORK':'EST. 1903',x,19.75,front-1.82,20.2,7.6,side===1?red:navy,white);
    for(let i=0;i<4;i++){
      b.poleFlag('top-pennant-'+side+'-'+i,side*(19+i*5.4),148,36,i===0?red:i%2?white:navy,2.65);
    }
  }
  // The black glass sits behind the monuments. Form individual granite slabs
  // and raised bronze inset plaques instead of one solid wall of decoration.
  for(let i=0;i<7;i++){
    const x=(i-3)*2.75,h=2.1+(3-Math.abs(i-3))*.28;
    b.box('monument-'+i,x,2.2+h/2,128.8,1.95,h,.48,'#a19e91');
    b.box('bronze-'+i,x,2.24+h/2,128.51,1.5,h-.44,.14,'#8a6442',1);
    b.sphere('medallion-'+i,x,2.2+h*.69,128.43,.29,'#cda059',2);
  }
  b.box('hedge',0,2.75,127.2,21,1.15,1.16,'#2d5138');
  b.label('monument-park','MONUMENT PARK',0,10,131.59,16,1.8,'#111d29','#d0cabc');
  b.railing('center-terrace',0,12.6,131.8,24,'#cad3d8',2);
  const walls=getWallSegments('yankee');
  // The two bullpen floors and pitching lanes sit in the gaps between the
  // wall and the recessed seating sections on either side of Monument Park.
  for(const i of [4,7]){
    const wall=walls[i];
    const at=(t,d,y)=>point(mix(wall.a.x,wall.b.x,t)+wall.normal.x*d,y,mix(wall.a.z,wall.b.z,t)+wall.normal.z*d);
    const quad=(id,d,e,y,color)=>b.polygon(id+'-'+i,[at(.02,d,y),at(.98,d,y),at(.98,e,y),at(.02,e,y)],color);
    quad('bullpen-floor',.8,10.5,.08,'#487445');
    for(const d of [2.8,6.9]){
      quad('bullpen-lane-'+d,d-1.1,d+1.1,.12,'#b38361');
      const p=at(.12,d,.24);
      b.cylinder('bullpen-mound-'+i+'-'+d,p.x,p.y,p.z,1.15,.22,'#bb845d',1);
    }
    b.line('bullpen-rail-'+i,at(.02,10,3.8),at(.98,10,3.8),'#a5b0b9',.11,0);
    for(const [side,end] of [wall.a,wall.b].entries()){
      const radial=(d,h)=>point(end.x*(1+d/Math.hypot(end.x,end.z)),h,end.z*(1+d/Math.hypot(end.x,end.z)));
      b.polygon('pen-side-'+i+'-'+side,[radial(1,.03),radial(1,3.3),radial(22,13.2),radial(22,.03)],'#294565');
    }
  }
  for(const [i,wall] of walls.entries()){
    if([4,5,6,7].includes(i))continue;
    const at=(p,d,y)=>point(p.x*(1+d/Math.hypot(p.x,p.z)),y,p.z*(1+d/Math.hypot(p.x,p.z)));
    b.line(i===11?'short-porch-rail':'rail-'+i,at(wall.a,2,4.1),at(wall.b,2,4.1),'#dee4e5',.10,0);
    b.polygon('ribbon-'+i,[at(wall.a,1.9,2.7),at(wall.b,1.9,2.7),at(wall.b,1.9,3.33),at(wall.a,1.9,3.33)],i%3===0?red:'#2e649d',1);
  }
  // The cutout between the right-field decks and the board opens onto
  // elevated tracks on River Avenue, backed by Bronx apartment buildings.
  b.box('el-track',58,17.8,159,66,1.1,5.4,'#42625b');
  for(let i=0;i<5;i++)b.box('el-pier-'+i,38+i*12,8.9,159,1.6,17.8,3.9,'#41565a',1);
  for(let i=0;i<3;i++){
    const x=45+i*14.5;
    b.box('subway-car-'+i,x,20.2,158,14,3.44,3.5,'#bcc7d1');
    for(let j=0;j<6;j++)b.box('subway-window-'+i+'-'+j,x-5.5+j*2.2,20.68,156.18,1.75,1.25,.18,'#2b4357');
    for(const dx of [-4.4,4.4])b.box('subway-door-'+i+'-'+dx,x+dx,20.17,156.03,.34,3.06,.10,'#e2e0dc',2);
  }
  // Apartment roofs peeking through the left-field cutout.
  b.cylinder('rooftop-water-tank',-63,33,188,2.6,5,'#885b40');
  b.cylinder('rooftop-tank-cap',-63,35.65,188,2.85,.45,'#495666');
  for(const dx of [-1.6,1.6])b.box('tank-support-'+dx,-63+dx,28.25,188,.4,4.6,.45,'#3c4141');
  for(const i of [2,3,4,7,8,9]){
    const x=i*20-110,h=22+(i*17%15),z=190+i%3*9;
    b.box('apartments-'+i,x,h/2,z,19,h,18,i%2?'#af8773':'#977161');
    b.box('parapet-'+i,x,h,z,20,.8,19,'#e4cdb3',2);
    for(let j=0;j<5;j++)b.box('windows-'+i+'-'+j,x,h-2-j*2.9,z-9.11,16,1,.18,'#565961',j%2?1:2);
  }
}

function pnc(b) {
  b.ground('allegheny-river',0,236,550,104,'#527e85',0,.018);
  b.ground('north-shore-walk',0,160,285,18,'#b3a68a',0,.025);
  b.ground('river-far-bank',0,300,490,28,'#84988b',0,.026);
  for(let i=0;i<17;i++)b.box(`river-ripple-${i}`,-197+i*25,.027,208+i%4*16,13+i%3*4,.012,.65,'#8fa9a6',1);
  b.label('riverwalk-name','ALLEGHENY RIVERWALK',63,3.3,162,25,1.6,'#776f53','#eee0ba');
  b.line('riverwalk-rail-top',point(-139,1.3,171),point(139,1.3,171),'#344e49',.085,0);
  for(let i=0;i<24;i++)b.line(`riverwalk-post-${i}`,point(-138+i*12,.05,171),point(-138+i*12,1.35,171),'#49655a',.07,1);
  for(const x of[-21,80,174]){
    b.box(`clemente-tower-cap-${x}`,x,36.5,205,4.3,1,5.2,'#e2c057');
    for(const side of[-1,1])for(let i=1;i<=5;i++){
      const dx=side*i*8.6;
      b.line(`clemente-cable-${x}-${side}-${i}`,point(x,35,200.8),point(x+dx,13.5,200.8),'#d9b84a',.10,i%2?0:1);
    }
  }
  b.line('clemente-bridge-top-rail',point(-60,14.2,200.7),point(200,14.2,200.7),'#e5c157',.12,0);
  for(let i=0;i<23;i++)b.line(`bridge-rivet-post-${i}`,point(-57+i*11.5,13.3,200.6),point(-57+i*11.5,14.6,200.6),'#d7b957',.07,2);
  // Distinct clustered tower profiles keep the river view recognizable even
  // with fine windows disabled. These horizon silhouettes never cover play.
  const towers=[[-178,28,17],[-151,39,20],[-120,66,20],[-91,42,22],[-61,55,21],[-30,29,16],[0,72,24],[33,43,19],[61,35,23],[93,58,21],[126,37,18],[155,48,23],[185,25,18]];
  for(const [i,[x,h,w]] of towers.entries()){
    const z=277+i%3*8,color=i%3===0?'#687e82':i%3===1?'#526b75':'#8f9690';
    b.box(`downtown-tower-${i}`,x,h/2,z,w,h,18,color);
    b.box(`downtown-crown-${i}`,x,h+.7,z,w+1,1.4,19,'#afafa0',i%2?1:0);
    for(let row=0;row<4;row++)for(const dx of[-w*.30,0,w*.30])
      b.box(`downtown-window-${i}-${row}-${dx}`,x+dx,h*(.18+row*.2),z-9.07,w*.17,2.8,.12,i%2?'#a8b8ae':'#bac4ae',1);
    if(i%3===0)b.line(`downtown-mast-${i}`,point(x,h,z),point(x,h+8,z),'#b5bdb1',.14,2);
  }
  b.polygon('downtown-pyramid-crown',[point(-132,66,268),point(-120,80,277),point(-108,66,268)],'#c1c5b2');
  b.polygon('downtown-pyramid-side',[point(-108,66,268),point(-120,80,277),point(-108,66,286)],'#8c9f9b');
  const board=getExteriorProps('pnc').find(p=>p.kind==='scoreboard');
  b.box('scoreboard-limestone-cap',board.x,board.y+board.height/2+.3,board.z,board.width+2,.7,2.2,'#bea985');
  b.label('scoreboard-pnc-name','PNC PARK',board.x,board.y+board.height/2+2.2,board.z-.7,23,2.1,'#294c43','#e3bd58');
  b.poleFlag('scoreboard-pennant',board.x+20,board.z,34,'#e1ba4d',3.4);
  const right=getWallSegments('pnc').at(-1),cx=mix(right.a.x,right.b.x,.60),cz=mix(right.a.z,right.b.z,.60);
  b.label('clemente-wall-number','21',cx-right.normal.x*.08,4.4,cz-right.normal.z*.08,3.5,2.7,'#244d42','#e1c26a',0,-Math.atan2(right.b.z-right.a.z,right.b.x-right.a.x));
  // Limestone gatehouses, arched window graphics and ironwork are attached to
  // the real exterior pavilions, so a deep drive still hits the visible building.
  for(const [i,p] of getExteriorProps('pnc').filter(p=>p.kind==='building').entries()){
    const z=p.z-p.depth/2-.11;
    for(let col=-2;col<=2;col++){
      const x=p.x+col*3.5;
      b.box(`limestone-arch-door-${i}-${col}`,x,2.05,z,2.1,3.4,.08,'#34534c',1);
      b.polygon(`limestone-arch-top-${i}-${col}`,Array.from({length:9},(_,j)=>point(x+Math.cos(j*Math.PI/8)*1.05,3.7+Math.sin(j*Math.PI/8)*1.05,z-.01)),'#34534c',1);
      b.line(`limestone-arch-sill-${i}-${col}`,point(x-1.2,.35,z-.03),point(x+1.2,.35,z-.03),'#d1c09a',.07,2);
    }
  }
  for(const [i,x] of[-104,125].entries()){
    const z=222+i*15;
    b.box(`riverboat-hull-${i}`,x,.65,z,22,1.3,6.5,'#d5d4bc');
    b.box(`riverboat-cabin-${i}`,x,2.3,z,14,2.2,5,'#dcdac3');
    b.box(`riverboat-roof-${i}`,x,3.6,z,16,.35,6,'#8a624b');
    for(let j=0;j<5;j++)b.box(`riverboat-window-${i}-${j}`,x-5+j*2.5,2.4,z-2.55,1.6,1.1,.10,'#486d78',1);
  }
  for(const x of[-118,-88,102,133])b.tree(`riverwalk-tree-${x}`,x,168,3.4,1);
  b.label('north-shore-sign','NORTH SHORE',-117,2.4,154,17,1.3,'#31564a','#dfcfa6',1);
}

function oracle(b) {
  b.ground('san-francisco-bay',40,239,580,155,'#447b8c',0,.018);
  b.polygon('mccovey-cove',[point(76,.021,73),point(150,.021,68),point(214,.021,165),point(38,.021,145)],'#4b8592',0,true);
  b.ground('far-waterfront',0,333,560,24,'#a5b5a8',0,.024);
  for(let i=0;i<17;i++)b.box(`bay-ripple-${i}`,-143+i*25,.030,184+i%5*20,10+i%4*4,.012,.6,'#83aeb2',1);
  // The brick arcade follows the same right-field segments as collision. Its
  // shallow arch shapes are paint/opening details on that wall, not new fences.
  for(const [i,wall] of getWallSegments('oracle').entries()){
    if(i<4)continue;
    const n=wall.normal,t={x:(wall.b.x-wall.a.x)/wall.length,z:(wall.b.z-wall.a.z)/wall.length};
    const face=(fraction,y,offset=-.045)=>point(mix(wall.a.x,wall.b.x,fraction)+n.x*offset,y,mix(wall.a.z,wall.b.z,fraction)+n.z*offset);
    b.polygon(`arcade-brick-face-${i}`,[face(0,.06),face(1,.06),face(1,wall.height),face(0,wall.height)],'#9c644d');
    const arches=Math.max(2,Math.floor(wall.length/7));
    for(let col=0;col<arches;col++){
      const c=face((col+.5)/arches,0,-.075),width=Math.min(3.8,wall.length/arches*.55),bottom=1.1,shoulder=wall.height-2.4;
      if(shoulder<=bottom)continue;
      const p=(x,y)=>point(c.x+t.x*x,y,c.z+t.z*x);
      b.polygon(`arcade-arch-door-${i}-${col}`,[p(-width/2,bottom),p(width/2,bottom),p(width/2,shoulder),p(-width/2,shoulder)],'#304b49');
      b.polygon(`arcade-arch-cap-${i}-${col}`,Array.from({length:11},(_,j)=>p(Math.cos(j*Math.PI/10)*width/2,shoulder+Math.sin(j*Math.PI/10)*width/2)),'#304b49');
      for(let j=0;j<8;j++)b.line(`arcade-arch-stone-${i}-${col}-${j}`,p(Math.cos(j*Math.PI/8)*(width/2+.14),shoulder+Math.sin(j*Math.PI/8)*(width/2+.14)),
        p(Math.cos((j+1)*Math.PI/8)*(width/2+.14),shoulder+Math.sin((j+1)*Math.PI/8)*(width/2+.14)),'#c8aa7e',.09,1);
      b.line(`arcade-window-bar-${i}-${col}`,p(0,bottom),p(0,shoulder+width/2),'#9f9876',.035,2);
    }
    for(let row=1;row<wall.height/.55;row++)b.line(`arcade-brick-course-${i}-${row}`,face(.005,row*.55,-.09),face(.995,row*.55,-.09),'#b58b6a',.025,2);
    b.line(`arcade-top-rail-${i}`,face(0,wall.height+.95,.35),face(1,wall.height+.95,.35),'#647d68',.075,0);
    for(let col=0;col<=arches*2;col++)b.line(`arcade-rail-post-${i}-${col}`,face(col/(arches*2),wall.height,.35),face(col/(arches*2),wall.height+1,.35),'#597261',.045,1);
    b.polygon(`portwalk-deck-${i}`,[face(0,.022,1),face(1,.022,1),face(1,.022,8),face(0,.022,8)],'#b8a580',0,true);
  }
  const board=getExteriorProps('oracle').find(p=>p.kind==='scoreboard');
  b.box('scoreboard-copper-crown',board.x,board.y+board.height/2+.3,board.z,board.width+1.5,.6,2,'#a67e57');
  b.label('oracle-name','ORACLE PARK',board.x,board.y+board.height/2+2.2,board.z-.7,26,2,'#354e46','#e4c6a0');
  b.label('splash-sign','SPLASH HITS',63,8.5,93,17,1.5,'#395b52','#e1ccaa',0,.55);
  b.label('cove-name','McCOVEY COVE',128,3.3,117,23,1.6,'#577e78','#e0d2b1',1);
  b.label('fan-lot-name','FAN LOT',-72,6.4,126,16,1.6,'#76543e','#ead8b3');
  b.label('bottle-label','SAN FRANCISCO',-87,15.0,115.23,6.7,2.8,'#a84938','#efe1c7');
  for(const [id,x,z,width,height] of[['glove',-57,130.44,14.4,8.4],['bottle',-87,113.94,10.4,5.75]]){
    b.box(`fan-${id}-terrace-coping`,x,height-.2,z,width,.3,.1,'#c6b38c');
    for(let row=1;row<4;row++)b.box(`fan-${id}-terrace-course-${row}`,x,row*height/4,z,width,.05,.06,'#bea37c',1);
    for(const side of[-1,1])b.box(`fan-${id}-terrace-pier-${side}`,x+side*(width/2-.7),height/2,z,.7,height,.1,'#a68c68',1);
  }
  for(let i=0;i<7;i++)b.line(`glove-lace-${i}`,point(-61+i*1.25,11.8,131.7),point(-60.3+i*1.25,14.7,132.15),'#d7b875',.09,1);
  b.line('glove-web-top',point(-62,17.8,134.3),point(-59.5,20.3,134.3),'#d3b274',.11,0);
  for(let i=0;i<4;i++)b.line(`glove-web-cross-${i}`,point(-62+i*.7,17.4+i*.5,134.4),point(-60.8+i*.7,16.5+i*.5,134.4),'#ceb17a',.07,2);
  b.ground('fan-lot-plaza',-79,142,54,30,'#a99779',0,.025);
  // Three boats and compact kayaks leave water around them; the cove reads as
  // part of the ballpark instead of a solid backdrop wall.
  for(const [i,[x,z]] of[[130,145],[177,190],[-70,238]].entries()){
    b.line(`sailboat-mast-${i}`,point(x,1,z),point(x,14,z),'#c9c7ab',.10,0);
    b.polygon(`sailboat-sail-${i}`,[point(x,13.4,z),point(x,2.6,z),point(x+6.1,2.6,z)],'#ece8d1');
    b.polygon(`sailboat-jib-${i}`,[point(x-.4,11.6,z),point(x-.4,2.6,z),point(x-4,2.6,z)],'#c9d7ca',1);
  }
  for(let i=0;i<4;i++){
    const x=96+i*8,z=114+i%2*9;
    b.line(`cove-paddle-${i}`,point(x-1,.55,z-.75),point(x+1,.55,z+.75),'#d4c39d',.045,2);
  }
  // Silver bridge and low waterfront warehouses distinguish the bay from PNC's
  // yellow river crossing and vertical downtown skyline.
  b.box('bay-bridge-deck',112,17.4,286,340,1.1,7,'#94a8aa');
  for(const x of[18,202]){
    b.box(`bay-bridge-tower-${x}`,x,30,286,3.2,60,4,'#9fb1ad');
    for(const side of[-1,1])for(let i=1;i<7;i++)b.line(`bay-bridge-cable-${x}-${side}-${i}`,point(x,55,283),point(x+side*i*12,18,283),'#c4ccc0',.08,i%2?1:0);
  }
  for(let i=0;i<7;i++){
    const x=-215+i*30,h=11+i%3*3;
    b.box(`waterfront-warehouse-${i}`,x,h/2,296,24,h,20,i%2?'#c2ad8e':'#a68c71');
    b.box(`waterfront-window-${i}`,x,h*.6,285.9,17,3,.1,'#6a8990',1);
    b.box(`waterfront-roof-${i}`,x,h+.4,296,25,.8,21,'#7b8c80',2);
  }
}

function originalStadiumDetails(b, colors) {
  const board=getExteriorProps(b.park).find(p=>p.kind==='scoreboard'),top=board.y+board.height/2;
  b.box('scoreboard-crown',board.x,top+.45,board.z,board.width+1.5,.9,2,colors.trim);
  b.label('stadium-name',b.park==='cascade'?'CASCADE FIELD':b.park==='mesa'?'MESA GROUNDS':'TIDEWATER PARK',
    board.x,top+2.1,board.z-.72,board.width*.85,2.0,colors.wall,'#f2e4c3');
  for(const side of[-1,1]) {
    b.poleFlag(`scoreboard-flag-${side}`,board.x+side*(board.width/2+2),board.z,top+6,side<0?colors.trim:colors.wall,3.2,0);
    b.ground(`entry-concourse-${side}`,side*61,2,18,38,colors.paving,0,.024);
    b.box(`entry-gate-${side}`,side*63,3.4,-10,12,6.8,2.4,colors.wall);
    b.box(`entry-canopy-${side}`,side*63,7.15,-9,15,.7,5.6,colors.trim);
    for(let i=0;i<5;i++)b.box(`entry-gate-bars-${side}-${i}`,side*63-4.5+i*2.25,2.2,-11.24,.12,4.2,.12,'#596c63',1);
    for(let i=0;i<4;i++)b.cylinder(`entry-bollard-${side}-${i}`,side*63-5+i*3.4,.65,-14,.12,1.3,colors.trim,2);
  }
  for(const [i,p] of getExteriorProps(b.park).filter(p=>p.kind==='building').entries()){
    const front=p.z-p.depth/2-.12,top=p.y+p.height/2;
    b.label(`pavilion-sign-${i}`,i?'VISITORS CLUBHOUSE':'HOME CLUBHOUSE',p.x,top-1.05,front,18,1.1,colors.wall,'#efe2c7',1);
    for(let j=0;j<5;j++)b.box(`pavilion-door-${i}-${j}`,p.x-8+j*4,1.7,front,1.7,3.2,.06,colors.glass,1);
    b.railing(`pavilion-terrace-rail-${i}`,p.x,top+.75,p.z-6.5,22,colors.trim,1);
    for(let j=0;j<6;j++)b.box(`pavilion-upper-panel-${i}-${j}`,p.x-10+j*4,top-.35,front,2.9,.25,.08,colors.trim,2);
  }
}

function evergreen(b,name,x,z,height=14,detail=0) {
  b.cylinder(`${name}-trunk`,x,height*.27,z,.32,height*.54,'#73654e',detail);
  for(let tier=0;tier<3;tier++) {
    const y=height*(.25+tier*.19),r=height*(.29-tier*.045),tip=y+height*.48;
    for(let face=0;face<4;face++) {
      const a=face*Math.PI/2,c=(face+1)*Math.PI/2;
      b.polygon(`${name}-crown-${tier}-${face}`,[point(x+Math.sin(a)*r,y,z+Math.cos(a)*r),point(x+Math.sin(c)*r,y,z+Math.cos(c)*r),point(x,tip,z)],
        face%2?'#315d4b':'#456f53',detail);
    }
  }
}

function cascade(b) {
  originalStadiumDetails(b,{wall:'#31574c',trim:'#b49a6d',paving:'#8e9483',glass:'#365962'});
  b.ground('service-road',0,166,326,16,'#737d78',0,.027);
  b.ground('forest-floor',0,231,410,94,'#738773',0,.023);
  for(let i=0;i<12;i++)b.ground(`service-road-dash-${i}`,-150+i*27,166,9,.18,'#c5c3a5',1,.035);
  // A parked-open roof and exposed trusses leave the field itself uncovered.
  // All panels are shared polygons, so a long drive can strike the visible roof.
  for(const side of[-1,1])for(let bay=0;bay<4;bay++) {
    const x=side*(64+bay*4),z=-18+bay*19;
    b.polygon(`open-canopy-roof-${side}-${bay}`,[point(x-side*10,20,z),point(x+side*11,23,z),point(x+side*11,23,z+18),point(x-side*10,20,z+18)],'#59796d');
    b.box(`canopy-column-${side}-${bay}`,x+side*10,11,z+1,.8,22,.8,'#72887b');
    b.line(`canopy-crossbrace-${side}-${bay}`,point(x+side*10,15,z+1),point(x-side*9,19.8,z+1),'#a7b29d',.18,0);
    b.line(`canopy-rafter-${side}-${bay}`,point(x-side*9,20.15,z+9),point(x+side*10,23.15,z+9),'#b5bca4',.10,1);
  }
  b.box('rail-viaduct-deck',0,15,193,322,1.5,8,'#6f8684');
  for(let i=0;i<8;i++) {
    const x=-140+i*40;
    b.box(`rail-viaduct-pier-${i}`,x,7,193,2.4,14,5.2,'#8d9b8d');
    b.box(`rail-viaduct-pier-cap-${i}`,x,13.9,193,9,1.3,7,'#a5b09f',1);
    b.line(`viaduct-truss-${i}`,point(x-17,15.9,188.9),point(x+18,19.5,188.9),'#537371',.16,1);
  }
  b.box('commuter-train',-65,17.2,193,47,3,3,'#d9d6c0');
  b.box('commuter-train-band',-65,16.5,191.46,47,.5,.06,'#2f766d',0);
  for(let i=0;i<12;i++)b.box(`commuter-train-window-${i}`,-85+i*3.7,17.6,191.45,2.4,.95,.08,'#426878',1);
  for(let i=0;i<8;i++)evergreen(b,`evergreen-grove-${i}`,-29+i*8.2,145+(i%3)*7,13+i%3*2,0);
  for(let i=0;i<9;i++)evergreen(b,`forest-pine-${i}`,-178+i*45,219+i%3*15,18+i%4*3,1);
  // Low polygon ridges keep an unmistakable horizon even at Performance.
  const mountains=[[-205,51,78],[-118,79,108],[-5,105,140],[126,67,100],[215,49,75]];
  for(const [i,[x,h,w]] of mountains.entries()) {
    const z=342+i%2*20;
    b.polygon(`cascade-ridge-${i}`,[point(x-w/2,0,z),point(x+w/2,0,z),point(x+w*.10,h,z+5)],i%2?'#788e96':'#8b9da0');
    b.polygon(`cascade-snow-${i}`,[point(x+w*.10,h,z+4.8),point(x-w*.14,h*.62,z+2.8),point(x+w*.05,h*.71,z+3.1),point(x+w*.29,h*.58,z+2.7)],'#d8dfd4');
    b.polygon(`cascade-shadow-${i}`,[point(x+w*.10,h,z+5.1),point(x+w/2,0,z+.1),point(x+w*.08,0,z+.1)],'#6a8590',2);
  }
  const pavilion=getExteriorProps('cascade').find(p=>p.id==='cascade-pavilion-0');
  const front=pavilion.z-pavilion.depth/2-.18;
  for(let i=0;i<11;i++)b.box(`cedar-pavilion-slat-${i}`,pavilion.x-11+i*2.2,4,front,.18,5.5,.1,'#c2a77a',2);
  b.label('cedar-deck-name','THE CEDAR DECK',pavilion.x,10.6,pavilion.z,20,1.6,'#31574c','#e5cba0');
  b.box('cedar-deck-sign-frame',pavilion.x,10.6,pavilion.z+.15,21,2,.35,'#725e45');
}

function cactus(b,name,x,z,height=8) {
  b.cylinder(`${name}-trunk`,x,height/2,z,.55,height,'#66805a');
  b.sphere(`${name}-crown`,x,height,z,.55,'#6e8960',0);
  for(const side of[-1,1]){
    const y=height*(side<0?.48:.64),armX=x+side*1.8;
    b.box(`${name}-arm-${side}`,x+side*.9,y,z,1.8,.85,.85,'#71865b');
    b.cylinder(`${name}-arm-upright-${side}`,armX,y+1,z,.43,2,'#66805a');
    b.sphere(`${name}-arm-tip-${side}`,armX,y+2,z,.43,'#71865b',0);
    b.line(`${name}-rib-${side}`,point(x+side*.32,.6,z-.46),point(x+side*.32,height-.3,z-.46),'#8c9d6d',.035,2);
  }
}

function mesa(b) {
  originalStadiumDetails(b,{wall:'#7d5145',trim:'#d7b277',paving:'#ba9a78',glass:'#5d7977'});
  b.ground('desert-floor',0,217,530,150,'#bc9d79',0,.023);
  b.ground('terracotta-walk',0,153,252,13,'#b48869',0,.027);
  for(let i=0;i<10;i++)b.ground(`walk-tile-band-${i}`,-118+i*26,153,.18,13,'#d1b28b',1,.035);
  for(const [i,x] of[-211,-133,-42,68,174,256].entries()){
    const width=78+i%3*13,h=[39,67,83,49,70,36][i],z=306+i%2*17;
    b.polygon(`canyon-ridge-${i}`,[point(x-width*.60,0,z),point(x+width*.60,0,z),point(x+width*.40,h*.76,z+1),point(x+width*.22,h,z+1),point(x-width*.28,h,z+1),point(x-width*.40,h*.58,z+1)],i%2?'#b4876b':'#9d786c');
    b.box(`canyon-layer-${i}`,x,h*.46,z-.05,width*.77,2,.12,'#c7a381',1);
    b.box(`canyon-upper-layer-${i}`,x,h*.72,z-.06,width*.64,1.2,.12,'#d0ae86',2);
  }
  // Broad saw-tooth shade roofs rise over the first-base concourse, while the
  // sandstone left pavilion and the open right porch remain visibly different.
  for(let bay=0;bay<5;bay++){
    const z=-23+bay*20,offset=Math.max(0,bay-2)*20;
    b.polygon(`copper-canopy-roof-${bay}`,[point(45+offset,19,z),point(76+offset,23,z+3),point(76+offset,23,z+20),point(45+offset,19,z+17)],bay%2?'#9d6851':'#b57954');
    for(const x of[48+offset,74+offset])b.box(`copper-canopy-post-${bay}-${x}`,x,9.5,z+6,.6,19,.6,'#c8ab7d');
    b.line(`copper-canopy-beam-${bay}`,point(46+offset,18.8,z+8),point(75+offset,22.8,z+11),'#744d40',.20,0);
    for(let panel=0;panel<3;panel++)b.line(`copper-roof-seam-${bay}-${panel}`,point(45+offset+panel*10,19+panel*1.3,z+1),point(45+offset+panel*10,19+panel*1.3,z+17),'#d6a46c',.06,2);
  }
  const board=getExteriorProps('mesa').find(p=>p.kind==='scoreboard'),center=point(board.x,board.y+board.height/2+10,board.z);
  b.polygon('sunburst-disc',Array.from({length:16},(_,i)=>point(center.x+Math.cos(i*Math.PI/8)*5.5,center.y+Math.sin(i*Math.PI/8)*5.5,center.z)),'#d49e54');
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    b.line(`sunburst-ray-${i}`,point(center.x+Math.cos(a)*6.1,center.y+Math.sin(a)*6.1,center.z),point(center.x+Math.cos(a)*8.6,center.y+Math.sin(a)*8.6,center.z),'#e0b66a',.17,0);
  }
  b.box('sunburst-support',center.x,(center.y-5.5)/2,center.z+.4,.7,center.y-5.5,1,'#9e7050');
  b.ground('desert-garden',-61,160,49,22,'#c7ac82',0,.031);
  for(const [i,[x,z,h]] of[[-79,154,9],[-60,162,11],[-45,157,7],[101,145,10],[128,155,8]].entries())cactus(b,`garden-cactus-${i}`,x,z,h);
  for(let i=0;i<8;i++){
    const x=-81+i*5.2,z=153+i%3*4;
    b.sphere(`desert-garden-rock-${i}`,x,.75+i%2*.25,z,1.2+i%3*.3,['#b38664','#a47e66','#c9a37d'][i%3],0);
    b.sphere(`desert-garden-shrub-${i}`,x+2,.55,z+4,.8,'#88905f',1);
  }
  b.box('sandstone-terrace-base',-28,2.4,151,22,4.8,14,'#b28a66');
  b.box('sandstone-terrace-cap',-28,5.1,151,24,.6,15,'#d2b38b');
  for(let i=0;i<4;i++){
    b.box(`sandstone-terrace-step-${i}`,-28,.6+i*.6,142+i*1.4,17,1.2+i*1.2,1.4,'#b99470');
    b.box(`sandstone-terrace-course-${i}`,-28,1.0+i,143.95,22,.10,.08,'#d3ad83',2);
  }
  b.label('sun-deck-name','THE SUN DECK',-28,6.7,143.8,18,1.4,'#7d5145','#f0dab4');
  b.box('sun-deck-sign-frame',-28,6.7,144,19,1.8,.35,'#88634d');
  for(const x of[-35,-28,-21])b.picnic(`terrace-table-${x}`,x,153,'#a67950',1);
}

function palm(b,name,x,z,height=14) {
  b.cylinder(`${name}-trunk`,x,height/2,z,.38,height,'#9a8160');
  b.sphere(`${name}-crown`,x,height,z,.85,'#4c7c59',0);
  for(let leaf=0;leaf<7;leaf++){
    const a=leaf*Math.PI*2/7,dx=Math.cos(a),dz=Math.sin(a),across={x:-dz*.9,z:dx*.9};
    b.polygon(`${name}-frond-${leaf}`,[point(x,height+.2,z),point(x+dx*3+across.x,height+.7,z+dz*3+across.z),point(x+dx*6,height-1.4,z+dz*6),point(x+dx*3-across.x,height+.7,z+dz*3-across.z)],leaf%2?'#528a5e':'#6d9d66');
    b.line(`${name}-frond-spine-${leaf}`,point(x,height+.25,z),point(x+dx*5.5,height-1,z+dz*5.5),'#a3b878',.035,2);
  }
}

function tidewater(b) {
  originalStadiumDetails(b,{wall:'#327d82',trim:'#dca49a',paving:'#d5cbb0',glass:'#46838c'});
  b.ground('marina-water',0,256,660,180,'#559d9d',0,.018);
  b.ground('palm-promenade',0,154,310,17,'#d5cdb6',0,.028);
  for(let i=0;i<16;i++)b.ground(`promenade-paver-${i}`,-145+i*20,154,.17,17,'#b7b29b',1,.034);
  b.box('marina-pier',100,.65,179,142,1.3,8,'#c3bda4');
  for(const x of[43,81,119,157]){
    b.box(`marina-finger-${x}`,x,.65,195,5,1.3,28,'#b9b9a2');
    b.box(`marina-piling-${x}`,x,.9,211,.65,1.8,.65,'#8f9c8b');
  }
  for(const [i,[x,z]] of[[58,195],[97,201],[134,192],[-87,225],[-145,246]].entries()){
    b.box(`marina-boat-hull-${i}`,x,.9,z,10,1.8,3.2,i%2?'#e3d7bc':'#cce0ce');
    b.box(`marina-boat-cabin-${i}`,x,2.3,z,4.8,1.0,2.5,'#e8e2c9');
    b.box(`marina-boat-window-${i}`,x,2.35,z-1.29,3.8,.65,.06,'#4d8490',1);
    b.line(`marina-boat-mast-${i}`,point(x,2.8,z),point(x,16,z),'#d1d5bb',.075,0);
    b.polygon(`marina-boat-sail-${i}`,[point(x,15.5,z),point(x,3.1,z),point(x+5.3,3.1,z)],'#ece8ce');
  }
  for(const [i,x] of[-132,-104,-77,-3,22,99,128,154].entries())palm(b,`promenade-palm-${i}`,x,157+i%2*7,13+i%3*2);
  // A faceted, open curl rather than a solid rectangular sculpture. Each face
  // is the same visible polygon used for a post-fence ball contact.
  b.box('wave-terrace-base',-39,2.1,151,27,4.2,16,'#e0cdb6');
  b.box('wave-terrace-cap',-39,4.5,151,29,.6,17,'#d5a69a');
  const center=point(-39,9.6,151),front=149.1,back=152.9;
  for(let section=0;section<10;section++){
    const a=.10+section*.36,c=a+.36;
    const at=(angle,r,z)=>point(center.x+Math.cos(angle)*r,center.y+Math.sin(angle)*r,z);
    b.polygon(`wave-crest-${section}`,[at(a,9,front),at(c,9,front),at(c,6,front),at(a,6,front)],section%2?'#3f9da0':'#5ab5b0');
    b.polygon(`wave-back-${section}`,[at(a,6,back),at(c,6,back),at(c,9,back),at(a,9,back)],'#367e8b');
    b.polygon(`wave-rim-${section}`,[at(a,9,front),at(a,9,back),at(c,9,back),at(c,9,front)],'#a8d6c2');
    b.polygon(`wave-inner-${section}`,[at(c,6,front),at(c,6,back),at(a,6,back),at(a,6,front)],'#2f7985');
  }
  for(const [i,p] of getExteriorProps('tidewater').filter(p=>p.kind==='building').entries()){
    const x=p.x+(i?-1:1)*8,z=p.z;
    b.box(`deco-tower-${i}`,x,7.6,z,5.6,15.2,6,'#d3b7ad');
    b.box(`deco-tower-cap-${i}`,x,15.7,z,6.8,1,7.2,'#95bab0');
    b.box(`deco-tower-crown-${i}`,x,17.2,z,3.8,2,4.2,'#e1cbb2');
    for(let stripe=0;stripe<4;stripe++)b.box(`deco-tower-band-${i}-${stripe}`,x,7.8+stripe*1.9,z-3.05,5.6,.22,.1,'#65a49f',1);
  }
  for(let i=0;i<7;i++){
    const x=-230+i*67,h=17+i%3*8,z=311+i%2*20;
    b.box(`coastal-hotel-${i}`,x,h/2,z,28,h,20,i%3?'#cfbfb2':'#abc6bc');
    b.box(`coastal-hotel-crown-${i}`,x,h+.7,z,29,1.4,21,'#e2c5ac');
    for(let row=0;row<4;row++)b.box(`coastal-hotel-balcony-${i}-${row}`,x,3+row*(h-4)/4,z-10.15,27,.35,1.1,'#e0d6bf',1);
    for(let row=0;row<4;row++)for(let col=-2;col<=2;col++)b.box(`coastal-hotel-window-${i}-${row}-${col}`,x+col*4.5,4.3+row*(h-4)/4,z-10.05,2,1.4,.06,'#6a9a9d',2);
  }
  b.label('marina-name','TIDEWATER MARINA',98,3.0,174.85,25,1.5,'#327d82','#ece2c4');
  b.box('marina-name-board',98,3.0,175.05,26,1.9,.30,'#61918b');
  for(const x of[88,108])b.box(`marina-name-post-${x}`,x,1.3,175.05,.22,2.6,.22,'#8c9f8b');
  for(let i=0;i<10;i++)b.box(`marina-water-glint-${i}`,-217+i*48,.025,235+i%3*15,15,.012,.60,'#8bbfba',1);
}

// Fine padded-wall seams give the existing venues scale without adding new
// silhouettes, changing a boundary, or increasing the default detail budget.
function wallPanelDetail(b) {
  if(['maple','sandlot','schoolyard'].includes(b.park))return;
  const walls=getWallSegments(b.park),total=walls.reduce((n,w)=>n+w.length,0);
  for(let i=0;i<20;i++){
    let distance=(i+.5)*total/20,wall=walls.at(-1);
    for(const candidate of walls){if(distance<=candidate.length){wall=candidate;break;}distance-=candidate.length;}
    const t=distance/wall.length,x=mix(wall.a.x,wall.b.x,t)-wall.normal.x*.022,z=mix(wall.a.z,wall.b.z,t)-wall.normal.z*.022;
    b.line(`padding-seam-${i}`,point(x,.15,z),point(x,wall.height-.10,z),'#243f37',.023,2);
  }
}

const BUILDERS = { fenway, wrigley, harbor, maple, sandlot, schoolyard, shea, yankee, pnc, oracle, cascade, mesa, tidewater };
function freezeDeep(value) {
  if(value && typeof value==='object' && !Object.isFrozen(value)) {
    for(const child of Object.values(value))freezeDeep(child);
    Object.freeze(value);
  }
  return value;
}
const MASTER = Object.freeze(Object.fromEntries(Object.keys(BUILDERS).map(id=>{
  const b=builder(id);dressCollisionBuildings(b);BUILDERS[id](b);wallPanelDetail(b);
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
