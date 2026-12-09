/*
 * The dugout, March 1918.
 * A hand-composed scene in pixels: no image downloads, procedural scenery,
 * generated lettering, or per-frame texture generation. The material marks are
 * seeded so this place stays the same between visits.
 */

const WIDTH = 960;
const HEIGHT = 540;
const FRAME_TIME = 1000 / 25;

function random(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(1664525, value) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function makeCanvas(owner, width, height) {
  const surface = owner.ownerDocument?.createElement('canvas') ||
    (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, height) : null);
  if (!surface) throw new Error('A canvas document or OffscreenCanvas is required.');
  surface.width = width;
  surface.height = height;
  return surface;
}

function polygon(ctx, color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fill();
}

function line(ctx, color, width, points) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
  ctx.stroke();
}

function rect(ctx, color, x, y, width, height) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height));
}

function ellipse(ctx, color, x, y, rx, ry) {
  // Stepped ellipse edges are intentional: every object uses the same pixels.
  for (let row = -ry; row <= ry; row += 1) {
    const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - (row * row) / (ry * ry))));
    rect(ctx, color, x - span, y + row, span * 2, 1);
  }
}

function wood(ctx, x, y, width, height, seed, vertical = false, light = false) {
  const rng = random(seed);
  const colors = light
    ? ['#59563a', '#484932', '#373a2c', '#68603f', '#454431']
    : ['#30372e', '#242d26', '#414537', '#343a2d', '#1e2823'];
  const count = Math.floor(width * height / 175);
  for (let i = 0; i < count; i += 1) {
    const px = x + Math.floor(rng() * width);
    const py = y + Math.floor(rng() * height);
    const length = 2 + Math.floor(rng() * 15);
    rect(ctx, colors[i % colors.length], px, py,
      vertical ? 1 + (rng() > .85 ? 1 : 0) : Math.min(length, x + width - px),
      vertical ? Math.min(length, y + height - py) : 1);
  }
}

function wallPatina(ctx) {
  const rng=random(1131918);
  // Damp rises from the floor. These broad irregular shapes sit under the
  // object lighting, rather than resembling a uniform texture filter.
  for(let x=32;x<960;x+=43) {
    const top=302+Math.floor(rng()*54);
    polygon(ctx,'#223124',[[x,400],[x,top+23],[x+4,top+23],[x+4,top+8],[x+8,top+8],[x+9,top],[x+15,top+6],[x+18,top+27],[x+24,top+30],[x+24,top+15],[x+31,top+19],[x+37,top+40],[x+37,400]]);
    if(x<320||x>585) {
      // The sawn plank edge is brighter than its broad, weathered centre.
      const top2=135+Math.floor(rng()*38);
      line(ctx,x>585?'#756244':'#3d4837',1,[[x+2,top2],[x+3,top2+33],[x+1,top2+65],[x+3,top2+78]]);
      line(ctx,'#1e2d21',1,[[x+24,top2+2],[x+22,top2+15],[x+25,top2+31],[x+23,top2+40],[x+23,top2+69]]);
    }
  }
  // Oval knots with grain curving around them break the mechanical board grid.
  for(const [x,y,s] of [[198,238,1],[289,174,1],[610,170,1],[681,241,1],[786,228,1],[850,129,1],[907,251,1],[654,132,1]]) {
    ellipse(ctx,'#2b3221',x,y,4*s,9*s);
    ellipse(ctx,'#1e2a1d',x,y,2*s,4*s);
    line(ctx,'#6a5d3b',1,[[x+1,y-17],[x+6,y-7],[x+7,y+4],[x+2,y+16]]);
    line(ctx,'#43452d',1,[[x-1,y-22],[x-6,y-7],[x-5,y+8],[x,y+23]]);
    rect(ctx,'#81704a',x+3,y-4,1,6);
  }
  // Minute remnants of mud and old plaster are clustered by seams, not sprayed
  // across the entire image. Their shape belongs to the wall material.
  for(let i=0;i<140;i++) {
    const board=13+Math.floor(rng()*9),x=30+board*43+3+Math.floor(rng()*8),y=127+Math.floor(rng()*215);
    rect(ctx,i%4?'#494b32':'#6c6443',x,y,1+Math.floor(rng()*3),1+Math.floor(rng()*3));
  }
}

function trenchEarth(ctx) {
  const rng=random(3211918);
  // Wet clods, torn roots and compacted earth on the near trench sides.
  for(let i=0;i<260;i++) {
    const side=i%2, y=210+Math.floor(rng()*149),t=(y-210)/149;
    const left=side?525-t*18:374, span=side?29+t*3:35+t*15;
    const x=left+Math.floor(rng()*span);
    const color=['#364e3f','#4c5c48','#293e32','#60705a'][i%4];
    rect(ctx,color,x,y,2+Math.floor(rng()*6),1+Math.floor(rng()*3));
  }
  for(const points of [ [[382,213],[385,222],[383,233]],[[410,246],[415,253],[412,267]],[[548,225],[540,241],[543,251]],[[527,289],[521,299],[525,310]],[[399,299],[403,308],[400,321]] ]) {
    line(ctx,'#8b896a',1,points);
  }
  // Irregular puddles under the last duckboards reflect a narrow strip of sky.
  polygon(ctx,'#567267',[[420,355],[431,354],[430,358],[437,361],[434,365],[420,367],[415,364]]);
  line(ctx,'#8e9e8c',1,[[419,361],[429,359],[432,361]]);
  polygon(ctx,'#4d695d',[[495,331],[506,330],[504,335],[510,340],[506,347],[496,345]]);
  rect(ctx,'#869783',499,334,6,1);
}

function nail(ctx, x, y, lit = false) {
  rect(ctx, '#101b19', x, y, 3, 3);
  rect(ctx, lit ? '#8a7952' : '#51594a', x, y, 2, 1);
}

function sandbag(ctx, x, y, width, height, seed, shade = 0) {
  const colors = shade ? ['#424b3b', '#555c45', '#62664a'] : ['#606951', '#798064', '#85866a'];
  polygon(ctx, '#242e27', [[x+4,y+3],[x+width-5,y],[x+width+1,y+6],[x+width-1,y+height-4],[x+width-8,y+height],[x+7,y+height+1],[x-2,y+height-6],[x,y+7]]);
  polygon(ctx, colors[0], [[x+5,y+2],[x+width-8,y+1],[x+width-2,y+7],[x+width-4,y+height-5],[x+width-10,y+height-2],[x+8,y+height-2],[x+2,y+height-7],[x+2,y+7]]);
  line(ctx, colors[1], 2, [[x+7,y+4],[x+width-11,y+3],[x+width-5,y+7]]);
  line(ctx, '#394334', 1, [[x+5,y+height-6],[x+width-10,y+height-5],[x+width-5,y+height-8]]);
  const rng = random(seed);
  for (let i = 0; i < width * height / 28; i += 1) {
    const px = x+5+Math.floor(rng()*(width-12));
    const py = y+6+Math.floor(rng()*(height-14));
    rect(ctx, i%3 ? colors[1] : '#414b39', px, py, 1+(i%3===0), 1);
  }
  line(ctx, colors[2], 1, [[x+width-6,y+8],[x+width-8,y+height-8]]);
  for (let yy = y+7; yy < y+height-7; yy += 4) rect(ctx, '#343e31', x+width-6, yy, 2, 1);
}

function exterior(ctx) {
  // A narrow trench seen from underground. Duckboards, wire and blasted stumps
  // supply scale; the horizon is deliberately almost empty.
  const sky = ctx.createLinearGradient(0, 100, 0, 352);
  sky.addColorStop(0, '#7d9296');
  sky.addColorStop(.48, '#9baaa5');
  sky.addColorStop(1, '#405d59');
  rect(ctx, sky, 369, 106, 191, 267);
  polygon(ctx, '#6e8480', [[365,179],[404,177],[426,181],[455,173],[486,174],[512,179],[561,175],[563,243],[365,243]]);
  polygon(ctx, '#4f6861', [[366,207],[393,200],[412,201],[442,206],[465,197],[503,203],[555,196],[565,293],[362,293]]);
  polygon(ctx, '#2f4840', [[369,206],[398,210],[416,222],[426,270],[438,350],[367,367]]);
  polygon(ctx, '#344c40', [[536,199],[556,192],[568,371],[499,369],[509,274],[522,225]]);
  polygon(ctx, '#58645a', [[431,243],[502,242],[512,365],[416,365]]);
  polygon(ctx, '#69746a', [[451,239],[482,241],[496,369],[435,369]]);
  trenchEarth(ctx);
  // Revetment planks catch cold morning light.
  for (let y = 226; y < 355; y += 15) {
    const t=(y-226)/129;
    line(ctx, '#5a6754', 3, [[372,y],[411+t*13,y+4]]);
    line(ctx, '#1f3930', 2, [[373,y+4],[412+t*13,y+8]]);
    line(ctx, '#71806a', 2, [[525-t*14,y+2],[556,y-3]]);
  }
  line(ctx, '#253a32', 7, [[391,219],[406,357]]);
  line(ctx, '#89917a', 2, [[389,218],[404,357]]);
  line(ctx, '#253c32', 7, [[541,212],[522,365]]);
  line(ctx, '#73826a', 2, [[539,212],[520,365]]);
  for (let y = 253; y < 368; y += 13) {
    const t=(y-247)/120;
    const irregular=(y%4)-2;
    polygon(ctx, '#384d41', [[452-t*10,y+irregular],[479+t*14,y],[482+t*14,y+5],[451-t*11,y+6+irregular]]);
    line(ctx, '#8d9277', 1, [[450-t*9,y+irregular],[480+t*14,y]]);
    line(ctx, '#485c49', 1, [[453-t*9,y+3],[470+t*14,y+2]]);
    rect(ctx,'#263e32',456-t*6,y+1,2,2); rect(ctx,'#273f33',475+t*8,y+2,2,2);
  }
  // Drainage water and the final broken duckboard.
  line(ctx, '#a0aaa0', 1, [[438,304],[434,323],[431,337],[430,351]]);
  rect(ctx, '#8f9d91', 491, 329, 9, 1);
  rect(ctx, '#667e72', 486, 349, 15, 2);
  polygon(ctx, '#2b3930', [[429,364],[447,360],[450,366],[444,376],[424,373]]);
  // Split saplings and a small strand of wire, well before the doorway.
  line(ctx, '#354c48', 3, [[404,209],[403,173],[399,153],[399,144]]);
  line(ctx, '#354c48', 2, [[402,175],[414,162],[414,155]]);
  line(ctx, '#4c635d', 3, [[520,210],[520,153],[526,139],[527,126]]);
  line(ctx, '#4c635d', 2, [[522,157],[513,148],[511,137]]);
  line(ctx, '#405953', 1, [[372,183],[403,184],[435,180],[465,182],[497,177],[535,181],[557,178]]);
  line(ctx, '#465d58', 1, [[372,188],[403,189],[435,184],[465,187],[497,181],[535,185],[557,182]]);
  for (const [x,y] of [[385,184],[420,183],[449,181],[480,180],[510,179],[544,181]]) {
    line(ctx, '#405953', 1, [[x-2,y-3],[x+2,y+3]]);
    line(ctx, '#405953', 1, [[x-3,y+3],[x+2,y-2]]);
  }
  // Ground-level stubble and an abandoned stake soften the flat horizon.
  for(const [x,y] of [[378,195],[417,202],[429,202],[462,197],[492,202],[540,198],[550,197]]) {
    line(ctx,'#485f55',1,[[x,y+4],[x-1,y-6],[x+2,y-3],[x,y+3]]);
  }
  polygon(ctx,'#314b40',[[487,216],[490,214],[495,242],[492,243]]);
  // The uppermost earth lip is just visible under the roof.
  polygon(ctx, '#263d33', [[368,107],[560,105],[558,130],[549,124],[544,134],[533,126],[523,132],[506,128],[498,134],[480,130],[469,138],[451,131],[436,136],[425,126],[409,135],[396,128],[377,132]]);
}

function shell(ctx) {
  rect(ctx, '#17221e', 0, 0, WIDTH, HEIGHT);
  const wall = ctx.createLinearGradient(220,0,920,380);
  wall.addColorStop(0,'#111e1a'); wall.addColorStop(.6,'#403b2a'); wall.addColorStop(1,'#49402b');
  rect(ctx, wall, 0, 45, WIDTH, 365);
  // Individual wall boards, nail heads, split ends and uneven seams.
  for (let x = 30; x < 960; x += 43) {
    const seed=x*29;
    rect(ctx, x>560?(x%3?'#39392a':'#403b29'):(x%3 ? '#263026' : '#30372a'), x, 65, 39, 343);
    wood(ctx,x+1,68,36,335,seed,true,x>565);
    rect(ctx,'#131f19',x+39,64,4,345);
    rect(ctx,x>560?'#5e583c':'#394035',x+1,68,1,339);
    nail(ctx,x+8,112,x>565); nail(ctx,x+31,282,x>565);
    if(x%5===0) line(ctx,'#18271d',1,[[x+25,144],[x+21,174],[x+25,197],[x+23,213]]);
  }
  wallPatina(ctx);
  // Lateral support bands sit in front of the vertical boards.
  rect(ctx,'#16231a',0,100,960,22);
  rect(ctx,'#424734',0,101,960,4);
  wood(ctx,0,105,960,14,144,false,false);
  rect(ctx,'#1c291e',0,272,960,27);
  rect(ctx,'#53503a',0,273,960,3);
  wood(ctx,0,278,960,16,512,false,true);
  for(let x=24;x<960;x+=92) { nail(ctx,x,110,x>565); nail(ctx,x,282,x>565); }
  // Earth and hewn roof sleepers. Their vanishing direction establishes depth.
  polygon(ctx,'#101c19',[[0,0],[960,0],[960,90],[603,65],[313,88],[0,126]]);
  for (const [x1,x2] of [[-80,244],[65,355],[250,489],[454,634],[686,811],[920,997]]) {
    polygon(ctx,'#293125',[[x1,0],[x1+62,0],[x2+32,77],[x2,91]]);
    line(ctx,'#4b4b34',3,[[x1+62,0],[x2+32,77]]);
    line(ctx,'#111d17',6,[[x1,0],[x2,91]]);
    line(ctx,'#373d2a',1,[[x1+26,0],[x2+12,77]]);
  }
  polygon(ctx,'#1a261c',[[0,72],[960,58],[960,102],[0,135]]);
  polygon(ctx,'#454631',[[0,72],[960,58],[960,64],[0,80]]);
  line(ctx,'#0f1b16',5,[[0,132],[960,100]]);
  for(let x=14;x<960;x+=18) line(ctx,x%3?'#303724':'#555039',1,[[x,88+(960-x)*.028],[Math.min(x+13,960),87+(960-x)*.028]]);
  // Exterior opening and its substantial timber surround.
  rect(ctx,'#0a1715',343,101,239,298);
  exterior(ctx);
  polygon(ctx,'#1b2b20',[[338,88],[371,95],[379,390],[345,408],[338,355]]);
  polygon(ctx,'#4e533a',[[342,92],[354,94],[363,388],[349,395]]);
  polygon(ctx,'#273726',[[354,94],[371,95],[379,390],[363,390]]);
  wood(ctx,346,104,15,278,453,true,true);
  line(ctx,'#7a7651',2,[[343,102],[353,383]]);
  line(ctx,'#101f16',3,[[365,112],[369,193],[368,236],[374,381]]);
  polygon(ctx,'#273426',[[553,100],[581,90],[586,394],[558,392]]);
  polygon(ctx,'#5c593b',[[553,100],[562,97],[567,389],[558,392]]);
  wood(ctx,568,103,12,279,126,true,true);
  line(ctx,'#82744a',2,[[553,102],[559,387]]);
  polygon(ctx,'#151f18',[[336,87],[581,82],[583,113],[339,123]]);
  polygon(ctx,'#4d5036',[[336,87],[581,82],[578,91],[337,97]]);
  line(ctx,'#78704a',2,[[339,89],[576,84]]);
  wood(ctx,344,97,229,13,124,false,true);
  nail(ctx,348,102,true); nail(ctx,568,99,true); nail(ctx,350,343,true); nail(ctx,570,341,true);
  // Earth-filled hessian bags protect the lower entrance.
  sandbag(ctx,299,311,62,29,321,1);
  sandbag(ctx,294,337,70,31,322,1);
  sandbag(ctx,281,365,81,33,323,1);
  sandbag(ctx,566,317,65,27,345,1);
  sandbag(ctx,565,341,77,30,346,1);
  sandbag(ctx,569,368,90,33,347,1);
  // Floor: broad boards, mud between them, irregular cut ends.
  polygon(ctx,'#222a21',[[0,388],[350,381],[560,378],[960,390],[960,540],[0,540]]);
  const floorColors=['#343a2c','#2e3529','#3c402e','#272f25','#43432e'];
  const joints=[[-100,116], [105,255], [282,374], [413,469], [520,551], [634,652], [748,783], [860,939], [969,1102]];
  for(let i=0;i<joints.length-1;i++) {
    const [top,bottom]=joints[i]; const [nextTop,nextBottom]=joints[i+1];
    polygon(ctx,floorColors[i%5],[[top,389],[nextTop-2,389],[nextBottom-3,540],[bottom,540]]);
    line(ctx,'#111d16',2,[[top,389],[bottom,540]]);
    line(ctx,'#5b5540',1,[[top+3,392],[bottom+3,540]]);
  }
  const rng=random(1192);
  for(let i=0;i<400;i++) {
    const y=395+Math.floor(rng()*145), x=Math.floor(rng()*960);
    rect(ctx,i%4?'#3e412e':'#1c271c',x,y,1+Math.floor(rng()*18),1);
  }
  line(ctx,'#18251b',3,[[0,454],[960,451]]);
  line(ctx,'#5a5138',1,[[0,456],[960,453]]);
  for(let x=32;x<960;x+=85) { nail(ctx,x,449,true); nail(ctx,x+18,397,true); }
  // Cold light spilling through the threshold is broken by mud and boards.
  ctx.save();
  ctx.globalAlpha=.16;
  polygon(ctx,'#95ada0',[[377,387],[556,385],[577,487],[363,484]]);
  ctx.globalAlpha=.10;
  polygon(ctx,'#a7beb0',[[386,389],[546,388],[552,436],[378,434]]);
  ctx.restore();
  const dirtRng=random(461);
  for(let i=0;i<135;i++) {
    const x=365+Math.floor(dirtRng()*190),y=389+Math.floor(dirtRng()*88);
    rect(ctx,i%3?'#2b3929':'#656749',x,y,2+Math.floor(dirtRng()*5),1+Math.floor(dirtRng()*3));
  }
  line(ctx,'#101e17',2,[[413,390],[469,488]]);
  line(ctx,'#324c3d',1,[[520,389],[552,487]]);
  polygon(ctx,'#314b40',[[383,404],[394,401],[401,404],[399,408],[389,411],[379,408]]);
  line(ctx,'#789388',1,[[382,406],[392,404],[398,405]]);
  // Wet footprints near the threshold lead to a pair of discarded boots.
  for(const [x,y,a] of [[406,393,-.25],[454,411,.2],[415,432,-.16],[470,454,.24]]) {
    ctx.save(); ctx.translate(x,y); ctx.rotate(a);
    ellipse(ctx,'#17251c',0,0,9,14); rect(ctx,'#15221a',-7,14,13,5);
    line(ctx,'#364333',1,[[-5,-8],[-7,0],[-5,8]]); ctx.restore();
  }
  // Large diagonal props in the dark foreground frame the playable space.
  polygon(ctx,'#0b1815',[[0,0],[72,0],[157,540],[87,540]]);
  polygon(ctx,'#243023',[[60,0],[73,0],[157,540],[142,540]]);
  line(ctx,'#3b402d',2,[[67,8],[148,532]]);
  polygon(ctx,'#0e1c16',[[937,88],[960,83],[960,540],[916,540]]);
  line(ctx,'#55503a',2,[[941,109],[922,527]]);
}

function shelf(ctx) {
  // A sagging shelf, its front edge chipped, with useful ordinary things.
  ctx.save();ctx.globalAlpha=.3;
  polygon(ctx,'#0c1b14',[[807,211],[960,212],[960,246],[824,229]]);
  ctx.restore();
  polygon(ctx,'#1d281c',[[801,198],[960,199],[960,212],[800,212]]);
  rect(ctx,'#776441',804,198,156,3); rect(ctx,'#4a442c',802,202,158,6);
  line(ctx,'#9b8050',1,[[817,199],[841,199],[843,200],[911,200]]);
  polygon(ctx,'#2b3320',[[815,210],[823,210],[840,239],[833,239]]);
  line(ctx,'#5a5032',2,[[819,213],[838,237]]);
  nail(ctx,837,235,true);
  // Small green glass bottle, cork and reflected lamp slit.
  rect(ctx,'#151f18',831,156,9,9); rect(ctx,'#6f5a36',832,154,7,3);
  rect(ctx,'#374331',831,163,9,9);
  polygon(ctx,'#293e2d',[[830,169],[840,169],[845,177],[845,197],[825,197],[825,177]]);
  rect(ctx,'#637052',828,179,2,15); rect(ctx,'#8b8860',830,179,1,12);
  rect(ctx,'#172d21',840,180,3,15); rect(ctx,'#5c6342',829,194,13,1);
  // A wrapped packet, folded ration paper and a squat tin.
  polygon(ctx,'#81714d',[[864,177],[888,176],[892,196],[862,196]]);
  line(ctx,'#b8a077',1,[[866,179],[887,178],[890,192]]);
  line(ctx,'#4f4b31',1,[[875,179],[877,195]]);
  rect(ctx,'#4d5142',902,177,24,20);
  ellipse(ctx,'#777767',914,177,12,3);
  rect(ctx,'#8c8871',903,180,2,13); rect(ctx,'#2d3d30',922,180,3,15);
  line(ctx,'#afa583',1,[[904,177],[922,177]]);
  // Nail with a rag rather than ornamental wall dressing.
  nail(ctx,879,237,true);
  polygon(ctx,'#4a513b',[[876,240],[884,241],[885,262],[894,276],[883,280],[878,270],[869,273],[872,252]]);
  line(ctx,'#716e4c',2,[[878,244],[879,263],[887,276]]);
  line(ctx,'#283725',2,[[876,250],[875,269]]);
}

function kit(ctx) {
  ctx.save();ctx.globalAlpha=.37;
  polygon(ctx,'#0b1b14',[[599,234],[633,248],[631,280],[607,321],[565,318],[561,283],[583,265]]);
  ctx.restore();
  // A bench with a wool greatcoat folded unevenly over its far end.
  polygon(ctx,'#1a261b',[[591,306],[742,304],[757,325],[588,328]]);
  polygon(ctx,'#62573a',[[591,306],[739,305],[750,316],[588,319]]);
  line(ctx,'#8b7348',1,[[595,307],[738,306]]);
  wood(ctx,596,310,138,7,825,false,true);
  rect(ctx,'#252d1d',597,327,10,66); rect(ctx,'#252d1d',733,325,10,58);
  rect(ctx,'#585035',598,329,2,61);
  polygon(ctx,'#2c3c32',[[630,281],[657,276],[688,281],[710,291],[715,311],[668,319],[621,312],[619,293]]);
  polygon(ctx,'#4c5744',[[633,281],[657,279],[682,283],[699,294],[700,308],[668,314],[624,308],[624,294]]);
  polygon(ctx,'#5c634c',[[633,282],[659,282],[650,291],[625,299],[626,291]]);
  polygon(ctx,'#354734',[[649,291],[667,285],[691,294],[700,309],[669,314],[637,307]]);
  line(ctx,'#758068',1,[[629,299],[654,291],[672,293],[688,301],[694,308]]);
  line(ctx,'#25382a',2,[[650,290],[655,302],[673,308]]);
  line(ctx,'#1d3026',2,[[627,308],[664,316],[703,310]]);
  // One heavy sleeve hangs off the bench, a worn elbow catching the lamp.
  polygon(ctx,'#29392d',[[627,297],[649,303],[651,331],[645,356],[646,384],[631,391],[617,383],[620,354],[613,328]]);
  polygon(ctx,'#45503a',[[627,301],[637,307],[637,332],[630,358],[633,382],[624,383],[623,353],[618,329]]);
  line(ctx,'#657052',2,[[628,306],[633,329],[627,357],[629,379]]);
  line(ctx,'#192f22',2,[[644,313],[642,337],[636,362],[639,382]]);
  polygon(ctx,'#5a6043',[[624,339],[632,339],[633,351],[629,357],[624,351]]);
  line(ctx,'#89906b',1,[[625,340],[631,342],[631,350],[628,354]]);
  const rng=random(157);
  for(let i=0;i<140;i++) rect(ctx,i%3?'#59664f':'#394d39',628+Math.floor(rng()*65),294+Math.floor(rng()*14),1,1);
  // A wood framed canvas pack hangs by a leather loop.
  line(ctx,'#1a271a',5,[[606,214],[613,207],[622,212],[625,233]]);
  line(ctx,'#7d6740',2,[[607,214],[613,210],[619,213],[622,235]]);
  nail(ctx,613,208,true);
  polygon(ctx,'#262e1d',[[592,232],[630,228],[641,271],[637,296],[591,299],[585,272]]);
  polygon(ctx,'#5c5b3a',[[593,233],[627,231],[635,250],[634,292],[593,294],[590,252]]);
  polygon(ctx,'#79704a',[[591,233],[626,230],[634,243],[620,253],[595,249],[588,242]]);
  line(ctx,'#9a8458',1,[[593,234],[625,232],[631,242],[619,249],[594,247]]);
  rect(ctx,'#3b3823',600,244,5,46); rect(ctx,'#3b3823',624,246,5,44);
  rect(ctx,'#a38a53',600,265,6,8); rect(ctx,'#232d1b',601,267,4,4);
  rect(ctx,'#a38a53',624,265,6,8); rect(ctx,'#232d1b',625,267,4,4);
  line(ctx,'#41482d',1,[[610,258],[609,279],[615,289]]);
  // The old owner's boots, still wet. Broad hobnailed soles, soft creased shafts.
  polygon(ctx,'#111d16',[[613,377],[637,375],[639,398],[652,407],[655,419],[615,422],[607,415],[610,397]]);
  polygon(ctx,'#3b3928',[[615,379],[633,378],[634,400],[647,410],[648,414],[615,416],[612,411]]);
  ellipse(ctx,'#111b13',624,379,11,4);
  line(ctx,'#6c5c3d',2,[[615,386],[614,399],[618,407],[641,411]]);
  line(ctx,'#191f16',2,[[617,394],[632,394],[617,398],[632,399]]);
  rect(ctx,'#151d14',612,417,40,5);
  polygon(ctx,'#111c15',[[647,375],[670,377],[669,398],[682,410],[683,422],[645,423],[640,415],[644,397]]);
  polygon(ctx,'#3f3a28',[[649,379],[666,380],[665,399],[678,412],[676,417],[647,418],[645,411]]);
  ellipse(ctx,'#141e15',657,379,10,3);
  line(ctx,'#6e5c3c',2,[[648,386],[648,403],[655,411],[675,413]]);
  line(ctx,'#222417',2,[[650,394],[665,395],[649,398],[665,400]]);
  rect(ctx,'#151c14',645,419,37,5);
  for(const [x,y] of [[615,414],[627,419],[646,413],[659,418],[677,415]]) rect(ctx,'#6a6041',x,y,4,2);
}

function telephone(ctx) {
  // Portable wooden field telephone: sloped open case, binding terminals,
  // external earpiece and cloth covered cord. No later radio dial or speakers.
  ellipse(ctx,'#1d271c',793,353,71,10);
  polygon(ctx,'#1d281c',[[738,301],[820,297],[840,314],[836,357],[757,363],[735,346]]);
  polygon(ctx,'#735936',[[739,308],[814,305],[834,319],[759,325]]);
  polygon(ctx,'#5e472c',[[759,325],[834,319],[833,354],[759,360]]);
  polygon(ctx,'#3e3322',[[739,308],[759,325],[759,360],[737,344]]);
  line(ctx,'#a0834d',2,[[740,309],[760,325],[832,320]]);
  line(ctx,'#73603b',1,[[761,329],[830,324],[830,351],[762,357]]);
  wood(ctx,763,332,65,18,874,false,true);
  line(ctx,'#9e7947',1,[[761,331],[770,330],[776,331]]);
  line(ctx,'#a78855',1,[[761,355],[773,355],[777,354]]);
  line(ctx,'#352e1e',1,[[803,329],[797,333],[799,337]]);
  rect(ctx,'#352f20',766,347,7,1); rect(ctx,'#988157',765,348,5,1);
  rect(ctx,'#a68c58',829,344,2,6);
  // Lid propped behind the instrument; the little brass hinge is visible.
  polygon(ctx,'#202c20',[[739,309],[739,266],[810,261],[816,305]]);
  polygon(ctx,'#625334',[[744,271],[805,266],[809,301],[744,306]]);
  polygon(ctx,'#292c20',[[749,275],[801,271],[804,296],[749,301]]);
  line(ctx,'#8f7648',1,[[744,272],[804,267],[809,300]]);
  line(ctx,'#6e5a37',1,[[751,277],[799,273],[801,293],[751,298],[751,277]]);
  line(ctx,'#121e17',3,[[757,274],[760,300]]);
  line(ctx,'#4d4b30',1,[[758,276],[761,298]]);
  polygon(ctx,'#b2a078',[[780,277],[795,276],[796,287],[781,289]]);
  line(ctx,'#6c684d',1,[[783,281],[792,280],[793,284],[788,285]]);
  rect(ctx,'#b29a5d',745,303,10,3); rect(ctx,'#b29a5d',797,300,10,3);
  // Strapped-down receiver, modest metal components and two actual terminals.
  polygon(ctx,'#151e18',[[751,308],[800,305],[817,314],[766,319]]);
  ellipse(ctx,'#414a38',768,308,11,4); ellipse(ctx,'#202c22',768,306,8,4);
  ellipse(ctx,'#121d17',803,309,12,5); ellipse(ctx,'#4f5942',803,307,10,3);
  line(ctx,'#202a22',7,[[770,303],[786,299],[801,304]]);
  line(ctx,'#657054',1,[[771,301],[786,297],[800,302]]);
  rect(ctx,'#302d1d',778,304,6,15); rect(ctx,'#968054',779,309,5,5);
  rect(ctx,'#ac945a',818,310,3,5); rect(ctx,'#ac945a',827,313,3,5);
  rect(ctx,'#d4bd77',818,309,3,1); rect(ctx,'#d4bd77',827,312,3,1);
  // Case clasps and leather handle.
  rect(ctx,'#ba9c58',770,334,6,9); rect(ctx,'#ba9c58',817,330,6,9);
  rect(ctx,'#463d26',772,336,2,5); rect(ctx,'#463d26',819,332,2,5);
  line(ctx,'#1e2519',4,[[785,339],[785,349],[807,347],[807,337]]);
  line(ctx,'#75603b',1,[[786,340],[786,348],[806,346]]);
  // Blackened corner irons and rubbed brass, different on each corner.
  polygon(ctx,'#30372a',[[758,325],[765,325],[765,328],[761,328],[761,335],[758,335]]);
  polygon(ctx,'#39392a',[[827,319],[834,319],[834,329],[831,329],[831,323],[827,323]]);
  polygon(ctx,'#262e22',[[758,351],[761,351],[761,357],[769,356],[769,360],[758,361]]);
  polygon(ctx,'#35392a',[[828,347],[833,347],[833,355],[823,356],[823,353],[829,352]]);
  rect(ctx,'#7d7e55',760,327,1,1);rect(ctx,'#b2a169',831,321,1,1);
  // Side crank.
  line(ctx,'#8f8760',3,[[835,335],[844,336],[844,344],[852,345]]);
  rect(ctx,'#18241a',849,340,6,13); rect(ctx,'#53583a',850,341,2,10);
  // The line leaves the phone, tangles around the pencil and runs to the wall.
  line(ctx,'#111e18',2,[[828,312],[846,307],[860,311],[873,323],[871,339],[857,348],[847,347],[843,340],[852,335],[877,334],[896,344],[900,367],[889,383],[879,397],[881,425],[890,454],[883,472],[857,480],[829,477]]);
  line(ctx,'#5f6244',1,[[830,310],[847,306],[861,310],[875,323],[873,338]]);
  for(let i=0;i<11;i++) {
    const x=844+i*3;
    line(ctx,i%2?'#283b29':'#4a5234',1,[[x,333],[x+1,338],[x+3,339]]);
  }
}

function table(ctx) {
  // Heavy trestle table, deliberately asymmetric with a worn near corner.
  ellipse(ctx,'#142118',765,461,198,32);
  polygon(ctx,'#191f15',[[581,371],[606,370],[601,486],[587,493],[580,487]]);
  polygon(ctx,'#51462c',[[588,376],[598,376],[595,483],[588,488]]);
  polygon(ctx,'#1e2517',[[898,376],[922,375],[941,502],[925,508]]);
  polygon(ctx,'#5d4f30',[[908,379],[919,378],[935,500],[926,503]]);
  polygon(ctx,'#202618',[[600,429],[907,426],[911,438],[600,442]]);
  line(ctx,'#4a432a',2,[[602,432],[905,430]]);
  polygon(ctx,'#1b2317',[[573,332],[884,307],[960,345],[960,392],[600,414],[570,387]]);
  polygon(ctx,'#665637',[[574,331],[883,308],[960,345],[960,373],[600,397],[570,376]]);
  polygon(ctx,'#4c4028',[[571,377],[600,398],[960,373],[960,388],[600,412],[571,390]]);
  polygon(ctx,'#857046',[[574,331],[883,308],[887,312],[577,335],[575,374],[601,393],[960,369],[960,374],[600,399],[569,378]]);
  line(ctx,'#baa06b',1,[[578,333],[883,310],[957,345]]);
  line(ctx,'#a98a57',1,[[574,376],[600,395],[959,371]]);
  const rng=random(619);
  ctx.save();
  ctx.beginPath(); ctx.moveTo(579,338); ctx.lineTo(881,314); ctx.lineTo(960,350); ctx.lineTo(960,367); ctx.lineTo(603,391); ctx.lineTo(576,373); ctx.closePath();ctx.clip();
  for(let i=0;i<430;i++) {
    const x=575+Math.floor(rng()*385), y=316+Math.floor(rng()*80);
    line(ctx,i%3?'#776340':'#4b442c',1,[[x,y],[x+6+Math.floor(rng()*28),y-2]]);
  }
  for(let i=0;i<4;i++) line(ctx,'#3a3927',1,[[576,348+i*13],[960,320+i*13]]);
  // Knots, water rings and oil marks interrupt the straight saw grain.
  ellipse(ctx,'#5b4c30',656,348,13,4);
  ellipse(ctx,'#403c26',656,348,7,2);
  line(ctx,'#8d7447',1,[[641,348],[646,344],[660,343],[672,346]]);
  line(ctx,'#a18753',1,[[821,371],[832,368],[846,370],[849,373],[844,376],[829,376],[821,373]]);
  line(ctx,'#4d452c',1,[[822,372],[830,369],[844,370],[847,373],[842,375],[830,375]]);
  polygon(ctx,'#57472a',[[927,359],[936,356],[944,358],[948,362],[943,364],[933,364]]);
  line(ctx,'#ad8a52',1,[[871,356],[879,353],[886,353]]);
  line(ctx,'#473e25',1,[[612,375],[622,371],[626,371]]);
  ctx.restore();
  // The front edge has lost small splinters after years of rough handling.
  for(const [x,y,n] of [[602,397,7],[624,396,4],[675,391,9],[701,390,4],[855,380,6],[916,376,4]]) {
    polygon(ctx,'#c1a06a',[[x,y],[x+n,y-1],[x+n-2,y+1],[x+3,y+2]]);
    rect(ctx,'#292b1b',x+1,y+3,n-3,1);
  }
  for(const [x,y] of [[593,348],[605,381],[932,359],[905,334]]) nail(ctx,x,y,true);
  // Folded map: survey-like contour strokes and a pencil route, no pseudo-text.
  polygon(ctx,'#363726',[[605,342],[685,326],[743,350],[719,381],[637,388],[605,365]]);
  polygon(ctx,'#a3976a',[[607,341],[684,327],[741,350],[717,379],[638,386],[607,364]]);
  polygon(ctx,'#c7b98a',[[608,342],[649,334],[669,358],[638,382],[609,363]]);
  polygon(ctx,'#b1a47b',[[649,334],[684,329],[738,350],[668,358]]);
  polygon(ctx,'#bbae81',[[668,358],[738,350],[716,377],[639,383]]);
  line(ctx,'#e2d3a2',1,[[649,334],[668,358],[640,383]]);
  line(ctx,'#807a56',1,[[669,359],[718,354],[737,351]]);
  const contours=[[[614,351],[625,345],[646,345],[652,348]],[[612,358],[626,351],[643,352],[651,358],[645,366],[627,369]],[[616,361],[627,356],[638,357],[642,362],[631,366]],[[653,340],[674,336],[689,340],[687,347],[669,351]],[[661,341],[674,340],[681,342],[678,346],[665,347]],[[674,367],[693,360],[715,360],[726,355]],[[665,373],[689,367],[710,369],[715,373],[704,377]]];
  for(const points of contours) line(ctx,'#908b65',1,points);
  line(ctx,'#7b806c',2,[[626,343],[634,353],[652,361],[661,370],[685,376],[709,375]]);
  line(ctx,'#8d6845',1,[[611,363],[629,361],[648,352],[669,351],[691,345],[716,352],[731,352]]);
  for(const [x,y] of [[625,360],[650,351],[692,344],[717,351]]) rect(ctx,'#655f42',x,y,3,3);
  // Personal letter and envelope, kept beside the telephone.
  polygon(ctx,'#373624',[[696,370],[745,363],[774,379],[724,388]]);
  polygon(ctx,'#d5c7a0',[[696,369],[744,362],[772,378],[724,386]]);
  line(ctx,'#9d8e68',1,[[699,370],[730,376],[744,364]]);
  line(ctx,'#e9dbb8',1,[[701,370],[730,375],[743,365]]);
  polygon(ctx,'#c6b78e',[[708,352],[751,350],[761,370],[717,374]]);
  polygon(ctx,'#ded0aa',[[710,351],[749,349],[758,369],[718,372]]);
  line(ctx,'#f0e2c0',1,[[710,352],[749,350]]);
  // Four irregular ink lines: text remains texture at this scale.
  for(const [x,y,w] of [[717,356,22],[718,359,27],[719,362,23],[720,365,16]]) {
    for(let i=0;i<w;i+=3) rect(ctx,'#8b8268',x+i,y-(i>11?1:0),i%4?2:1,1);
  }
  line(ctx,'#b1a17c',1,[[732,352],[737,371]]);
  // Pencil with sharpened pale end.
  line(ctx,'#302c1d',4,[[684,377],[708,358]]);
  line(ctx,'#bd8b43',2,[[685,375],[703,361]]);
  line(ctx,'#e5c27e',1,[[686,374],[702,362]]);
  polygon(ctx,'#c1b18a',[[702,361],[709,357],[706,364]]);
  rect(ctx,'#303026',708,357,2,1);
  // Enamel mug, chipped rim, tea visible from above.
  ellipse(ctx,'#3d3d29',907,357,18,5);
  line(ctx,'#17291f',5,[[916,334],[926,333],[931,339],[929,348],[920,349]]);
  line(ctx,'#87917a',2,[[918,334],[925,335],[928,339],[926,345],[920,346]]);
  polygon(ctx,'#a3ab8b',[[891,330],[917,329],[915,353],[910,357],[897,357],[892,352]]);
  rect(ctx,'#c3c6a7',894,334,4,17); rect(ctx,'#626f59',912,333,4,19);
  ellipse(ctx,'#2b3c31',904,330,14,4); ellipse(ctx,'#5d5a39',904,330,11,2);
  line(ctx,'#d1d0ad',1,[[892,330],[897,327],[909,327],[916,330]]);
  rect(ctx,'#344637',895,345,2,5); rect(ctx,'#263c2f',910,332,3,2);
  // A small dented tin, opened and pushed toward the wall.
  rect(ctx,'#5e634b',868,317,17,16); ellipse(ctx,'#a5a585',876,317,9,3);
  ellipse(ctx,'#3b4b37',876,317,7,2); rect(ctx,'#989a76',869,320,2,11);
  line(ctx,'#c0bc91',1,[[870,317],[879,315],[885,317]]);
  telephone(ctx);
}

function foreground(ctx) {
  // Boots in the near plane. The stretched openings and mismatched repairs
  // make them possessions, rather than tidy equipment laid out for display.
  ctx.save();ctx.translate(520,414);
  ellipse(ctx,'#16231a',27,48,42,8);
  polygon(ctx,'#141e17',[[-2,3],[20,1],[23,21],[20,31],[33,40],[37,49],[-1,52],[-8,45],[-4,25]]);
  polygon(ctx,'#4a3e2b',[[0,5],[17,4],[19,21],[16,32],[29,41],[31,46],[0,48],[-3,42],[-1,24]]);
  ellipse(ctx,'#18221a',8,5,10,4);
  line(ctx,'#846644',1,[[0,10],[-1,25],[2,36],[14,41],[28,43]]);
  line(ctx,'#29291c',2,[[1,19],[16,20],[0,24],[16,25]]);
  line(ctx,'#7d6140',1,[[2,26],[10,27],[15,26]]);
  polygon(ctx,'#20261a',[[2,30],[12,30],[14,37],[4,37]]);
  line(ctx,'#62563a',1,[[3,31],[10,31],[12,36],[4,36],[3,31]]);
  rect(ctx,'#101d15',-3,49,38,4);
  polygon(ctx,'#121e17',[[26,4],[48,7],[46,31],[59,42],[62,51],[24,53],[18,45],[23,26]]);
  polygon(ctx,'#493e28',[[28,8],[44,10],[42,30],[55,43],[56,47],[27,49],[23,44],[26,29]]);
  ellipse(ctx,'#121f17',36,8,9,3);
  line(ctx,'#8c6e46',1,[[28,12],[28,28],[31,38],[48,44],[55,44]]);
  line(ctx,'#28291b',2,[[27,20],[42,23],[27,25],[41,27]]);
  rect(ctx,'#121e15',24,50,37,4);
  for(const [x,y,w] of [[1,46,5],[6,49,8],[21,44,4],[27,47,3],[46,49,5],[52,46,6]]) {
    rect(ctx,'#786b45',x,y,w,2);rect(ctx,'#a19664',x+1,y,2,1);
  }
  ctx.restore();
  // Canvas webbing and a closed, creased wool roll tucked under the bench.
  polygon(ctx,'#1d3024',[[584,401],[606,403],[616,425],[609,442],[582,439],[574,419]]);
  polygon(ctx,'#384932',[[586,403],[602,406],[610,424],[605,436],[583,432],[579,419]]);
  line(ctx,'#637451',1,[[587,407],[581,416],[584,429],[602,432],[607,424]]);
  line(ctx,'#1b3021',3,[[591,405],[593,419],[597,435]]);
  line(ctx,'#72805a',1,[[592,406],[594,419],[598,434]]);
  rect(ctx,'#93845b',593,416,5,7);rect(ctx,'#2b3a25',594,417,3,4);
  // A dark crate edge close to camera gives the room one final depth plane.
  polygon(ctx,'#0b1813',[[779,498],[898,481],[960,499],[960,540],[778,540]]);
  polygon(ctx,'#263224',[[780,498],[897,482],[960,501],[839,521]]);
  polygon(ctx,'#1b291d',[[780,501],[839,523],[839,540],[779,540]]);
  line(ctx,'#4c4d31',1,[[781,498],[897,483],[953,500]]);
  line(ctx,'#101e15',3,[[805,495],[864,516],[865,540]]);
  line(ctx,'#38422a',2,[[810,494],[870,515],[871,540]]);
}

function lantern(ctx) {
  // Kerosene storm lantern suspended from a roof hook, quietly asymmetrical.
  line(ctx,'#111e15',3,[[735,55],[735,125]]);
  line(ctx,'#74704a',1,[[736,57],[736,123]]);
  for(let y=61;y<120;y+=9) rect(ctx,'#363e29',733,y,5,2);
  line(ctx,'#1b2519',3,[[725,143],[725,131],[730,124],[739,124],[745,132],[745,144]]);
  line(ctx,'#8a7d4b',1,[[726,139],[727,131],[731,126],[738,126],[742,132],[743,142]]);
  polygon(ctx,'#333a23',[[721,143],[748,143],[751,150],[718,150]]);
  rect(ctx,'#93824c',724,141,21,2); rect(ctx,'#141f15',719,150,31,4);
  polygon(ctx,'#e5bc68',[[725,153],[743,153],[748,176],[744,188],[725,188],[721,177]]);
  polygon(ctx,'#a9853e',[[725,153],[729,153],[726,177],[729,187],[725,185],[723,176]]);
  polygon(ctx,'#ffdc8e',[[730,154],[739,154],[742,177],[738,187],[731,186],[728,177]]);
  rect(ctx,'#fff0b6',733,164,3,16); rect(ctx,'#fff6d7',733,172,4,9);
  polygon(ctx,'#80592a',[[730,182],[739,181],[740,188],[729,188]]);
  line(ctx,'#3d3d23',3,[[721,151],[718,177],[723,190]]);
  line(ctx,'#b09653',1,[[720,154],[718,176],[723,188]]);
  line(ctx,'#383921',3,[[748,150],[751,176],[745,190]]);
  line(ctx,'#be9c50',1,[[748,154],[750,176],[745,188]]);
  polygon(ctx,'#454326',[[722,188],[745,188],[750,195],[748,200],[719,200],[717,195]]);
  rect(ctx,'#bc9550',722,189,22,2); rect(ctx,'#6c5a2d',721,195,25,2);
  rect(ctx,'#181f13',721,200,26,3); rect(ctx,'#a28a48',747,191,5,3);
  // Warm touches on the board behind it make the source feel anchored.
  line(ctx,'#8c7746',1,[[765,151],[765,193]]);
}

function atmosphere(ctx) {
  // Shared local light; pixel detail remains untouched underneath a very soft
  // palette glaze, as in old painted adventure-game backgrounds.
  let light=ctx.createRadialGradient(735,177,10,735,177,325);
  light.addColorStop(0,'rgba(255,174,68,.23)'); light.addColorStop(.45,'rgba(216,133,52,.15)'); light.addColorStop(1,'rgba(173,111,42,0)');
  rect(ctx,light,400,0,560,505);
  const tableLight=ctx.createRadialGradient(755,354,30,755,354,200);
  tableLight.addColorStop(0,'rgba(243,166,80,.14)');tableLight.addColorStop(1,'rgba(197,130,55,0)');
  rect(ctx,tableLight,550,280,410,195);
  let edge=ctx.createLinearGradient(0,0,550,0);
  edge.addColorStop(0,'rgba(5,15,13,.73)'); edge.addColorStop(.5,'rgba(5,15,13,.46)'); edge.addColorStop(1,'rgba(5,15,13,0)');
  rect(ctx,edge,0,0,560,540);
  let bottom=ctx.createLinearGradient(0,440,0,540);
  bottom.addColorStop(0,'rgba(7,17,14,0)'); bottom.addColorStop(1,'rgba(7,17,14,.75)');
  rect(ctx,bottom,0,440,960,100);
  let top=ctx.createLinearGradient(0,0,0,90);
  top.addColorStop(0,'rgba(5,13,12,.44)'); top.addColorStop(1,'rgba(5,13,12,0)');
  rect(ctx,top,0,0,960,90);
}

function drawScene(canvas) {
  const ctx=canvas.getContext('2d');
  ctx.imageSmoothingEnabled=false;
  shell(ctx); shelf(ctx); kit(ctx); table(ctx); foreground(ctx); lantern(ctx); atmosphere(ctx);
}

export class OpeningScene {
  constructor(canvas, { reducedMotion = false, onInspect } = {}) {
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d',{alpha:false});
    this.reducedMotion=Boolean(reducedMotion);
    this.onInspect=typeof onInspect==='function'?onInspect:null;
    this.active=true;
    this.lastFrame=-Infinity;
    this.pointer={x:0,y:0};
    this.base=makeCanvas(canvas,WIDTH,HEIGHT);
    this.frame=makeCanvas(canvas,WIDTH,HEIGHT);
    this.frameCtx=this.frame.getContext('2d',{alpha:false});
    drawScene(this.base);
    const rng=random(19180321);
    this.rain=Array.from({length:39},()=>({x:375+rng()*180,y:110+rng()*270,speed:35+rng()*32,length:4+rng()*7,alpha:.11+rng()*.13}));
    this.dust=Array.from({length:15},()=>({x:633+rng()*190,y:190+rng()*145,phase:rng()*Math.PI*2,speed:.2+rng()*.3}));
    this.handlePointer=(event)=>{
      if(this.reducedMotion||!this.active)return;
      const bounds=canvas.getBoundingClientRect();
      this.pointer.x=(event.clientX-bounds.left)/Math.max(1,bounds.width)*2-1;
      this.pointer.y=(event.clientY-bounds.top)/Math.max(1,bounds.height)*2-1;
    };
    this.handleLeave=()=>{this.pointer.x=0;this.pointer.y=0;};
    canvas.addEventListener?.('pointermove',this.handlePointer,{passive:true});
    canvas.addEventListener?.('pointerleave',this.handleLeave,{passive:true});
    this.resize();
  }

  resize() {
    if(!this.canvas)return;
    const bounds=this.canvas.getBoundingClientRect();
    this.cssWidth=Math.max(1,bounds.width||this.canvas.clientWidth||WIDTH);
    this.cssHeight=Math.max(1,bounds.height||this.canvas.clientHeight||HEIGHT);
    const requestedDpr=Math.min(2,typeof window!=='undefined'?(window.devicePixelRatio||1):1);
    const dpr=Math.min(requestedDpr,Math.sqrt(3600000/(this.cssWidth*this.cssHeight)));
    const width=Math.max(1,Math.round(this.cssWidth*dpr));
    const height=Math.max(1,Math.round(this.cssHeight*dpr));
    if(this.canvas.width!==width)this.canvas.width=width;
    if(this.canvas.height!==height)this.canvas.height=height;
    this.portrait=this.cssWidth/this.cssHeight<.95;
    this.lastFrame=-Infinity;
    if(this.active)this.render(0);
  }

  setActive(active) {
    this.active=Boolean(active);
    if(this.active)this.lastFrame=-Infinity;
  }

  setReducedMotion(reducedMotion) {
    this.reducedMotion=Boolean(reducedMotion);
    this.pointer.x=0;this.pointer.y=0;
    this.lastFrame=-Infinity;
  }

  render(nowMs=0) {
    if(!this.active||!this.ctx)return;
    if(this.reducedMotion&&this.lastFrame!==-Infinity)return;
    if(nowMs-this.lastFrame<FRAME_TIME)return;
    this.lastFrame=nowMs;
    const c=this.frameCtx;
    c.globalAlpha=1;c.globalCompositeOperation='source-over';c.imageSmoothingEnabled=false;
    c.drawImage(this.base,0,0);
    if(!this.reducedMotion) {
      const seconds=nowMs/1000;
      c.save();
      c.beginPath();c.moveTo(374,125);c.lineTo(552,116);c.lineTo(558,369);c.lineTo(378,374);c.closePath();c.clip();
      for(const drop of this.rain) {
        const y=118+((drop.y-118+seconds*drop.speed)%252);
        c.globalAlpha=drop.alpha;
        line(c,'#c5d1c2',1,[[Math.round(drop.x),Math.round(y)],[Math.round(drop.x-2),Math.round(y+drop.length)]]);
      }
      // A long, low change in the sky is almost imperceptible; no flash.
      c.globalAlpha=.012+Math.max(0,Math.sin(seconds*.13))*.018;
      rect(c,'#e0e7ce',370,115,190,260);
      c.restore();
      c.globalAlpha=.018+(.5+.5*Math.sin(seconds*2.3+Math.sin(seconds*3.7)))*.018;
      const glow=c.createRadialGradient(735,176,4,735,176,130);
      glow.addColorStop(0,'#ffd782');glow.addColorStop(1,'rgba(255,186,66,0)');
      rect(c,glow,605,46,260,260);
      for(const mote of this.dust) {
        const drift=Math.sin(seconds*mote.speed+mote.phase);
        c.globalAlpha=.12+Math.max(0,drift)*.13;
        rect(c,'#c0ad79',mote.x+drift*5,mote.y-Math.sin(seconds*.12+mote.phase)*7,1,1);
      }
    }
    const out=this.ctx,w=this.canvas.width,h=this.canvas.height;
    out.globalAlpha=1;out.imageSmoothingEnabled=false;
    rect(out,'#0c1915',0,0,w,h);
    const shiftX=this.reducedMotion?0:Math.round(this.pointer.x*1.5);
    const shiftY=this.reducedMotion?0:Math.round(this.pointer.y*1);
    if(this.portrait) {
      // Keep the doorway, lantern and telephone together on a narrow device.
      // The extra breathing room below is where the touch menu can live.
      const scale=w/608;
      const sceneHeight=HEIGHT*scale;
      const dy=Math.round(Math.max(0,h*.13));
      out.drawImage(this.frame,315,0,608,HEIGHT,shiftX*scale,dy+shiftY*scale,w,sceneHeight);
      const fade=out.createLinearGradient(0,dy+sceneHeight*.7,0,dy+sceneHeight);
      fade.addColorStop(0,'rgba(12,25,21,0)');fade.addColorStop(1,'#0c1915');
      rect(out,fade,0,dy+sceneHeight*.7,w,sceneHeight*.3+1);
      const top=out.createLinearGradient(0,dy,0,dy+sceneHeight*.14);
      top.addColorStop(0,'#0c1915');top.addColorStop(1,'rgba(12,25,21,0)');
      rect(out,top,0,0,w,dy+sceneHeight*.14);
    } else {
      const scale=Math.max(w/WIDTH,h/HEIGHT);
      const dw=WIDTH*scale,dh=HEIGHT*scale;
      out.drawImage(this.frame,Math.round((w-dw)*.5)+shiftX*scale,Math.round((h-dh)*.5)+shiftY*scale,dw,dh);
    }
    c.globalAlpha=1;
  }

  destroy() {
    this.active=false;
    this.canvas?.removeEventListener?.('pointermove',this.handlePointer);
    this.canvas?.removeEventListener?.('pointerleave',this.handleLeave);
    this.base.width=1;this.base.height=1;this.frame.width=1;this.frame.height=1;
    this.ctx=null;this.frameCtx=null;this.canvas=null;this.onInspect=null;
  }
}
