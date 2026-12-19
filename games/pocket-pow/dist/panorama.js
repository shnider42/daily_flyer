// The scenery is painted once. Keep the camera free to pan across a much wider
// strip than the viewport, even on a narrow phone.
const skies = [
  {
    sky: ['#1264ab','#56afe3','#abdef7','#fff6dc'],
    halo: '#fff4cb', sun:'#fffbea', cloud:'#fff9eb', shade:'#d7f0fe',
    peaks:['#25568d','#3777ab','#6ca5cf','#91cae8','#c7e8f8','#e5f6ff','#fffdf4'],
    mist:'#c3e2f6', pines:['#4f90b7','#306890','#144c72']
  },{
    sky: ['#65579a','#be80ac','#ffaa89','#ffe199'],
    halo:'#ffde83', sun:'#fffac9', cloud:'#ffce96', shade:'#cd7191',
    peaks:['#352d66','#514278','#796192','#a889b1','#eda4ab','#ffba9b','#ffe1b3'],
    mist:'#f7cfbf', pines:['#947499','#60577f','#3b3e69']
  },{
    sky:['#061838','#0b4062','#237299','#77c0c8'],
    halo:'#bdfcf4', sun:'#e9fffa', cloud:'#82dbe0', shade:'#4397a5',
    peaks:['#081c3c','#102853','#203f6c','#295584','#417ba0','#64adc5','#b3e4eb'],
    mist:'#6082b0', pines:['#284873','#132b54','#071839']
  }
];
export function paintPanorama(canvas, index = 0) {
  const c = canvas.getContext('2d'), W = 3072, H = 580, sx = 1935, sy = 150;
  const p = skies[index], night = index === 2;
  let seed = 978341 + index * 124;
  const random = () => (seed = (Math.imul(1664525,seed)+1013904223)>>>0) / 4294967296;
  const between = (a,b) => a+(b-a)*random();
  const pick = arr => arr[Math.floor(random()*arr.length)];
  const mix = (a,b,t) => [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  function path(points) {
    c.beginPath();
    c.moveTo(points[0][0],points[0][1]);
    for(let i=1;i<points.length;i++) c.lineTo(points[i][0], points[i][1]);
    c.closePath();
  }
  function poly(points, color, opacity=1) {
    path(points); c.globalAlpha=opacity; c.fillStyle=color; c.fill();
  }
  function rect(color, x,y,w,h, opacity=1) {
    c.fillStyle=color; c.globalAlpha=opacity; c.fillRect(x,y,w,h);
  }
  function wash(color,y0,y1,opacity=1) {
    const g=c.createLinearGradient(0,y0,0,y1);
    g.addColorStop(0,color+'00'); g.addColorStop(1,color);
    rect(g,0,y0,W,y1-y0,opacity);
  }
  function glow(x,y,size,col,alpha) {
    const g=c.createRadialGradient(x,y,0,x,y,size);
    g.addColorStop(0,col);
    g.addColorStop(0.32,col+'74');
    g.addColorStop(1,col+'00');
    rect(g,x-size,y-size,size*2,Math.min(H-y+size,size*2),alpha);
  }

  c.save(); c.setTransform(canvas.width/W,0,0,canvas.height/1152,0,0);
  rect(p.mist,0,0,W,1152);
  const sky=c.createLinearGradient(0,0,0,410);
  p.sky.forEach((color,i)=>sky.addColorStop([0,.42,.73,1][i],color));
  rect(sky,0,0,W,H);

  if(night) {
    for(let i=0;i<630;i++){
      const x=random()*W, y=random()*380, w=between(.55,2.25);
      rect('#f7ffff',x,y,w,w,between(.35,1));
      if(i%23===0) glow(x,y,9,p.halo,.58);
    }
    // Vertical light curtains whose hems follow a folded arc.
    for(let i=0;i<3;i++) {
      const g=c.createLinearGradient(0,-1,0,0);
      const col=['#46fbcc','#45e5ff','#60ffbb'][i];
      g.addColorStop(0,'#927ced00'); g.addColorStop(.66,col+'54');
      g.addColorStop(.92,col+'cc'); g.addColorStop(1,col+'00');
      for(let x=0;x<W;x+=3) {
        const t=x/280+i*3.5, a=Math.sin(t);
        const y=125+72*a+36*Math.sin(2.2*t+.9)+6*Math.sin(12*t);
        const h=between(175,225)+60*Math.sin(3*t);
        c.save(); c.translate(x,y); c.transform(1,0,-.25*h,h,0,0);
        rect(g,0,-1,3.1,1,between(.5,.84)*(.57+.42*Math.cos(1.2*t))); c.restore();
      }
    }
  }
  glow(sx,sy,night?185:580,p.halo,night ? .41 : .66);
  glow(sx,sy,night?72:175,p.halo,.78);
  c.globalAlpha=1; c.fillStyle=p.sun;
  c.beginPath(); c.arc(sx,sy,night?26:37,0,Math.PI*2);c.fill();

  // Long wind-sheared clouds and the scattered lenticular wisps below them.
  function cloud(x,y,w,h) {
    const cloudShape=[[0,0],[.15,-.17],[.1,-.07],[.25,-.16],[.38,-.53],
      [.42,-.43],[.53,-.68],[.56,-.66],[.78,-1],[.65,-.71],[.7,-.72],
      [.58,-.37],[.85,-.41],[.8,-.33],[1,-.32],[.66,-.14],[.77,-.11],[.39,0]];
    const lean=.11*(1+Math.sin(x*.039)), height=.84+.23*Math.sin(x*.1);
    poly(cloudShape.map(([u,v])=>[x+w*(u+lean*v),y+h*v*height+between(-1,1)]),p.cloud,between(.28,.75));
    poly([[x+w*.17,y],[x+w*.65,y-h*.17],[x+w*.4,y+4]],p.shade,.6);
    for(let j=0;j<5;j++){
      const a=x+between(.08,.87)*w, b=y+between(1,14);
      poly([[a,b],[a+between(.13,.33)*w,b-between(1,7)],[a+w*.065,b+2]], p.cloud,between(.22,.7));
    }
  }
  if(!night) {
    [[20,121,370,40],[378,56,350,32],[703,152,301,72],[1076,108,228,24],
      [1503,171,214,27],[1730,196,259,13],[2016,107,341,46],[2370,157,435,67],
      [2630,96,300,50]].forEach(([x,y,w,h])=>cloud(x,y+(index?between(-45,50):0),w,h));
    for(let x=0;x<W;x+=between(183,280)) cloud(x,between(226,308),between(129,355),between(20,70));
  }

  // Break a ridge or a gully into progressively smaller angular rock edges.
  function rough(points, amount, steps) {
    for(let level=0;level<steps;level++) {
      const output=[points[0]];
      for(let i=1;i<points.length;i++) {
        const a=points[i-1], b=points[i], m=mix(a,b,between(.33,.67));
        const t=between(-amount,amount);
        output.push([m[0]+t*(b[1]-a[1]),m[1]-t*(b[0]-a[0])],b);
      }
      points=output; amount*=.9;
    }
    return points;
  }
  // Each summit has a sunlit flank and a cold face. Sculpt a few descending
  // buttresses and streaks of exposed rock along the grain of each flank.
  function summit(x,y,w,h,detail) {
    const pal=p.peaks;
    w *= 1.44;
    const peak=[x,y], foot=[x+w*between(-.38,.32),y+h];
    const spine=rough([peak,mix(peak,foot,.35),foot],.16,4);
    const left=[x-w*between(.76,1.35),y+h], right=[x+w*between(.76,1.35),y+h];
    function edge(base) {
      const a=mix(peak,base,between(.25,.48)), b=mix(peak,base,.67);
      a[1]+=h*between(-.11,.12); b[1]+=h*between(-.1,.12);
      return rough([peak,a,b,base],.21,detail?5:3);
    }
    const l=edge(left), r=edge(right);
    poly([...l,...r.slice().reverse()],pal[2]);
    for(const side of [-1,1]) {
      const lit=x<sx ? side>0 : side<0, ridge=side>0?r:l, sidePath=[...ridge,...spine.slice().reverse()];
      poly(sidePath,pal[lit?6:2]);
      c.save(); c.clip();
      // Broad folds.
      for(let i=0;i<8;i++) {
        const a=ridge[Math.floor(between(.03,.7)*ridge.length)];
        const b=[a[0]+side*w*between(-.17,.23),y+h];
        const d=[b[0]+side*w*between(.13,.48),y+h];
        poly([...rough([a,b],.094,3),...rough([d,a],.093,3)],pal[pick(lit?[3,4,4,5,5,6]:[0,1,1,3,4])]);
      }
      // Broken cornices catch the light; long gullies carry the shade down.
      if(detail) for(let i=0;i<52;i++) {
        const t=between(.012,.62)**1.45;
        const a=mix(ridge[Math.floor(t*(ridge.length-1))],foot,between(0,.33));
        const u=between(.03,.234);
        const b=[a[0]+w*u*side*between(-.22,.75),a[1]+u*h];
        const d=[a[0]+w*u*side*between(.06,.46),a[1]+u*h*between(.14,.53)];
        const color=pal[pick(lit?[0,1,2,3,3,4,5,6,6,6]:[0,0,1,1,2,3,3,4,5])];
        poly([...rough([a,b],.108,2),...rough([b,d,a],.11,2)],color,between(.62,1));
      }
      c.restore();
    }
  }
  for(let x=0;x<W+140;x+=between(80,185)) {
    const y=between(221,310);
    summit(x,y,between(140,363),503-y,false);
  }
  rect(p.mist,0,453,W,H-453);
  wash(p.mist,120,470,.84);
  const groups=[
    [[60,206,352],[370,227,330],[693,128,410],[901,265,330],[1512,295,203],[1760,249,248],[2060,256,312],[2310,136,372],[2530,231,325],[2810,177,350],[3100,230,417]],
    [[159,125,390],[492,244,357],[761,204,287],[1057,291,283],[1445,242,225],[1598,282,200],[1729,309,290],[2208,214,400],[2480,135,404],[2749,216,328],[3096,139,450]],
    [[42,221,331],[314,148,336],[594,252,320],[1004,281,280],[1228,170,327],[1421,249,277],[1744,284,214],[2020,234,328],[2351,177,421],[2711,200,320],[2971,161,370]]
  ];
  for(const [x,y,w] of groups[index]) summit(x,y,w,547-y,true);
  wash(p.mist,125,445,.72);
  const near=[
    [[375,139,505],[965,190,352],[1111,241,273],[1287,159,304],[1394,250,228],[1616,337,195],[1918,299,240],[2155,181,371],[2349,258,329],[2679,151,459]],
    [[315,187,429],[776,179,365],[1219,156,416],[1378,300,232],[1640,203,312],[1755,278,273],[2005,251,239],[2143,164,312],[2432,239,267],[2916,173,365]],
    [[130,168,349],[421,233,278],[832,157,453],[1012,198,362],[1293,270,333],[1503,196,351],[1641,256,229],[1867,278,236],[2145,136,376],[2511,232,309],[2833,158,434]]
  ];
  for(const [x,y,w] of near[index]) summit(x,y,w,570-y,true);
  glow(sx,sy,night?160:345,p.halo,night ? .14 : .33);
  wash(p.mist,226,443);
  rect(p.mist,0,443,W,H-443);
  // Overlapping forested ridges frame the open valley at the centre.
  function foothills(level) {
    const points=rough([[0,287],[462,321],[882,263],[1125,345],[1372,413],
      [1556,456],[1781,396],[2059,357],[2406,279],[2686,339],[W,251]]
      .map(([x,y])=>[x,y+level*42+between(-22,22)]),.105,4);
    const pts=[];
    for(let i=1;i<points.length;i++) {
      const a=points[i-1], b=points[i];
      const n=Math.ceil((b[0]-a[0])/(2.1+level*1.9));
      for(let j=0;j<n;j++) {
        const [x,y]=mix(a,b,j/n), h=between(2,6)*(1+level*1.64);
        pts.push([x,y],[x+1+level*.9,y-h]);
      }
    }
    const fade=c.createLinearGradient(0,120+level*98,0,490+level*26);
    fade.addColorStop(0,p.pines[level]);
    fade.addColorStop(1,p.mist);
    poly([[0,H],...pts,[W,points.at(-1)[1]],[W,H]],fade);
  }
  for(let i=0;i<3;i++) foothills(i);
  c.restore();
}
