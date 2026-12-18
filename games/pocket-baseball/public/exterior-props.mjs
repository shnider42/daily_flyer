/** Permanent exterior solids shared by both pictures and post-fence physics. */
import { PARKS, fieldRadius, fenceHeight, getWallSegments, resolveParkId } from './parks.mjs?v=0.16.0';
const frozen = object => Object.freeze(object);
const PARK_IDS = Object.keys(PARKS);

function exteriorPosition(park, angle, offset, width, depth) {
  const direction = { x: Math.sin(angle), z: Math.cos(angle) };
  let radius = fieldRadius(angle, park) + offset;
  // Every corner, including the near corner in an asymmetric park, is outside.
  for (let attempt = 0; attempt < 90; attempt++, radius++) {
    const x = direction.x * radius, z = direction.z * radius;
    const clear = [-1, 1].every(sx => [-1, 1].every(sz => {
      const corner = { x: x + sx * width / 2, z: z + sz * depth / 2 };
      return Math.hypot(corner.x, corner.z) > fieldRadius(Math.atan2(corner.x, corner.z), park) + 2;
    }));
    if (clear) return { x, z };
  }
  return { x: direction.x * radius, z: direction.z * radius };
}

function makeRealParkExterior(park) {
  const props=[], meta=PARKS[park].stadium;
  const box=(name,label,kind,x,y,z,width,height,depth,color,restitution=.40,friction=.70)=>
    props.push(frozen({id:`${park}-${name}`,label,kind,shape:'box',x,y,z,width,height,depth,color,restitution,friction}));
  const sphere=(name,label,kind,x,y,z,radius,color,restitution=.35,friction=.65)=>
    props.push(frozen({id:`${park}-${name}`,label,kind,shape:'sphere',x,y,z,radius,color,restitution,friction}));
  const board=meta.board, boardBottom=board.y-board.height/2;
  box('scoreboard','Scoreboard','scoreboard',board.x,board.y,board.z,board.width,board.height,board.depth,
    park==='yankee'?'#152849':park==='shea'?'#254c83':park==='pnc'?'#253e37':'#394941',.50,.78);
  for(const side of[-1,1])box(`scoreboard-leg-${side}`,'Scoreboard support','post',board.x+side*board.width*.36,boardBottom/2,board.z,
    .65,boardBottom,1,'#626c62');
  if(park==='yankee'){
    // The glass above Monument Park sits 432 ft from the plate. Keep the
    // ledge, dark eye, monument court and two wings separate landing targets.
    const glassZ=432*.3048;
    box('monument-court','Monument Park','platform',0,1.1,128.5,22,2.2,6.2,'#a29e91');
    box('batter-eye','Batter’s eye','backdrop',0,7,glassZ+.45,24,10.2,.9,'#111d29',.33,.70);
    box('eye-terrace','Center-field terrace','roof',0,12.35,137,25,.5,11,'#e2e6e2');
    box('center-club','Center-field club','concourse',0,6,138,24,12,10,'#15283d');
    box('board-base','Center-field board base','concourse',0,6.8,149,33,13.6,10,'#213c59');
    for(const side of [-1,1]){
      const x=side*27;
      box('wing-'+side,'Bleacher concourse','building',x,7.5,153,21,15,10,'#818b9b');
      box('wing-cap-'+side,'Concourse roof','roof',x,15.3,153,22,.6,10.8,'#d1d7de');
      box('side-board-'+side,'Video board wing','screen',x,23,148,21,15,1.2,'#163760');
    }
    return frozen(props);
  }
  const facade=park==='shea'?'#b7afa0':park==='pnc'?'#bba884':'#9e6048';
  for(const [i,angle] of(park==='shea'?[]:[-.51,.51]).entries()){
    const width=park==='oracle'?19:22,depth=11,height=park==='shea'?5.6:park==='pnc'?7.0:8.2;
    const p=exteriorPosition(park,angle,11,width+1,depth+1);
    box(`pavilion-${i}`,park==='shea'?'Outfield pavilion':park==='pnc'?'Limestone pavilion':'Brick pavilion','building',
      p.x,height/2,p.z,width,height,depth,facade,.36,.72);
    box(`pavilion-roof-${i}`,'Pavilion roof','roof',p.x,height+.20,p.z,width+1,.4,depth+1,park==='oracle'?'#496257':'#7e8473',.43,.72);
    for(let row=0;row<3;row++)box(`pavilion-seat-${i}-${row}`,'Outfield seating','bleachers',p.x,height+.7+row*.65,p.z-2+row*2,
      width-1,.5,1.8,park==='shea'?'#3f779b':'#56766a',.34,.62);
  }
  // The batter's eye is deliberately away from the live scoreboard, and beyond
  // the actual center-field fence rather than the old shared z=122 location.
  const eyeZ=fieldRadius(0,park)+3.7;
  box('batter-eye','Center-field batter backdrop','backdrop',0,3.5,eyeZ,17,7,.8,'#1b3431',.33,.70);
  if(park==='shea'){
    // Shea had a small left-center bleacher section and a low service concourse,
    // rather than the paired rooftop pavilions used by the other real parks.
    box('outfield-service','Outfield service concourse','building',-46,1.8,146,42,3.6,8,'#66838e');
    box('outfield-service-roof','Concourse roof','roof',-46,3.85,146,43,.5,9,'#a3aa9b');
    box('left-bleacher-base','Left-center bleacher platform','platform',-40,.65,133,26,1.3,11,'#8e9d94');
    for(let row=0;row<6;row++)box(`left-bleachers-${row}`,'Left-center bleachers','bleachers',-40,1.45+row*.5,128.5+row*1.6,25,.6,1.65,'#bb8072',.34,.62);
    box('apple-hat','Home-run apple hat','pedestal',12,1.5,136,6.4,3,6.4,'#283a40');
    box('apple-brim','Home-run apple hat brim','pedestal',12,3.1,136,8,.35,8,'#344b4d');
    sphere('home-run-apple','Home-run apple','apple',12,5.1,136,2.5,'#b84434',.30,.64);
    for(let i=0;i<13;i++){
      const h=[3,5,2.8,6.8,4,8.4,5.7,3.5,7,5,3,6,4][i];
      box(`scoreboard-skyline-${i}`,'Scoreboard skyline','skyline',board.x-board.width/2+2+i*3.45,board.y+board.height/2+h/2,
        board.z,2.9,h,.75,'#285985',.44,.70);
    }
  }else if(park==='pnc'){
    // The real riverwalk and bridge are compressed into the scenic view. The
    // broad deck and piers are also solid landing/impact targets for long shots.
    box('clemente-bridge-deck','Clemente Bridge deck','bridge',70,12.5,205,260,1.5,8,'#c8aa49',.42,.75);
    for(const x of[-21,80,174]){
      box(`bridge-pier-${x}`,'Bridge pier','bridge',x,5.7,205,5.5,11.4,10,'#817e69');
      box(`bridge-tower-${x}`,'Bridge tower','bridge',x,24,205,2.8,24,4,'#d3b548');
    }
  }else{
    // Rounded solids form the bottle and glove; the visible silhouette uses
    // precisely these boxes/spheres, not a larger invisible bounding box.
    for(let i=0;i<3;i++)sphere(`fan-bottle-body-${i}`,'Fan Lot bottle','bottle',-87,10.2+i*3.2,119,3.7,'#699478',.37,.70);
    box('fan-bottle-neck','Fan Lot bottle neck','bottle',-87,22,119,3.2,6,3.2,'#699478');
    box('fan-bottle-cap','Fan Lot bottle cap','bottle',-87,25.25,119,4,.6,4,'#a74738');
    box('fan-bottle-foundation','Bottle terrace','platform',-87,2.875,119,11,5.75,10,'#8a816b');
    box('fan-bottle-plinth','Bottle platform','roof',-87,6.25,119,12,1,11,'#a39b7e');
    sphere('fan-glove-palm','Giant glove palm','glove',-57,13,136,4.6,'#a96f3d');
    sphere('fan-glove-thumb','Giant glove thumb','glove',-62,15,136,2.3,'#b98249');
    for(let i=0;i<4;i++){
      const x=-60+i*2.1,top=[20,22,22.5,21][i];
      box(`fan-glove-finger-${i}`,'Giant glove finger','glove',x,(top+14)/2,137,1.8,top-14,2.6,'#a96f3d');
      sphere(`fan-glove-tip-${i}`,'Giant glove fingertip','glove',x,top,137,1.1,'#b77b44');
    }
    box('fan-glove-foundation','Glove terrace','platform',-57,4.2,136,15,8.4,11,'#8c775c');
    box('fan-glove-plinth','Glove platform','roof',-57,8.9,136,16,1,12,'#b09b79');
    box('fan-lot-terrace','Fan Lot terrace','platform',-73,1.8,128,39,3.6,12,'#a18b6d');
    for(const [i,[x,z]] of[[130,145],[177,190],[-70,238]].entries())
      box(`sailboat-hull-${i}`,'Boat hull','boat',x,.6,z,10,1.2,3,'#d5d6c1',.27,.58);
    for(let i=0;i<4;i++){
      const x=96+i*8,z=114+i%2*9;
      box(`cove-kayak-${i}`,'Cove kayak','boat',x,.23,z,3.4,.45,.7,['#bb6742','#e0bb5b','#708a52','#d3a16b'][i],.23,.52);
      sphere(`cove-kayaker-${i}`,'Kayaker','spectator',x,.7,z,.33,'#405865',.15,.45);
    }
  }
  return frozen(props);
}

function makeOriginalStadiumExterior(park) {
  const props = [], meta = PARKS[park], board = meta.stadium.board;
  const box = (name, label, kind, x, y, z, width, height, depth, color, restitution = .40, friction = .70) =>
    props.push(frozen({id:`${park}-${name}`,label,kind,shape:'box',x,y,z,width,height,depth,color,restitution,friction}));
  const palette = {
    cascade:{wall:'#806d54',roof:'#3c6157',seat:'#678471',height:7.2,label:'Cedar pavilion'},
    mesa:{wall:'#c3966c',roof:'#9e674c',seat:'#ae8863',height:8.4,label:'Sandstone pavilion'},
    tidewater:{wall:'#dcc4b3',roof:'#629d9b',seat:'#79a8a3',height:6.8,label:'Art-deco pavilion'},
  }[park];
  box('scoreboard','Scoreboard','scoreboard',board.x,board.y,board.z,board.width,board.height,board.depth,meta.palette.wall,.50,.78);
  const boardBottom = board.y-board.height/2;
  for(const side of[-1,1])box(`scoreboard-leg-${side}`,'Scoreboard support','post',board.x+side*board.width*.36,boardBottom/2,board.z,
    .8,boardBottom,1.2,meta.stadium.deck);
  // These pavilions and terraces are solid in both pictures and post-fence
  // flight. Placement clears every wall corner, including asymmetric gaps.
  for(const [i,angle] of[-.53,.54].entries()) {
    const p=exteriorPosition(park,angle,13,25,15),h=palette.height;
    box(`pavilion-${i}`,palette.label,'building',p.x,h/2,p.z,24,h,14,palette.wall,.35,.72);
    box(`pavilion-roof-${i}`,`${palette.label} roof`,'roof',p.x,h+.23,p.z,25,.46,15,palette.roof,.43,.72);
    for(let row=0;row<4;row++)box(`pavilion-terrace-${i}-${row}`,'Terrace seats','bleachers',p.x,h+.7+row*.65,p.z+2+row*1.7,
      20,.48,1.6,palette.seat,.34,.62);
  }
  const terrace=exteriorPosition(park,park==='tidewater'?-.27:.20,25,29,15);
  for(let row=0;row<4;row++) {
    const h=1.5+row*1.1;
    box(`outfield-terrace-${row}`,'Outfield terrace','bleachers',terrace.x,h/2,terrace.z-5+row*3.7,28,h,3.7,palette.seat,.34,.62);
  }
  const eyeZ=fieldRadius(0,park)+4.8;
  box('batter-eye','Center-field batter backdrop','backdrop',0,4,eyeZ,17,8,.8,
    park==='mesa'?'#3d4840':park==='tidewater'?'#204e4d':'#183e35',.32,.70);
  return frozen(props);
}

function makeExteriorProps(park) {
  if(PARKS[park].original&&PARKS[park].stadium)return makeOriginalStadiumExterior(park);
  if(PARKS[park].stadium)return makeRealParkExterior(park);
  const props = [], neighborhood = ['maple', 'sandlot', 'schoolyard'].includes(park);
  const addBox = (id, label, kind, position, y, width, height, depth, color, restitution = .40, friction = .70) =>
    props.push(frozen({ id, label, kind, shape: 'box', ...position, y, width, height, depth, color, restitution, friction }));
  for (const [index, angle] of [-.49, .46].entries()) {
    const width = neighborhood ? 15 : 18, depth = neighborhood ? 10 : 11;
    const position = exteriorPosition(park, angle, neighborhood ? 10 : 12, width + 1, depth + 1);
    const height = neighborhood ? park === 'maple' ? 4.4 : park === 'sandlot' ? 7.4 : 8.2
      : Math.max(5.4, fenceHeight(angle, park) + 1.3);
    const label = neighborhood ? park === 'maple' ? 'Backyard shed' : park === 'sandlot' ? 'Warehouse' : 'School annex'
      : park === 'wrigley' ? 'Rooftop seats' : park === 'fenway' ? 'Outfield terrace' : 'Grandstand';
    const baseColor = neighborhood ? park === 'maple' ? '#a88c67' : park === 'sandlot' ? '#86664e' : '#9e6954'
      : park === 'wrigley' ? '#986c57' : '#425f55';
    addBox(`${park}-exterior-${index}`, label, 'building', position, height / 2, width, height, depth, baseColor, .35, .70);
    addBox(`${park}-roof-${index}`, `${label} roof`, 'roof', position, height + .20, width + 1, .40, depth + 1,
      neighborhood ? '#59665e' : '#68857b', .45, .72);
  }
  // A center-field terrace provides a broad, visible landing surface beyond the
  // scoreboards. Its three steps are the same volumes used for collision.
  const terrace = exteriorPosition(park, .08, 25, 23, 14);
  const terraceBase = neighborhood ? 1.0 : Math.max(2.0, fenceHeight(.08, park) + .5);
  for (let row = 0; row < 3; row++) {
    const h = terraceBase + row * .75;
    addBox(`${park}-terrace-${row}`, neighborhood ? 'Picnic terrace' : 'Outfield bleachers', 'bleachers',
      { x: terrace.x, z: terrace.z - 4 + row * 4 }, h / 2, 23, h, 4, neighborhood ? '#a18b68' : '#718d80', .35, .62);
  }
  // Tall, narrow signage occupies a separate lane rather than hiding a roof.
  const sign = exteriorPosition(park, -.21, 18, 11, .7), signHeight = Math.max(7, fenceHeight(-.21, park) + 4);
  addBox(`${park}-sign`, neighborhood ? 'Park sign' : 'Outfield sign', 'sign', sign, signHeight, 11, 3.6, .7,
    park === 'wrigley' ? '#344f3e' : '#31525e', .52, .78);
  for (const dx of [-4.5, 4.5]) addBox(`${park}-sign-post-${dx}`, 'Sign support', 'post',
    { x: sign.x + dx, z: sign.z }, (signHeight - 1.8) / 2, .24, signHeight - 1.8, .24, '#686659', .38, .70);
  if (neighborhood) for (const [index, angle] of [-.68, .67].entries()) {
    const position = exteriorPosition(park, angle, 15, 10, 10);
    addBox(`${park}-tree-trunk-${index}`, 'Tree trunk', 'trunk', position, 3.8, .72, 7.6, .72, '#786147', .27, .56);
    props.push(frozen({ id: `${park}-tree-${index}`, label: 'Tree canopy', kind: 'tree', shape: 'sphere',
      ...position, y: 8.1, radius: 4.5, color: '#4c7344', restitution: .16, friction: .39 }));
  }
  return frozen(props);
}

const EXTERIOR_PROPS = frozen(Object.fromEntries(PARK_IDS
  .map(park => [park, makeExteriorProps(park)])));

/** Geometry centers are world coordinates; boxes use full width/height/depth. */
export function getExteriorProps(park = 'harbor') { return EXTERIOR_PROPS[resolveParkId(park)]; }

// Older park art used renderer-local boxes. These silhouettes now have one
// definition, including their previously nonphysical roofs and scoreboards.
function legacyProps(park) {
  const props = [];
  const box = (name, label, x, y, z, width, height, depth, color, kind = 'solid') =>
    props.push(frozen({ id: `${park}-legacy-${name}`, label, shape: 'box', kind,
      x, y, z, width, height, depth, color, restitution: .38, friction: .70 }));
  const tree = (name, x, z, radius) => {
    props.push(frozen({ id: `${park}-legacy-${name}-trunk`, label: 'Tree trunk', shape: 'cylinder', kind: 'trunk',
      x, y: 3.8, z, radius: .55, height: 7.6, color: '#776047', restitution: .27, friction: .56 }));
    for (const [i, dx, y, dz, rx, ry, rz] of [[0, 0, 8.7, 0, radius, radius * .85, radius],
      [1, radius * .4, 10.3, -.9, radius * .72, radius * .70, radius * .75]])
      props.push(frozen({ id: `${park}-legacy-${name}-crown-${i}`, label: 'Tree canopy', shape: 'ellipsoid', kind: 'tree',
        x: x + dx, y, z: z + dz, radiusX: rx, radiusY: ry, radiusZ: rz,
        color: i ? '#547b43' : '#426a3e', restitution: .16, friction: .39 }));
  };
  if (park === 'fenway') {
    const wall = getWallSegments(park)[0];
    for (let i = 0; i < 5; i++) {
      const t = .10 + i * .18, x = wall.a.x + (wall.b.x - wall.a.x) * t + wall.normal.x * 17;
      const z = wall.a.z + (wall.b.z - wall.a.z) * t + wall.normal.z * 17, h = 8.4 + i % 2 * 2.1;
      box(`lansdowne-${i}`, 'Lansdowne building', x, h / 2, z, 12, h, 11, i % 2 ? '#79503f' : '#8b5c45');
      box(`lansdowne-roof-${i}`, 'Lansdowne roof', x, h + .175, z, 12.6, .35, 11.6, '#314d41', 'roof');
    }
  }
  if (park === 'wrigley') for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
    const x = side * (42 + i * 12), z = 125 - i * 8, h = 8 + i % 3 * 1.3;
    box(`rooftop-${side}-${i}`, 'Rooftop building', x, h / 2, z, 10, h, 12, i % 2 ? '#9b6954' : '#886449');
    box(`rooftop-roof-${side}-${i}`, 'Neighborhood rooftop', x, h + .25, z, 11, .5, 13, '#35453e', 'roof');
    for (let row = 0; row < 3; row++) box(`rooftop-seat-${side}-${i}-${row}`, 'Rooftop seats', x, h + .8 + row * .65,
      z + row * 1.1, 8, .24, .8, '#53766a', 'bleachers');
  }
  if (park === 'maple') {
    for (let i = 0; i < 5; i++) {
      const x = -70 + i * 34, z = 108 + i % 2 * 9, h = 5 + i % 2 * 1.7;
      box(`house-${i}`, 'Neighborhood house', x, h / 2, z, 19, h, 13, ['#c1af8b', '#93a8a1', '#b8a391'][i % 3]);
      box(`house-roof-${i}`, 'House roof', x, h + .7, z, 21, 1.4, 15, '#59635d', 'roof');
      box(`porch-${i}`, 'House porch', x, .2, z - 9, 12, .4, 5, '#765f49');
    }
    tree('yard-tree-0', -80, 75, 8); tree('yard-tree-1', 70, 75, 8);
    tree('yard-tree-2', -18, 108, 6); tree('yard-tree-3', 38, 119, 7);
    box('shed', 'Garden shed', 59, 2.1, 63, 7, 4.2, 5, '#987747');
    box('shed-roof', 'Garden shed roof', 59, 4.375, 63, 8, .35, 6, '#655848', 'roof');
  }
  if (park === 'sandlot') {
    box('warehouse', 'Railway warehouse', 55, 6, 119, 42, 12, 18, '#8c735f');
    box('warehouse-roof', 'Warehouse roof', 55, 12.2, 119, 44, .4, 20, '#5c6965', 'roof');
    for (let i = 0; i < 3; i++) {
      const x = 15 - i * 31;
      box(`boxcar-${i}`, 'Railway boxcar', x, 3.8, 127.5, 27, 5.8, 5, i % 2 ? '#99714d' : '#7b5345');
      box(`boxcar-base-${i}`, 'Boxcar underframe', x, .9, 127.5, 25, .7, 5.3, '#574d41');
    }
    tree('yard-tree-0', -78, 97, 5); tree('yard-tree-1', 91, 63, 6);
  }
  if (park === 'schoolyard') {
    box('school', 'School building', -21, 6.5, 113, 73, 13, 16, '#a06c55');
    box('school-roof', 'School roof', -21, 13.3, 113, 75, .6, 18, '#716a58', 'roof');
    box('school-entry', 'School entrance', -21, 1.8, 103.5, 6, 3.6, 2, '#87735a');
    tree('yard-tree-0', -82, 84, 7); tree('yard-tree-1', 82, 82, 6);
  }
  if (PARKS[park].neighborhood) {
    const z = fieldRadius(0, park) + 7;
    box('scoreboard', 'Scoreboard', 0, 6.2, z, 17, 6.5, .45, '#324c3e', 'scoreboard');
    for (const x of [-7, 7]) box(`scoreboard-leg-${x}`, 'Scoreboard support', x, 3, z, .35, 6, .35, '#665b44', 'post');
    box('backdrop', 'Center-field batter backdrop', 0, 2, z - 2, 18, 4, .3, '#2c4836', 'backdrop');
  } else if (park === 'harbor' || park === 'wrigley') {
    box('scoreboard', 'Scoreboard', 0, 11.5, 122, 31, 14, 1.8, '#263c39', 'scoreboard');
    box('scoreboard-cap', 'Scoreboard crown', 0, 18.7, 122, 32, .6, 2, '#decda6');
    for (const x of [-16, 16]) box(`scoreboard-leg-${x}`, 'Scoreboard support', x, 9, 122, .7, 18, .7, '#465b4b', 'post');
  }
  if (!PARKS[park].neighborhood && !PARKS[park].stadium) {
    const z = park === 'harbor' ? 117 : Math.max(...getWallSegments(park).flatMap(w => [w.a.z, w.b.z])) + 2;
    box('batter-eye', 'Center-field batter backdrop', 0, 4.7, z, 25, 8.2, .8, '#142d29', 'backdrop');
  }
  return frozen(props);
}

const LEGACY_PROPS = frozen(Object.fromEntries(PARK_IDS.map(id => [id, legacyProps(id)])));
export function getLegacyExteriorProps(park = 'harbor') { return LEGACY_PROPS[resolveParkId(park)]; }

// Outfield bleacher treads used to differ by renderer and had no collision.
// Keep the WebGL row geometry, with one static set for both pictures/physics.
function outfieldStandSurfaces(park) {
  if (PARKS[park].neighborhood || PARKS[park].stadium?.openOutfield) return frozen([]);
  const props = [], pi = Math.PI;
  const radiusAt = angle => {
    if (Math.abs(angle) <= pi / 4) return fieldRadius(angle, park) + 5;
    const corner = park === 'harbor' ? 110 : fieldRadius(Math.sign(angle) * pi / 4, park) + 5;
    const t = Math.max(0, Math.min(1, (Math.abs(angle) - pi / 4) / (pi * .53)));
    return corner + ((park === 'harbor' ? 36 : 31) - corner) * t;
  };
  const at = (angle, radius, y) => frozen({ x: Math.sin(angle) * radius, y, z: Math.cos(angle) * radius });
  const surface = (id, points, color) => props.push(frozen({ id: `${park}-outfield-stand-${id}`, label: 'Outfield seating',
    shape: 'polygon', kind: 'bleachers', points: frozen(points), color, restitution: .32, friction: .62 }));
  if(park==='yankee'){
    // Keep the eye clear at center. The sections beside it step back to
    // accommodate the bullpens. Both renderers seat fans on these treads.
    for(const [i,wall] of getWallSegments(park).entries()){
      if(Math.min(Math.abs(wall.a.x),Math.abs(wall.b.x))<10)continue;
      const bullpen=Math.min(Math.abs(wall.a.x),Math.abs(wall.b.x))<20;
      const start=bullpen?12:2,rows=bullpen?14:17,firstY=bullpen?5:3.35;
      const seat=(p,row,y)=>{
        const k=1+(start+row*1.26)/Math.hypot(p.x,p.z);
        return frozen({x:p.x*k,y,z:p.z*k});
      };
      for(let row=0;row<rows;row++){
        const y=firstY+row*.62,a=seat(wall.a,row,y),b=seat(wall.b,row,y);
        surface(i+'-'+row+'-tread',[a,b,seat(wall.b,row+1,y),seat(wall.a,row+1,y)],row%2?'#213d64':'#314f71');
        const bottom=row===0?.03:y-.62;
        surface(i+'-'+row+'-riser',[seat(wall.a,row,bottom),seat(wall.b,row,bottom),b,a],row?'#2d4766':'#19335b');
      }
    }
    return frozen(props);
  }
  for (let segment = 0; segment < 100; segment++) {
    const start = -pi + segment / 100 * pi * 2, end = -pi + (segment + 1) / 100 * pi * 2;
    if (end <= -pi / 4 || start >= pi / 4) continue;
    const a = Math.max(-pi / 4, start), b = Math.min(pi / 4, end), middle = (a + b) / 2;
    const rows = park === 'fenway' && middle <= -8 * pi / 180 && middle >= -pi / 4 - 1e-9 ? 3 : 12;
    const base = ['fenway', 'wrigley'].includes(park) ? fenceHeight(middle, park) + .25 : 1.6;
    for (let row = 0; row < rows; row++) {
      const r0 = radiusAt(a) + row * 1.15, r1 = radiusAt(b) + row * 1.15, y = base + row * .58;
      const color = row % 3 ? '#3b514b' : '#536258';
      surface(`${segment}-${row}-tread`, [at(a, r0, y), at(b, r1, y), at(b, r1 + 1.15, y), at(a, r0 + 1.15, y)], color);
      surface(`${segment}-${row}-riser`, [at(a, r0, y - .58), at(b, r1, y - .58), at(b, r1, y), at(a, r0, y)], color);
    }
  }
  return frozen(props);
}
const STAND_SURFACES = frozen(Object.fromEntries(PARK_IDS.map(id => [id, outfieldStandSurfaces(id)])));
export function getOutfieldStandSurfaces(park = 'harbor') { return STAND_SURFACES[resolveParkId(park)]; }
