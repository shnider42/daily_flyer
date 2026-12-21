import * as THREE from './three.module.min.js';
import { paintOrbit, paintBay, paintReef } from './horizons.js';
import { paintPanorama, horizons } from './panoramas.js';

// The middle half of an equirectangular sky fits in 16 MiB at 4k.
// Draw it once on course change. The two solid poles reuse the first
// and last texel rows so we can still look straight up during a fall.
const W = 4096, H = 1024;
const skies = {
  prism:  ['#08082a','#2a287c','#301964','#ffd3a3','#ff70db'],
  cable:  ['#33215e','#725292','#f98c72','#ffdfb1','#b16077'],
  tide:   ['#0358ad','#18b5e0','#aaf6fa','#fffde9','#ace0ee'],
  everest: ['#041837','#075eac','#97e2ff','#f6fdff','#8abfdd'],
  vesuvius: ['#2a1b43','#a23f5f','#ffae56','#ffc382','#9a4860'],
  olympus: ['#241658','#5955c0','#7ce5f5','#fff8d0','#e3c3df'],
  plunge: ['#252e63','#9a87ad','#ffb577','#ffdbaf','#c99299'],
  alpine: ['#07529e','#209ce0','#92d9f5','#fff6db','#c9e0ed'],
  coast:  ['#325184','#769bbb','#ffd09c','#ffedb6','#eda080'],
  forest: ['#10659b','#56aed0','#ffdcaa','#fff8d7','#e1cbbe'],
  desert: ['#085585','#3a9dcb','#ffcc8c','#ffefc5','#eba284'],
  night:  ['#0f1037','#303971','#cf7d90','#ffa58a','#624e81']
};

function panorama(id) {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d', { alpha: false });
  const colors = skies[id];
  let seed = 41123;
  const r = (a = 0, b = 1) => a + (b - a) * ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const pick = list => list[Math.floor(r(0, list.length))];
  const fill = (style, x, y, w, h) => { ctx.fillStyle = style; ctx.fillRect(x, y, w, h); };
  const wash = (a, b, ...colors) => {
    const g = ctx.createLinearGradient(0, a, 0, b);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  };
  function poly(color, points) {
    ctx.beginPath();
    for (const [x,y] of points) ctx.lineTo(x,y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  function oval(color, x, y, w, h) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function glow(x,y,radius,color) {
    const g = ctx.createRadialGradient(x,y,0,x,y,radius);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0,7) + '00');
    fill(g,x-radius,y-radius,2*radius,2*radius);
  }
  function clouds(x, y, scale, opacity) {
    // Low, flat bases with several sunlit lobes and cool undersides.
    const s = 24 * scale;
    const puffs = [];
    for (let i = -5; i <= 5; i++) {
      const h = (1.18 - Math.abs(i)/5) * s * r(.55,1.5);
      puffs.push([x + i * s * .8, y - h * .53, s * r(.65,1.15), h]);
    }
    ctx.globalAlpha = opacity;
    const g = wash(y-s*1.5, y+s*.38, colors[3], colors[3], colors[4]);
    ctx.beginPath();
    for (const [px, py, w, h] of puffs) {
      ctx.moveTo(px + w, py);
      ctx.ellipse(px,py,w,h,0,0,Math.PI*2);
    }
    ctx.fillStyle = g;
    ctx.fill();
    ctx.globalAlpha = opacity*.72;
    oval(colors[4], x-s*.3, y+s*.15, s*4.4, s*.2);
    for (let i=0; i<5; i++) oval(colors[3], x + r(-6,6)*s, y+r(.2,.6)*s, s*r(.25,1.2), s*.042);
    ctx.globalAlpha = 1;
  }

  // The themed horizons share a single backing store and drawing tools.
  if (horizons[id]) {
    paintPanorama(id, {ctx,W,H,r,pick,fill,wash,poly,oval,glow});
    return cv;
  }
  const paint = {prism:paintOrbit, cable:paintBay, tide:paintReef}[id];
  if(paint){
    paint({ctx,W,H,r,pick,fill,wash,poly,oval,glow,clouds,hills,headland});
    return cv;
  }
  fill(wash(0, 524, ...colors.slice(0,3)), 0,0,W,H);
  if (id === 'night') {
    for (let i = 0; i < 950; i++) {
      const x = r(5,W-5), y = r(6,408), size = r(.25,1.55);
      fill(size > 1.2 ? '#f6e0c9bd' : '#bfdeff98', x,y,size,size);
    }
    glow(2367,375,105,'#ffcaa981');
    oval('#fff6d9', 2367,375,20,20);
  } else {
    const [x,y] = id === 'everest' ? [2290,338] : id === 'vesuvius' ? [2445,464] :
      id === 'olympus' ? [2330,420] : id === 'plunge' ? [2290,403] : id === 'coast' ? [2545,465] : id === 'desert' ? [2790,362] : [3190,237];
    glow(x,y,390,'#ffcf7890');
    glow(x,y,113,'#fff3b1b0');
    oval('#fff9d6',x,y,23,23);
  }
  for (let i = 0; i < 39; i++) {
    const y = r(128,472);
    const s = r(.28,1.65) * (1.4 - y/540);
    clouds(r(260,W-260),y,s,r(.34,.78));
  }
  clouds(2475,307,1.17,.88);
  clouds(2072,357,1.38,.82);
  clouds(1550,345,.99,.78);
  if (id!=='night') {
    clouds(2275,337,1.13,.86);
    clouds(2690,382,.72,.79);
  }
  if (id==='coast' || id==='forest') {
    for (let i=0; i<6; i++) {
      const x=2260+i*24, y=420-Math.abs(i-2)*8+r(-5,5), s=r(.43,.94);
      poly('#514956',[[x-10*s,y-5*s],[x-4*s,y-4*s],[x,y-1],[x+6*s,y-4*s],[x+10*s,y-3*s],[x+5*s,y-2*s],[x,y+1],[x-5*s,y-3*s]]);
    }
  }

  // A silhouette built from overlapping waves, coarser and more
  // contrasty as the hills approach the valley floor.
  function hills(y, height, offset, color, roughness=2) {
    const line = x => y + height*(.55*Math.sin(.012*x+offset) + .26*Math.sin(.022*x-offset*2)
      + .15*Math.sin(.061*x+offset) + .04*Math.sin(.123*x));
    const points = [[0,H]];
    for (let x=0;x<=W;x+=5) points.push([x, line(x) + r(-roughness,roughness)]);
    points.push([W,H]);
    poly(color,points);
    return line;
  }

  function mountain(x, summit, left, right, night=false, base=559) {
    // Radial folds share the same outer silhouette, but each fold
    // carries its own snow line. Light comes across from the right.
    const fades = id==='everest' ? ['#132e51','#254667','#233f62','#325885','#4d78a2','#5a84aa','#8cb5d1','#a4c8df'] :
      id==='plunge' ? ['#454e7b','#55608a','#56668e','#686c96','#8a80a4','#b58c99','#c58387','#ed9980'] :
      night ? ['#544e7c','#605583','#534d77','#635681'] :
      ['#5482ab','#628eb4','#78a5c0','#81abc0','#6794b2','#81a9bc','#95bbca','#c1cfcc'];
    const snow = id==='everest' ? ['#588fd0','#86c6fc','#d9f7ff','#fffde9'] :
      id==='plunge' ? ['#afadd1','#c3cae7','#ffb991','#ffedcc'] :
      night ? ['#957f99','#ab8c9f','#917c9d','#ecaaa3'] :
      ['#a6cde5','#c6e2f2','#faf7e9','#fff7df'];
    const n = night ? 11 : 13;
    const height = base - summit;
    const rings = 21;
    let prior, priorCap;
    // Solid underpaint stops hairline background seams between facets.
    poly(fades[0],[[x,summit+23],[x-left*.8,base],[x+right*.8,base]]);
    for (let i=0;i<=n;i++) {
      const u = (i === 0 || i === n ? i : i + r(-.25,.25))/n;
      const a = u * (left+right) - left;
      const cap = id==='everest' ? r(.27,.74) : Math.min(.54,Math.max(.08,(night ? .22 : (444 - summit)/height) + r(-.09,.15)));
      const ridge = [];
      const bend = r(-1,1)*.038*height;
      for (let j=0;j<=rings;j++) {
        const t = j/rings, k = Math.sin(Math.PI*t);
        const reach = night ? .7*t+.3*t*t : t + k*.072*Math.cos(13*t + x*.23);
        const dx = t === 0 ? 0 : r(-1,1) * (night ? 1.1 : 5.8);
        ridge.push([x + a*reach + k*bend*(night ? .3 : 1) + dx, summit + t*height]);
      }
      if (prior) {
        const light = i%2 === 1;
        const tone = Math.min(fades.length-1,Math.floor(u*(fades.length-2)) + (light?1:0));
        poly(fades[tone], prior.concat([...ridge].reverse()));
        const endL = Math.round(priorCap*rings), endR = Math.round(cap*rings);
        const p = prior[endL], q = ridge[endR];
        const tongue = [p[0]*.55 + q[0]*.45, (p[1]+q[1])*.5 + r(1,.13*height)];
        poly(snow[(u>.52?2:0)+(light?1:0)], prior.slice(0,endL+1).concat([tongue],ridge.slice(0,endR+1).reverse()));
        // Narrow rock ribs split some of the gullies.
        if (i%3 !== 0) {
          const tooth = prior[Math.floor(endL*.5)];
          poly(fades[tone], [tooth, p, [p[0]*.72 + q[0]*.28, p[1]+4]]);
        }
      }
      prior = ridge;
      priorCap = cap;
    }
  }

  function village(x,y,count,scale) {
    for (let i=0; i<count; i++) {
      const a = x + r(-1,1)*count*4*scale, b = y-r(0,7)*scale;
      const w = r(2,7)*scale, h=r(2,4)*scale;
      fill(pick(['#f3e7d0','#cae0de','#ffe8b0']),a,b-h,w,h);
      poly('#bb6441',[[a-1,b-h],[a+w*.46,b-h-2*scale],[a+w+1,b-h]]);
    }
  }

  function sea(y, sunset) {
    const sky = sunset?'#ffcf95':'#b8eddf';
    const deep = sunset?'#244e6b':'#06638a';
    fill(wash(y,y+290, ...(sunset ? ['#fcc286','#84acb1','#3e7b96',deep] : ['#8ed6d7','#43bdc1','#1793ab',deep])),0,y,W,H-y);
    for (let i=0;i<850;i++) {
      const a=r(0,W),b=r(0,1);
      fill(pick([sky+'56','#f9f7d964',deep+'2b']),a,y+310*b*b,r(1,27),r(.5,1.65));
    }
    if (sunset) {
      for (let i=0;i<310;i++) {
        const b=r(0,1);
        fill(pick(['#ffecab99','#fffcd69a','#ffd483a3']),2545+r(-1,1)*(23+185*b),y+275*b*b,r(2,33),r(.4,2.1));
      }
    }
    for (const x of [1480, 1820, 2232, 2412, 2580, 2995]) {
      const b = y + r(25,92);
      const h = r(5,15);
      poly('#fff9dd',[[x,b],[x,b-h],[x-h*.53,b]]);
      poly('#ffe9bb',[[x+1,b],[x+1,b-h*.79],[x+h*.38,b]]);
      fill('#2d6778',x-h*.55,b,h,1.6);
      fill('#fcf4d7a8',x-h*1.23,b+2,h*1.4,.8);
    }
  }

  function headland(x, y, w, h, dark, light, trees=false) {
    const outline=[];
    for (let i=0;i<=48;i++) {
      const t=i/48;
      const a=x+w*t;
      const b=y - h*(.72+.15*Math.sin(t*14)+.13*Math.cos(t*24))*Math.pow(Math.sin(Math.PI*t),.66) + r(-1.4,1.4);
      outline.push([a,b]);
      if (trees && i>1 && i<47) poly(dark,[[a-3,b+3],[a,b-r(3,10)],[a+3,b+3]]);
    }
    poly(dark, outline);
    poly(light, outline.slice(22).concat([[x+w*.36,y],[x+w*.59,y-h*.23],[x+w*.48,y-h*.30],[x+w*.53,y-h*.36]]));
    fill('#ffedc4a5',x-4,y,w+7,1.3);
    fill('#19476331',x+4,y+2,w-7,2);
  }

  if (id==='everest') {
    // Three massifs recede through the spindrift. The last one falls
    // away on either side of a broken, blue-tinted glacier.
    hills(443,82,3,'#84c5e0',9);
    for(let x=36;x<W;x+=r(158,340)) mountain(x,r(271,408),r(130,330),r(155,365));
    fill(wash(237,560,'#abdfff00','#c3ebfffc'),0,237,W,323);
    for(const peak of [
      [220,351],[625,285],[1113,352],[1430,287],[1690,370],[1790,341],
      [1980,432],[2150,407],[2372,421],[2470,340],[2630,379],[2796,394],
      [2984,336],[3183,254],[3476,366],[3835,362],[4070,301]
    ]) mountain(...peak,r(155,395),r(160,366),false,710);
    fill(wash(372,710,'#c8f6ff00','#c4e9ffb8','#e8f9ffed'),0,372,W,338);
    for(let x=155;x<W;x+=r(190,345)) clouds(x,r(453,564),r(.71,1.65),.43);
    fill(wash(702,994,'#c7eeff','#74cae7','#29628e'),0,702,W,H-702);
    for(let i=0;i<880;i++){
      const x=r(0,W), y=r(706,996), d=r(5,65), rise=r(-14,14);
      poly(pick(['#eaffff9f','#8ff2ff83','#36638c70']),[[x,y],[x+d,y+rise],[x+d*.43,y+rise*.43+3]]);
    }
    for(const peak of [
      [110,508,355,290],[608,541,364,328],[1140,423,318,303],[1496,565,351,320],
      [1669,489,273,325],[1850,565,260,192],[1926,518,173,147],
      [2258,570,153,300],[2342,533,166,274],[2600,493,180,245],[2744,411,334,350],
      [3120,540,292,353],[3599,490,306,335],[3913,559,268,321]
    ]) mountain(...peak,false,849);
    fill(wash(593,850,'#7cc6ff00','#98d9f8be'),0,593,W,257);
    hills(845,100,9,'#86ceec',12);
    hills(894,98,3,'#468fc4',11);
    hills(945,97,7,'#294f7a',15);
  } else if(id==='vesuvius') {
    // Fumaroles drift inland, lit by the vents from below.
    const vent=2180, rim=491;
    for(let i=32;i>=0;i--) {
      const t=i/32, x=vent+321*t*t+r(-13,13), y=rim-284*t;
      const w=(16+76*t)*r(.7,1.44);
      oval(wash(y-w,y+w,'#b76b70','#643754','#3c2643'),x,y,w,w*.81);
    }
    for(let i=0;i<105;i++) {
      const t=r(), w=17+74*t, x=vent+321*t*t+r(-.88,.88)*w;
      const y=rim-284*t+r(-.62,.62)*w, rad=w*r(.17,.55);
      oval(wash(y-rad,y+rad,'#bc6a6759','#36183892'),x,y,rad*1.21,rad);
    }
    glow(vent,rim,144,'#ff5a0af0');
    for(let i=0;i<180;i++){
      const x=vent+r(-62,62), y=rim-r(0,1)**2*123;
      fill('#ffce72db',x,y,1.5,r(1,4));
    }
    hills(516,43,4,'#cf695b');
    hills(541,48,6,'#99455a');
    sea(568,false);
    fill(wash(568,893,'#ffae67','#934f6aa9','#471f4b65','#17173b8f'),0,568,W,H-568);
    for(let i=0;i<490;i++) {
      const t=r();
      fill(pick(['#ffdf98bf','#fd997273','#ffeebea3']),2445+r(-1,1)*(20+t*112),568+284*t*t,r(2,25),r(.6,2));
    }
    headland(2387,649,901,141,'#563247','#884055',true);
    headland(742,669,1215,157,'#6a3852','#954858',true);
    // Sloping walls of the caldera and rivers of magma.
    const floor=676;
    poly('#361a34',[[vent-32,rim],[vent+32,rim],[vent+102,585],[vent+339,floor],
      [vent-339,floor],[vent-102,585]]);
    for(let i=0;i<24;i++) {
      const side=i<12?-1:1, t=(i%12)/12;
      const flank=u=>[[vent+side*32*u,rim],[vent+side*106*u,584+r(-9,9)],[vent+side*342*u,floor]];
      const a=flank(t), b=flank(t+1/12);
      poly(pick(side<0?['#2e1c38','#3d2139','#47273e']:['#512240','#672a3b','#88343e']),[...a,...b.reverse()]);
    }
    for(const d of [-224,-91,-56,21,119,161,276]) {
      ctx.beginPath();
      ctx.moveTo(vent+d*.106,rim);
      for(let i=1;i<=15;i++) {
        const t=i/15;
        ctx.lineTo(vent+d*(.106+.894*t*t)+r(-8,8),rim+t*(floor-rim));
      }
      for(const [color,width] of [['#f62b0754',10],['#ff5517',4],['#ffd94b',1.4]]){
        ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
      }
    }
    glow(vent,rim,79,'#ff3d00fe');
    oval('#ffe171',vent,rim,33,4);
    headland(1220,716,1088,90,'#422643','#603048',true);
    headland(2525,737,1041,137,'#402440','#692d44',true);
    for(const [x,y,n] of [[2507,648,23],[2672,648,19],[1875,668,18],[2148,715,30],[2018,715,15],[2639,736,22]]){
      village(x,y,n,1.1);
      for(let i=0;i<55;i++) fill('#ffe079',x+r(-103,103),y+r(2,22),r(1,5),1);
    }
    headland(870,810,1162,142,'#251937','#39243d',true);
    headland(2320,878,1554,163,'#201831','#442040',true);
    village(1914,808,18,1.6);
    village(2445,876,13,1.6);
    hills(949,106,7,'#1e192d',6);
  } else if(id==='olympus') {
    for(let i=0;i<510;i++) fill('#fcece7aa',r(1,W),r(32,392),1.3,1.3);
    const bank=(y,size,shade)=>{
      fill(shade,0,y,W,H-y);
      for(let x=0;x<W;x+=r(.35,.83)*size) {
        const b=y+r(-.5,.1)*size, rad=r(.52,1.2)*size;
        const g=wash(b-rad,b+rad,'#fffbd7','#ffd6d4',shade,shade);
        oval(g,x,b,rad*1.32,rad);
      }
    };
    const palace=(x,y,s)=>{
      ctx.save();ctx.translate(x,y);ctx.scale(s,s);
      poly('#645596',[[-160,335],[-93,58],[-70,43],[-58,0],[60,0],[96,98],[142,335]]);
      poly('#423975',[[-160,335],[-93,58],[-70,43],[-58,0],[-31,0],[-95,335]]);
      poly('#df94ad',[[21,0],[60,0],[96,98],[142,335],[60,122]]);
      poly('#8874b0',[[15,0],[-10,107],[-40,170],[-20,73]]);
      poly('#393566',[[-41,0],[-84,121],[-50,56]]);
      for(let i=0;i<4;i++) fill(i%2?'#ffcf73':'#fffadc',-65+i*3,-i*4,130-6*i,4);
      fill('#6a4775',-48,-71,96,57);
      for(let i=-3;i<=3;i++) {
        const a=16*i;
        fill('#f58c54',a-4,-70,9,54);
        fill('#fff9cc',a-2,-70,7,54);
        fill('#ffce66',a-6,-20,13,5);
        fill('#ffce66',a-6,-70,13,5);
      }
      fill('#fffde5',-58,-75,116,7);
      poly('#ffe390',[[-65,-75],[0,-101],[65,-75]]);
      poly('#d47555',[[-47,-78],[0,-96],[47,-78]]);
      oval('#ffec86',0,-86,6,6);
      glow(0,-86,54,'#ffdf6de6');
      ctx.restore();
    };
    hills(488,89,2,'#8f87c9',6);
    bank(576,56,'#a79edc');
    for(const x of [528,1366,1765,2108,2406,2863,3608]){
      const y=r(346,425);
      glow(x,y+80,126,'#abdeffe0');
      ctx.beginPath();ctx.moveTo(x,y);
      for(let i=1;i<=13;i++)ctx.lineTo(x+r(-22,22)+i*2,y+i*19);
      ctx.strokeStyle='#99ecff72';ctx.lineWidth=8;ctx.stroke();
      ctx.strokeStyle='#fffce9';ctx.lineWidth=2;ctx.stroke();
    }
    for(const x of [258,845,1437,1854,2502,2690,3082,3607]) palace(x,r(461,521),r(.56,.99));
    fill(wash(359,619,'#bcaaff00','#bec3ff75'),0,359,W,260);
    bank(660,57,'#a091d2');
    for(const x of [485,1080,1632,1954,2349,2745,3294,3914]) palace(x,r(624,661),r(.84,1.26));
    bank(762,69,'#917dd0');
    bank(894,87,'#7761b5');
    bank(1020,80,'#503e86');
  } else if (id==='plunge') {
    // A cut through the peaks keeps the low sun in view from the start gate.
    hills(483,38,1,'#cb9096',4);
    for(const peak of [
      [320,290,325,268],[730,323,276,307],[1092,292,224,251],
      [1400,341,271,320],[1692,255,279,247],[1916,313,252,245],
      [2042,379,240,191],[2140,410,227,160],[2472,368,200,210],
      [2576,305,197,214],[2712,354,170,197],[2948,267,237,285],
      [3214,328,266,213],[3499,309,211,171],[3895,224,319,224]
    ]) mountain(...peak);
    fill(wash(382,549,'#ffbc8700','#faae92a3'),0,382,W,167);
    glow(2290,403,142,'#ffc357b8');
    oval('#fff9d5',2290,403,23,23);
    hills(535,46,5,'#7f7d9e');
    hills(558,35,3,'#536787');
    // Broken shafts of sunlight reflect between the headlands.
    fill(wash(575,936,'#faa580','#698baa','#30789b','#193761'),0,575,W,H-575);
    for(let i=0;i<1350;i++) {
      const t=r(), reflected=i<445;
      const x=reflected?2290+r(-1,1)*(27+t*133):r(0,W);
      fill(reflected?pick(['#ffe696d4','#ffb6748f','#fff4dbbc']):pick(['#cce7ff5a','#204b7842']),x,576+t*t*463,r(2,35),r(.55,2.25));
    }
    headland(895,641,1295,238,'#394c73','#697a95',true);
    headland(2385,614,712,132,'#465e81','#967e91',true);
    headland(2534,668,866,190,'#314664','#425579',true);
    headland(1191,722,829,223,'#203652','#455776',true);
    headland(2810,726,685,204,'#223d5d','#51597d',true);
    village(2114,641,19,.92);
    village(2505,614,13,.7);
    village(1954,722,12,1.09);
    village(2650,669,24,1);
    // A coastal ferry and a narrow wake give the valley some scale.
    poly('#d2f1ff66',[[2536,765],[2694,759],[2702,780]]);
    poly('#2c3c56',[[2471,754],[2545,754],[2543,764],[2482,764]]);
    fill('#ea4f36',2479,761,66,3);
    fill('#ffeee6',2485,742,55,12);
    fill('#de5935',2518,735,6,7);
    for(let i=0;i<11;i++) for(const y of [745,750]) fill('#253347',2487+i*4.8,y,3,2);
    fill('#fbf9db',2475,765,78,1.5);
  } else if (id==='alpine') {
    hills(425,53,1,'#93c6d8',6);
    hills(465,37,6,'#78acc6',4);
    for (const peak of [
      [160,370,220,255],[625,410,240,270],[1106,365,295,260],
      [1490,375,275,173],[1734,411,256,227],[2130,397,186,239],
      [2665,414,238,253],[2850,342,257,173],[3230,396,235,293],
      [3690,340,280,314],[4040,390,270,273],[1252,414,198,202],
      [1915,387,156,222],[2307,369,239,162],[2413,408,134,178]
    ]) mountain(...peak);
    fill(wash(400,546,'#afd9e300','#afd9e3bd'),0,400,W,155);
    hills(490,46,4,'#6795a3');
    hills(524,36,6,'#498797');
    hills(551,19,1,'#427c79',3);
    sea(572,false);
    headland(1550,598,570,146,'#316c70','#598b72',true);
    headland(2620,601,482,121,'#2e656b','#58906f',true);
    headland(1960,582,335,41,'#548685','#89a670',true);
    headland(2453,585,168,37,'#498380','#78a379',true);
    village(2203,582,15,1);
    village(2563,585,12,.82);
    village(2874,600,25,1.1);
  } else if (id==='coast') {
    sea(518,true);
    headland(600,532,1053,107,'#8e8390','#b99489');
    headland(1316,551,643,124,'#626e81','#a18176');
    headland(1655,582,582,109,'#445e72','#926e60');
    headland(1545,612,491,130,'#345469','#b28a60',true);
    headland(2872,542,402,64,'#827e87','#ad8b7e');
    headland(2360,588,67,41,'#526477','#ae8262');
    headland(2332,586,26,15,'#516577','#987d68');
    headland(2794,631,131,63,'#445c65','#98765c');
  } else if (id==='forest') {
    hills(416,48,1,'#bda297');
    hills(455,33,5,'#a58580');
    hills(480,56,6,'#98736e');
    hills(521,40,2,'#975e48');
    fill(wash(470,565,'#ffcf9600','#ffcf9687','#ffcf9600'),0,470,W,95);
    hills(546,34,5,'#9c5536',3);
    hills(578,28,3,'#c47d3b',4);
    sea(586,false);
    headland(1750,618,500,111,'#793e34','#b55729',true);
    headland(2490,610,590,88,'#803d34','#c36931',true);
    village(2120,616,19,1.15);
    hills(667,58,7,'#633b30',5);
    hills(730,82,5,'#3c4536',6);
  } else if (id==='desert') {
    hills(476,26,3,'#cf8c67');
    function mesa(x, bottom, w, h, palette) {
      const y=bottom-h;
      const left=x-w*.45, right=x+w*.45;
      poly(palette[0],[[left-h*.89,bottom],[left-h*.15,y+h*.66],[left,y+2],[x,y],[right,y+3],[right+h*.12,y+h*.6],[right+h,bottom]]);
      const edge=x+w*.16;
      poly(palette[1],[[edge,y+2],[right,y+3],[right+h*.12,y+h*.6],[right+h,bottom],[edge+.18*h,bottom],[edge-.06*h,y+h*.75]]);
      for (let i=0;i<8;i++) {
        const x1=r(left,right),dx=r(-1,1)*w*.07;
        const low=r(.31,.74);
        poly(palette[2],[[x1,y+3],[x1+r(1,7),y+4],[x1+dx,y+low*h]]);
      }
      for (const t of [.07,.15,.51,.65]) {
        const k=h*t*.17;
        fill(palette[3],left-k,y+h*t,w*.9+k*2,r(1,5));
      }
      fill(palette[1],left-3,y,w*.9+7,3);
    }
    const far=['#bc7462','#e49b6d','#c989696e','#f6ab7873'];
    const near=['#994a39','#e7854a','#753638a9','#ffc07654'];
    for(let x = 0; x<W; x+=r(85,240)) mesa(x,541,r(50,208),r(60,145),far);
    fill(wash(413,554,'#ffc98300','#ffc98389'),0,413,W,138);
    hills(536,25,7,'#cf7040');
    for(const a of [[590,188,102],[1060,141,209],[1460,93,166],[1685,180,153],[1983,168,163],[2086,34,127],[2350,63,136],[2383,21,149],[2684,177,206],[3030,126,181],[3650,271,209]]) mesa(a[0],580,a[1],a[2],near);
    hills(594,35,9,'#ac4d33');
    hills(647,40,5,'#dc8042');
    hills(677,70,1,'#984432');
    hills(756,65,3,'#78392c');
  } else {
    hills(467,35,7,'#936583');
    mountain(2210,363,324,356,true);
    fill(wash(391,536,'#fa908000','#fa908059'),0,391,W,145);
    hills(481,42,1,'#544675');
    hills(537,48,5,'#393a62');
    const town = hills(583,47,9,'#2a2a4c');
    for (let i=0;i<2450;i++) {
      const x=r(3,W-3),y=town(x)+r(5,104);
      const color=pick(['#ffb17d','#ed8b6a','#f5c498','#9ed0de']);
      if(i%11===0) glow(x,y,8,color+'53');
      fill(color,x,y,r(.8,2.5),r(.65,1.7));
    }
    hills(655,78,6,'#1e2242',4);
    hills(746,61,3,'#151934',5);
  }
  return cv;
}

export function vista(course) {
  const geometry = new THREE.SphereGeometry(560,64,24);
  const uv = geometry.getAttribute('uv');
  // Three's default sphere starts on -X. Turn the equator to put
  // the panorama centre on -Z and map the top of the image to +45°.
  geometry.rotateY(Math.PI/2);
  // The new summit routes look down into a much deeper valley. Keep
  // the lower slopes in view through the steepest pitches.
  const offset = horizons[course.id] ?? (course.id==='cable' ? .409 : course.id==='tide' ? .42 :
    ['everest','vesuvius','olympus','prism'].includes(course.id) ? .33 : .5);
  for (let i=0;i<uv.count;i++) uv.setXY(i, 1-uv.getX(i), Math.max(0,Math.min(1,uv.getY(i)*2-offset)));
  const map = new THREE.CanvasTexture(panorama(course.id));
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  // Release the old backing store immediately when switching courses.
  map.addEventListener('dispose', () => { map.image.width = map.image.height = 1; });
  const sky = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    map, side:THREE.BackSide, fog:false, depthWrite:false
  }));
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  const group = new THREE.Group();
  group.add(sky);
  group.userData.valley = { map, offset };
  return group;
}
