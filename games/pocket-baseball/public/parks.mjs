/**
 * Shared, presentation-independent ballpark geometry. World units are metres.
 * Fenway's published distances are exact anchors; intervening corners are a
 * deliberately simplified outline, not a survey of the real park.
 * Sources: mlb.com/redsox/ballpark/facts-figures and /ballpark/tours.
 */
export const FEET_TO_METRES = 0.3048;
export const FENCE_HEIGHT = 3.2;
const QUARTER = Math.PI / 4;
const radians = degrees => degrees * Math.PI / 180;
const point = (degrees, feet) => {
  const angle = radians(degrees), radius = feet * FEET_TO_METRES;
  return Object.freeze({ x: Math.sin(angle) * radius, z: Math.cos(angle) * radius });
};
const cross = (a, b) => a.x * b.z - a.z * b.x;
const subtract = (a, b) => ({ x: a.x - b.x, z: a.z - b.z });
const atRay = (a, b, angle) => {
  const direction = { x: Math.sin(angle), z: Math.cos(angle) }, edge = subtract(b, a);
  return cross(a, edge) / cross(direction, edge);
};
const splitAtAngle = (a, b, degrees) => {
  const angle = radians(degrees), radius = atRay(a, b, angle);
  return Object.freeze({ x: Math.sin(angle) * radius, z: Math.cos(angle) * radius });
};
const segment = (a, b, height, zone) => {
  const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
  return Object.freeze({ a, b, height, zone, length,
    normal: Object.freeze({ x: -dz / length, z: dx / length }) });
};
const anchor = (label, feet, degrees) => Object.freeze({ label, feet, angle: radians(degrees) });

const left = point(-45, 310), leftCenter = point(-8, 379), center = point(0, 390);
const triangle = point(8, 420), rightCenter = point(22, 380), right = point(45, 302);
const bullpenStart = splitAtAngle(triangle, rightCenter, 13);
const rightCorner = point(37, 335), shortFence = splitAtAngle(rightCorner, right, 41);
const fenwaySegments = Object.freeze([
  segment(left, leftCenter, (37 + 2 / 12) * FEET_TO_METRES, 'monster'),
  segment(leftCenter, center, 17 * FEET_TO_METRES, 'center'),
  segment(center, triangle, 17 * FEET_TO_METRES, 'triangle'),
  segment(triangle, bullpenStart, 17 * FEET_TO_METRES, 'triangle'),
  segment(bullpenStart, rightCenter, 5 * FEET_TO_METRES, 'bullpen'),
  segment(rightCenter, rightCorner, 5 * FEET_TO_METRES, 'bullpen'),
  segment(rightCorner, shortFence, 4 * FEET_TO_METRES, 'right'),
  segment(shortFence, right, 3 * FEET_TO_METRES, 'right'),
]);
const harborSegments = Object.freeze(Array.from({ length: 96 }, (_, i) => {
  const a = -QUARTER + i / 96 * Math.PI / 2, b = -QUARTER + (i + 1) / 96 * Math.PI / 2;
  const radius = angle => 105 + 10 * Math.cos(2 * angle);
  return segment(Object.freeze({ x: Math.sin(a) * radius(a), z: Math.cos(a) * radius(a) }),
    Object.freeze({ x: Math.sin(b) * radius(b), z: Math.cos(b) * radius(b) }), FENCE_HEIGHT, 'harbor');
}));

const outline = (rows, zone) => {
  const points = rows.map(([angle, feet]) => point(angle, feet));
  return Object.freeze(points.slice(0, -1).map((p, i) => segment(p, points[i + 1], rows[i][2] * FEET_TO_METRES, zone)));
};
// Wrigley's published markers are anchors; angles and wall height are playable
// approximations. The three neighborhood fields are original game designs.
// Source: https://www.mlb.com/cubs/ballpark/information/history
const wrigleySegments = outline([[-45,355,11.5],[-22.5,368,11.5],[0,400,11.5],[22.5,368,11.5],[45,353,11.5]], 'ivy');
const mapleSegments = outline([[-45,250,5],[-22,280,5],[0,300,5],[24,255,4],[45,230,4]], 'wood');
const sandlotSegments = outline([[-45,285,7],[-25,315,8],[-5,350,8],[9,335,6],[28,295,6],[45,265,6]], 'sandlot');
const schoolyardSegments = outline([[-45,250,17],[-18,285,17],[0,305,9],[25,290,7],[45,278,7]], 'brick');
// Real-park distances are measured anchors; the intervening angles and building
// masses are compact, playable interpretations rather than architectural surveys.
// Shea's late-era dimensions: andrewclem.com/Baseball/Dimensions.html.
// Historical art reference: metsheritage.com/collection/a-day-at-shea/.
// PNC: mlb.com/pirates/ballpark/ground-rules (including the 410-foot notch).
// Oracle: mlb.com/giants/ballpark/information/guide (current 415-foot alley).
// Shea's outfield has a rounded crown and shoulders, not four straight faces
// meeting at a pointed center. A symmetric convex arch fits the distance
// markers; its intervening shape is a playable approximation of the aerial
// field plan: commons.wikimedia.org/wiki/File:SheaStadiumBaseballFieldDimensions.svg.
// The same short faces drive rendering, warning-track paint and wall contacts.
const sheaSegments = (() => {
  const corner = point(45,338), alley = point(22.5,371), centerZ = 410*FEET_TO_METRES;
  const cornerX2 = corner.x*corner.x, alleyX2 = alley.x*alley.x;
  const fourth = ((centerZ-corner.z)/cornerX2-(centerZ-alley.z)/alleyX2)/(cornerX2-alleyX2);
  const second = (centerZ-alley.z)/alleyX2-fourth*alleyX2;
  const arch = x => Object.freeze({x,z:centerZ-second*x*x-fourth*x*x*x*x});
  const xAnchors = [-corner.x,-alley.x,0,alley.x,corner.x], points = [];
  for(let span=0;span<xAnchors.length-1;span++)for(let step=0;step<24;step++) {
    const x=xAnchors[span]+(xAnchors[span+1]-xAnchors[span])*step/24;
    points.push(arch(x));
  }
  points.push(arch(corner.x));
  return Object.freeze(points.slice(0,-1).map((a,i)=>segment(a,points[i+1],8*FEET_TO_METRES,'shea-blue')));
})();
// Modern Bronx park. Distances and 8½-to-8-foot fence from the Yankees
// media guide, "Yankee Stadium by the Numbers" (p. 343). The right-field
// run is straighter than the rounded left. Angles, the intermediate knots
// and small steps in the taper are approximations used by both pictures.
// https://img.mlbstatic.com/mlb-images/image/upload/fl_attachment/mlb/rk3pkpfhaxeqtyercyov.pdf
const yankeeSegments = outline([
  [-45,318,8.5],[-38,340,8.5],[-32,361,8.5],[-25,379,8.5],[-14.5,399,8.5],
  [-5,408,8.5],[0,408,8.5],[5,408,8.5],[17,385,8.4],[26,355,8.3],
  [33,336,8.15],[39,323,8],[45,314,8],
], 'bronx-blue');
const pncSegments = outline([[-45,325,6],[-24,389,6],[-11,410,10],[0,399,10],[15,385,21],[26,375,21],[45,320,21]], 'pnc');
const oracleSegments = outline([[-45,339,8],[-28,354,8],[-11,399,8],[0,391,8],[15,415,8],[28,365,24],[45,309,24]], 'oracle');

// Original parks: asymmetric field plans and wall heights are deliberate game
// designs. They are not replicas of the real clubs' ballparks in these cities.
const cascadeSegments = outline([[-45,326,8],[-24,378,8],[-8,406,8],[0,408,12],[16,388,12],[33,350,16],[45,318,16]], 'cascade');
const mesaSegments = outline([[-45,338,12],[-26,382,12],[-9,410,8],[0,402,8],[20,360,6],[45,315,6]], 'mesa');
const tidewaterSegments = outline([[-45,330,8],[-27,382,8],[-13,418,12],[0,400,12],[22,370,6],[45,322,6]], 'tidewater');

const stadium = (values, board) => Object.freeze({
  openOutfield:true, batterEye:false, ...values,
  rowColors:Object.freeze(values.rowColors),
  // Board center, including x, is in ENGINE coordinates. Both renderers mirror
  // x once. The identical box is a post-fence home-run collision surface.
  board:Object.freeze({depth:1.2, ...board}),
});

export const PARKS = Object.freeze({
  harbor: Object.freeze({
    id: 'harbor', label: 'Harbor Field', shortName: 'HARBOR FIELD',
    description: 'A waterfront grandstand above ferry docks, harbor cranes, and a suspension bridge.',
    dimensionSummary: 'LF 344 · CF 377 · RF 344 ft', maxRadius: 115,
    dimensions: Object.freeze([anchor('Left field', 105 / FEET_TO_METRES, -45), anchor('Center field', 115 / FEET_TO_METRES, 0), anchor('Right field', 105 / FEET_TO_METRES, 45)]),
  }),
  fenway: Object.freeze({
    id: 'fenway', label: 'Fenway Park', shortName: 'FENWAY PARK',
    description: 'The Green Monster towers over left. Look for the ladder, the hand-set score and the lights over Lansdowne Street.',
    city:'Boston',character:'Low drives can kick back off the Monster. Right field drops to just three feet near the pole.',
    palette:Object.freeze({grass:'#285834',stripe:'#356a3d',dirt:'#ae7049',wall:'#255a46',sky:'#11223f',horizon:'#83505a'}),
    dimensionSummary: 'LF 310 · LC 379 · CF 390 · Triangle 420 · RC 380 · RF 302 ft',
    maxRadius: 420 * FEET_TO_METRES,
    dimensions: Object.freeze([anchor('Left field', 310, -45), anchor('Left-center', 379, -8),
      anchor('Center field', 390, 0), anchor('Deep center', 420, 8),
      anchor('Deep right', 380, 22), anchor('Right field', 302, 45)]),
  }),
  wrigley: Object.freeze({
    id:'wrigley', label:'Wrigley Field', shortName:'WRIGLEY FIELD', style:'wrigley',
    description:'The clock rises over the ivy, with rooftop seats and light towers framing the bleachers.',
    city:'Chicago',character:'The corners play deep, while the alleys swing inward toward the foul lines.',
    dimensionSummary:'LF 355 · LC 368 · CF 400 · RC 368 · RF 353 ft', maxRadius:400 * FEET_TO_METRES,
    dimensions:Object.freeze([anchor('Left field',355,-45),anchor('Left-center',368,-22.5),anchor('Center field',400,0),anchor('Right-center',368,22.5),anchor('Right field',353,45)]),
    palette:Object.freeze({grass:'#527f43',stripe:'#618b4c',dirt:'#b68a5b',wall:'#2f633b',sky:'#5380a1',horizon:'#d9c597'}),
  }),
  maple: Object.freeze({
    id:'maple', label:'Maple Yard', shortName:'MAPLE YARD', style:'backyard', neighborhood:true,
    description:'Porches, garden rows, a treehouse, picnic tables, and a tire swing beyond a short picket fence.',
    dimensionSummary:'LF 250 · CF 300 · RF 230 ft', maxRadius:300 * FEET_TO_METRES,
    dimensions:Object.freeze([anchor('Left field',250,-45),anchor('Center field',300,0),anchor('Right field',230,45)]),
    palette:Object.freeze({grass:'#678747',stripe:'#729450',dirt:'#b79b6c',wall:'#b29970',sky:'#6599b6',horizon:'#e1d8b4'}),
  }),
  sandlot: Object.freeze({
    id:'sandlot', label:'Railway Sandlot', shortName:'RAILWAY SANDLOT', style:'sandlot', neighborhood:true,
    description:'Weathered rail cars, loading doors, a water tower, and a steel railway bridge over a dusty lot.',
    dimensionSummary:'LF 285 · Deep LC 350 · RF 265 ft', maxRadius:350 * FEET_TO_METRES,
    dimensions:Object.freeze([anchor('Left field',285,-45),anchor('Deep left-center',350,-5),anchor('Right field',265,45)]),
    palette:Object.freeze({grass:'#817a4e',stripe:'#8c8457',dirt:'#b9a17a',wall:'#6a7165',sky:'#756b84',horizon:'#e7b680'}),
  }),
  schoolyard: Object.freeze({
    id:'schoolyard', label:'Schoolyard Commons', shortName:'SCHOOLYARD', style:'schoolyard', neighborhood:true,
    description:'A brick campus and clock, painted basketball court, playground mural, and climbing frame.',
    dimensionSummary:'LF 250 · CF 305 · RF 278 ft', maxRadius:305 * FEET_TO_METRES,
    dimensions:Object.freeze([anchor('Left field',250,-45),anchor('Center field',305,0),anchor('Right field',278,45)]),
    palette:Object.freeze({grass:'#537e60',stripe:'#5e8b6b',dirt:'#b4936d',wall:'#9e6652',sky:'#608aab',horizon:'#d7c9ac'}),
  }),
  shea: Object.freeze({
    id:'shea', label:'Old Shea Stadium', shortName:'SHEA STADIUM', style:'shea',
    description:'Four tiers wrap around home. From the plate, look for the skyline over the right-field scoreboard and the home run apple.',
    city:'Queens',character:'The blue wall bows out to 410 feet in center. Line drives to the gaps have room to roll.',
    dimensionSummary:'LF 338 · LC 371 · CF 410 · RC 371 · RF 338 ft', maxRadius:410 * FEET_TO_METRES,
    dimensions:Object.freeze([anchor('Left field',338,-45),anchor('Left-center',371,-22.5),anchor('Center field',410,0),anchor('Right-center',371,22.5),anchor('Right field',338,45)]),
    palette:Object.freeze({grass:'#547e46',stripe:'#648b50',dirt:'#b88a5e',wall:'#285c98',sky:'#5986ad',horizon:'#d7c7aa'}),
    stadium:stadium({seat:'#e89943',deck:'#a5aaa3',rowColors:['#e69443','#3e6e9f','#5c8b63','#c85d50'],foulPole:'#ee8e35',lights:false},
      {x:43,y:19,z:132,width:53,height:25}),
  }),
  yankee: Object.freeze({
    id:'yankee', label:'Yankee Stadium', shortName:'YANKEE STADIUM', style:'yankee',
    city:'The Bronx, NY', lighting:'AFTERNOON GAME',
    description:'Navy decks under the white frieze, Monument Park in center and the elevated 4 train beyond right field.',
    character:'Pull one down the right-field line for a shot at the short porch. The same drive can die in the 399-foot left-center gap.',
    landmarks:Object.freeze(['White roof frieze','Monument Park','Center-field video board','Short porch']),
    dimensionSummary:'LF 318 · LC 399 · CF 408 · RC 385 · RF 314 ft', maxRadius:408 * FEET_TO_METRES,
    dimensions:Object.freeze([anchor('Left field',318,-45),anchor('Left-center',399,-14.5),anchor('Center field',408,0),anchor('Right-center',385,17),anchor('Right field',314,45)]),
    palette:Object.freeze({grass:'#487e43',stripe:'#5c954e',dirt:'#ae7753',wall:'#193764',sky:'#548dc2',horizon:'#d4e5eb'}),
    stadium:stadium({openOutfield:false,seat:'#24476f',deck:'#a8afbb',rowColors:['#243f60','#1a3657','#314f73','#233e62'],foulPole:'#f5ca42',lights:false},
      {x:0,y:25,z:148,width:32.2,height:19.4}),
  }),
  pnc: Object.freeze({
    id:'pnc', label:'PNC Park', shortName:'PNC PARK', style:'pnc',
    description:'A riverfront interpretation with the yellow Clemente Bridge, downtown towers, limestone arches, and a tall right-field wall.',
    dimensionSummary:'LF 325 · LC 389 · Notch 410 · CF 399 · RC 375 · RF 320 ft', maxRadius:410 * FEET_TO_METRES,
    dimensions:Object.freeze([anchor('Left field',325,-45),anchor('Left-center',389,-24),anchor('North Side Notch',410,-11),anchor('Center field',399,0),anchor('Right-center',375,26),anchor('Right field',320,45)]),
    palette:Object.freeze({grass:'#4d7d50',stripe:'#5c8b59',dirt:'#b58a60',wall:'#244d42',sky:'#718da4',horizon:'#d9c5a6'}),
    stadium:stadium({seat:'#345d58',deck:'#bbac8e',rowColors:['#345d58','#3b665d','#3e695c'],foulPole:'#e5bc41',lights:true},
      {x:-50,y:20,z:132,width:35,height:17}),
  }),
  oracle: Object.freeze({
    id:'oracle', label:'Oracle Park', shortName:'ORACLE PARK', style:'oracle',
    description:'A bayside interpretation: brick right-field arcade, McCovey Cove, sailboats, and the oversized glove and bottle at the Fan Lot.',
    dimensionSummary:'LF 339 · LC 399 · CF 391 · Alley 415 · RF 309 ft', maxRadius:415 * FEET_TO_METRES,
    dimensions:Object.freeze([anchor('Left field',339,-45),anchor('Left power alley',354,-28),anchor('Left-center',399,-11),anchor('Center field',391,0),anchor('Triples alley',415,15),anchor('Right power alley',365,28),anchor('Right field',309,45)]),
    palette:Object.freeze({grass:'#4f7d57',stripe:'#5e8c61',dirt:'#b89068',wall:'#4a655a',sky:'#5b88a6',horizon:'#dcc4a0'}),
    stadium:stadium({seat:'#385e50',deck:'#b79a78',rowColors:['#355a4d','#426653','#365b51'],foulPole:'#dfb542',lights:true},
      {x:-14,y:21,z:146,width:40,height:18}),
  }),
  cascade: Object.freeze({
    id:'cascade', label:'Cascade Field', shortName:'CASCADE FIELD', style:'cascade', original:true,
    city:'Seattle', homeClubId:'evergreens', lighting:'COOL EVENING',
    description:'Cedar decks, open steel canopies, an evergreen grove, a rail viaduct, and a snow-capped mountain horizon.',
    character:'Deep center and a 16-foot right-field wall reward gap contact and make low drives rebound.',
    landmarks:Object.freeze(['Cedar pavilion','Evergreen grove','Rail viaduct','Cascade ridge']),
    dimensionSummary:'LF 326 · LC 406 · CF 408 · RC 388 · RF 318 ft', maxRadius:408 * FEET_TO_METRES,
    dimensions:Object.freeze([anchor('Left field',326,-45),anchor('Left-center',406,-8),anchor('Center field',408,0),anchor('Right-center',388,16),anchor('Right field',318,45)]),
    palette:Object.freeze({grass:'#416e53',stripe:'#507c5e',dirt:'#a98764',wall:'#274f49',sky:'#607c96',horizon:'#b6c3bd'}),
    stadium:stadium({seat:'#28594f',deck:'#868e80',rowColors:['#315c50','#426b5a','#547461'],foulPole:'#d6b956',lights:true},
      {x:-44,y:22,z:147,width:34,height:16}),
  }),
  mesa: Object.freeze({
    id:'mesa', label:'Mesa Grounds', shortName:'MESA GROUNDS', style:'mesa', original:true,
    city:'Phoenix', homeClubId:'firebirds', lighting:'DESERT SUNSET',
    description:'Sandstone terraces, copper shade roofs, a sunburst scoreboard, desert gardens, and layered canyon ridges.',
    character:'The low 315-foot right-field porch contrasts with a 410-foot left-center notch and taller left wall.',
    landmarks:Object.freeze(['Sandstone terrace','Copper sun canopy','Desert garden','Canyon ridge']),
    dimensionSummary:'LF 338 · LC notch 410 · CF 402 · RC 360 · RF 315 ft', maxRadius:410 * FEET_TO_METRES,
    dimensions:Object.freeze([anchor('Left field',338,-45),anchor('Left-center notch',410,-9),anchor('Center field',402,0),anchor('Right-center',360,20),anchor('Right field',315,45)]),
    palette:Object.freeze({grass:'#5a7843',stripe:'#68864c',dirt:'#be8659',wall:'#744d43',sky:'#886a81',horizon:'#efbd88'}),
    stadium:stadium({seat:'#705547',deck:'#c49d76',rowColors:['#704f48','#98704f','#b18a5c'],foulPole:'#e7c56a',lights:true},
      {x:41,y:19,z:139,width:35,height:17}),
  }),
  tidewater: Object.freeze({
    id:'tidewater', label:'Tidewater Park', shortName:'TIDEWATER PARK', style:'tidewater', original:true,
    city:'Miami', homeClubId:'tides', lighting:'COASTAL AFTERNOON',
    description:'Pastel art-deco pavilions, a turquoise wave terrace, palms, a broad marina, and a white waterfront promenade.',
    character:'A 418-foot left-center gap rewards speed; lower right-field walls invite liners and corner caroms.',
    landmarks:Object.freeze(['Wave terrace','Art-deco pavilions','Palm promenade','Marina']),
    dimensionSummary:'LF 330 · LC 418 · CF 400 · RC 370 · RF 322 ft', maxRadius:418 * FEET_TO_METRES,
    dimensions:Object.freeze([anchor('Left field',330,-45),anchor('Left-center',418,-13),anchor('Center field',400,0),anchor('Right-center',370,22),anchor('Right field',322,45)]),
    palette:Object.freeze({grass:'#4a8564',stripe:'#5a946d',dirt:'#c69c73',wall:'#29777b',sky:'#63a6ba',horizon:'#ead6b4'}),
    stadium:stadium({seat:'#468b91',deck:'#dfd3b9',rowColors:['#3a7d86','#70a5a4','#d3a0a0'],foulPole:'#edc86a',lights:false},
      {x:44,y:20,z:145,width:42,height:18}),
  }),
});

const SEGMENTS = Object.freeze({harbor:harborSegments,fenway:fenwaySegments,wrigley:wrigleySegments,maple:mapleSegments,sandlot:sandlotSegments,schoolyard:schoolyardSegments,shea:sheaSegments,yankee:yankeeSegments,pnc:pncSegments,oracle:oracleSegments,cascade:cascadeSegments,mesa:mesaSegments,tidewater:tidewaterSegments});

export function resolveParkId(id) {
  const candidate = typeof id === 'object' && id !== null ? id.id : id;
  return Object.hasOwn(PARKS, candidate) ? candidate : 'harbor';
}
export function getPark(id = 'harbor') { return PARKS[resolveParkId(id)]; }
export function getWallSegments(id = 'harbor') { return SEGMENTS[resolveParkId(id)]; }
function wallAtAngle(angle, id) {
  const bounded = Math.max(-QUARTER, Math.min(QUARTER, angle));
  const walls = getWallSegments(id);
  return walls.find(s => bounded <= Math.atan2(s.b.x, s.b.z) + 1e-10) || walls.at(-1);
}
export function fieldRadius(angle, id = 'harbor') {
  if (resolveParkId(id) === 'harbor') return 105 + 10 * Math.cos(2 * angle);
  const bounded = Math.max(-QUARTER, Math.min(QUARTER, angle));
  const wall = wallAtAngle(bounded, id);
  return atRay(wall.a, wall.b, bounded);
}
export function fenceHeight(angle, id = 'harbor') {
  if (resolveParkId(id) === 'harbor') return FENCE_HEIGHT;
  // The taller adjoining surface owns an exact height-step corner.
  const bounded = Math.max(-QUARTER, Math.min(QUARTER, angle));
  return Math.max(...getWallSegments(id).filter(s => bounded >= Math.atan2(s.a.x, s.a.z) - 1e-10 && bounded <= Math.atan2(s.b.x, s.b.z) + 1e-10).map(s => s.height));
}

/** Earliest outward crossing of a Fenway wall, including a corner contact. */
export function sweptParkWall(a, b, id = 'fenway') {
  const movement = subtract(b, a);
  let first = null;
  for (const wall of getWallSegments(id)) {
    const outward = movement.x * wall.normal.x + movement.z * wall.normal.z;
    if (outward <= 1e-12) continue;
    const edge = subtract(wall.b, wall.a), denominator = cross(movement, edge);
    if (Math.abs(denominator) < 1e-12) continue;
    const offset = subtract(wall.a, a);
    const t = cross(offset, edge) / denominator, u = cross(offset, movement) / denominator;
    if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) continue;
    if (!first || t < first.t - 1e-9) first = { t: Math.max(0, Math.min(1, t)), height: wall.height, normal: wall.normal, zone: wall.zone, outward };
    else if (Math.abs(t - first.t) <= 1e-9) {
      first.height = Math.max(first.height, wall.height);
      if (outward > first.outward) Object.assign(first, { normal: wall.normal, zone: wall.zone, outward });
    }
  }
  return first;
}
