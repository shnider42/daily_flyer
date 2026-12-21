// Boston streetscape, drawn once per district. World coordinates are centered
// on the intersection. All the detail, including the weathering, is seeded.
export function paintMap(c, district) {
  const evening = district === 1, snow = district === 2, circle = district === 3;
  const pi = Math.PI, tau = pi * 2, ink = '#1c2935', shade = '#14243c44';
  let seed = 7413;
  function rnd() { seed = Math.imul(1664525, seed) + 1013904223 | 0; return (seed >>> 0) / 4294967296; }
  const pick = arr => arr[Math.floor(rnd()*arr.length)];
  function box(x,y,w,h,col,r=0) {
    c.fillStyle=col;
    if (!r) { c.fillRect(x,y,w,h); return; }
    c.beginPath(); c.roundRect(x,y,w,h,r); c.fill();
  }
  function dot(x,y,r,col) {
    c.fillStyle=col; c.beginPath(); c.arc(x,y,r,0,tau); c.fill();
  }
  function line(x1,y1,x2,y2,w,col) {
    c.beginPath(); c.moveTo(x1,y1); c.lineTo(x2,y2);
    c.strokeStyle=col; c.lineWidth=w; c.stroke();
  }
  function poly(p,col) {
    c.beginPath(); c.moveTo(p[0],p[1]);
    for (let i=2;i<p.length;i+=2) c.lineTo(p[i],p[i+1]);
    c.fillStyle=col; c.fill();
  }
  function grad(x,y,u,v,a,b) {
    const g=c.createLinearGradient(x,y,u,v);
    g.addColorStop(0,a); g.addColorStop(1,b); return g;
  }
  function at(x,y,a,f) {
    c.save(); c.translate(x,y); c.rotate(a); f(); c.restore();
  }
  function grain() {
    const t=document.createElement('canvas');
    t.width=t.height=256;
    const p=t.getContext('2d'), im=p.createImageData(256,256);
    for(let i=0;i<im.data.length;i+=4) {
      im.data[i]=im.data[i+1]=im.data[i+2]=rnd()<.5 ? 0 : 255;
      im.data[i+3]=rnd()*12;
    }
    p.putImageData(im,0,0);
    return c.createPattern(t,'repeat');
  }
  c.save();
  const fleck=grain();
  const paving=snow?'#cbd6dc':'#d4b99a', stripe=snow?'#d6dfe0b0':'#eee7d6df';
  box(-950,-950,1900,1900,snow ? '#637386' : grad(-500,-450,550,540,'#344150','#4b535d'));
  box(-950,-950,1900,1900,fleck);
  for(let arm=0;arm<4;arm++) at(0,0,arm*pi/2,()=>{
    // Ruts, utility cuts and worn turning tracks under the paint.
    for(const y of [-112.5,-37.5,37.5,112.5]) {
      for (const d of [-13,13]) {
        box(130,y+d-9,830,18,'#1a24300b');
        box(59,y+d-5,901,10,snow?grad(59,0,182,0,'#1e314400','#1e314439'):'#1a24300c');
      }
    }
    if(!circle) for(let j=0;j<3;j++) {
      c.beginPath(); c.arc(199,-199,159+j*11,pi/2,pi);
      c.lineWidth=7; c.strokeStyle='#1622340d'; c.stroke();
    }
    for(let i=0;i<10;i++) {
      let x=rnd()*740+186, y=rnd()*248-124;
      box(x,y,25+rnd()*64,10+rnd()*23,'#1b253111',2);
      if (i%2) continue;
      for(let j=0;j<7;j++) {
        let u=x+rnd()*14-4, v=y+rnd()*12-2;
        line(x,y,u,v,1.3,'#131e2a77'); x=u; y=v;
      }
    }
    for (const d of [-4,1.5]) box(230,d,745,2.5,snow?'#e6c57f99':'#ebbd5b');
    for(let i=253;i<950;i+=50) for(const y of [-75,75]) box(i,y-1.5,24,3,stripe);
    for(const y of [-138,136]) box(227,y,734,2,'#eeede594');
    box(228,-143,5,139,stripe);
    // Crosswalks.
    for(let i=0;i<14;i++) box(183,-143+i*21,38,12,stripe,1);
    for (let i=0;i<440;i++) {
      const x=rnd()<.55 ? 183+rnd()*50 : rnd()*740+183;
      box(x,296*rnd()-148,1+rnd()*5,rnd()*2.3,'#30394a55');
    }
    const mx=295+rnd()*170,my=arm%2?55:-19;
    dot(mx,my,10,'#202833'); dot(mx,my-1,8.5,'#60666c'); dot(mx,my-1,7.2,'#333b42');
    for(let i=-4;i<6;i+=3) line(mx-4,my+i-1,mx+4,my+i-1,1,'#596268');
    // Each quadrant has two independent curb ramps and a granite curb.
    function corner(d,col) {
      c.fillStyle=col; c.beginPath(); c.moveTo(960,150+d);
      c.lineTo(196,150+d); c.arcTo(150+d,150+d,150+d,196,46-d);
      c.lineTo(150+d,960); c.lineTo(960,960); c.fill();
    }
    corner(-8,'#17233466'); corner(-3,'#1b2533');
    corner(0,snow?'#eff8ff':'#f8e2bf'); corner(6,snow?'#9caebe':'#a68c73'); corner(8,paving);
    for(let i=174;i<950;i+=27) {
      line(i,159,i,952,1,'#74605333'); line(159,i,952,i,1,'#74605333');
      if(i>200) {
        line(i,150,i,157,1,'#645c5066'); line(150,i,157,i,1,'#645c5066');
      }
    }
    for(let i=0;i<2;i++) {
      c.save(); if(i) c.transform(0,1,1,0,0,0);
      box(184,150,36,16,'#8c756255',1); box(186,151,32,12,snow?'#ebd6ab':'#d78b51',1);
      for(let x=189;x<218;x+=4) for(let y=154;y<=160;y+=3) dot(x,y,.9,'#71342977');
      for(let x=265;x<950;x+=384) {
        box(x,140,21,9,'#202a35',1);
        for(let k=2;k<=20;k+=4) box(x+k,141,1.3,7,'#777671');
      }
      for(let k=0;k<(snow?600:235);k++) {
        let x=193+rnd()*761,y=151+rnd()**2*25*(rnd()>.45?1:-1);
        if(snow) dot(x,y,rnd()*5,'#f0fbff6b');
        else box(x,y,2+rnd()*3,2,pick(['#c55726ac','#f2ab3eab','#ffd268bf','#723e2e7c']),1);
      }
      c.restore();
    }
  });
  if(circle) {
    for(let i=0;i<21;i++) {
      const a=i*tau/21;
      c.beginPath(); c.arc(0,0,159,a,a+.16); c.strokeStyle=stripe; c.lineWidth=3; c.stroke();
    }
    for (const [r,col] of [[102,'#242e3a'],[96,'#ffdfaa'],[91,'#9f6354'],[77,'#efd8ad'],[74,'#6a893c'],[47,'#caa379'],[40,'#ffebc2'],[35,'#477679'],[31,'#76c0b9']]) dot(0,0,r,col);
    for(let i=0;i<30;i++) at(0,0,i*tau/30,()=>{
      line(77,0,91,0,1,'#67362b7a');
      dot(63,4,11,'#2e5d39'); dot(59,1,9,'#749d44');
      for (let j=0;j<6;j++) dot(55+rnd()*12,rnd()*12-7,2.6,pick(['#fa983c','#facc50','#d6503b']));
    });
    for(let i=0;i<12;i++) at(0,0,i*tau/12,()=>{
      dot(23,0,4,'#b4e6da'); line(23,0,5,-7,1.5,'#eefff2');
    });
    dot(4,5,14,'#2e6966'); dot(0,-3,15,'#f5d596'); dot(0,-3,12,'#539b96');
    dot(0,-5,7,'#d5b775'); dot(-1,-9,5,'#ffedbd');
  }

  // Architectural details are in roof and facade coordinates, facing south.
  const brick=['#be5c44','#d17b4b','#913f32','#d69760','#ad4930','#a04438'];
  const canvas=['#297569','#bd3c2a','#ad3e30','#2f6063','#da8131'];
  function awning(x,y,w,col) {
    box(x+5,y+6,w,15,'#2b24307d',2);
    box(x,y,w,16,'#632c2b');
    const n=Math.floor(w/7);
    for(let i=0;i<n;i++) {
      box(x+w*i/n,y,w/n+.3,14,i%2?'#ffe3b3':col,1);
      box(x+w*i/n,y+12,w/n,4,'#18132140',1);
    }
    box(x,y,w,3,snow?'#e2f6ff':'#fff0c844',1);
  }
  function chimney(x,y) {
    poly([x,y,x+21,y,x+36,y+21,x+16,y+21],shade);
    box(x,y,21,16,'#874230'); box(x-2,y-4,25,12,snow?'#dbe4ea':'#d78956',1);
    for(let i=0;i<3;i++) box(x+1+i*7,y-2,5,6,'#513028',1);
  }
  function vent(x,y) {
    box(x+5,y+9,31,28,shade,1);
    box(x,y,30,30,'#515964',1); box(x,y,30,25,snow?'#ecf3fc':'#ccbeaa',1);
    dot(x+15,y+12,10,'#515862');
    for(let j=0;j<6;j++) at(x+15,y+12,j*tau/6,()=>line(-1,0,4,6,3,'#879090'));
    dot(x+15,y+12,3,'#b2b7b2');
  }
  function deck(w,h) {
    box(9,9,w-18,h-18,'#483b3a',2);
    for(let i=12;i<h-17;i+=7) box(12,i,w-24,6,i%2?'#b27348':'#c6875a');
    for(let i=18;i<w-12;i+=17) {
      line(i,9,i+6,22,2,shade);
      dot(i,10,2.6,ink);
      dot(i,10,1.7,'#fff4ba');
    }
    for (let i of [0,1]) {
      const x=w*(.29+.42*i),y=h*.43;
      for(let a=0;a<4;a++) at(x,y,a*pi/2,()=>{
        box(15,-6,14,14,shade,2); box(14,-6,12,12,'#35525a',2);
        box(14,-6,9,12,'#f5c478',2);
      });
      dot(x+9,y+10,20,shade); dot(x,y,19,'#2c5857');
      for(let j=0;j<8;j++) at(x,y,j*pi/4,()=>poly([0,0,19,0,13.5,13.5],j%2?'#fff1cc':'#358783'));
      dot(x,y,3,'#185558');
    }
    box(18,h-34,w-36,16,'#944b38',3);
    for(let i=26;i<w-22;i+=9) {
      dot(i,h-26,9,'#2b5037'); dot(i-2,h-30,7,'#689344');
      dot(i-5,h-32,3,i%2?'#faaf52':'#ffd98c');
    }
  }
  function building(x,y,w,h,n,side,row) {
    const shop=!row && (district===0 || district===3 || (side>0&&n===0));
    const front=shop?64:57, pitched=shop ? n===1 || (side<0 && y<0) : n%3!==1 || district===1 || snow;
    const roof=pick(['#695655','#857269','#645b57','#7e7770','#757781']);
    const wall=pick(brick), cover=pick(canvas);
    const cols=Math.max(3,Math.floor(w/32)), dx=(w-18)/cols;
    at(x,y,0,()=>{
      poly([0,0,w,0,w+52,76,w+52,h+front+46,52,h+front+46,0,h+front],shade);
      box(0,h,w,front,wall);
      for(let i=0;i<100;i++) box(rnd()*(w-8),h+rnd()*front,8,3,i%2?'#34141b1a':'#f0be9530');
      box(0,h+front-4,w,4,'#643632');
      for(let k=0;k<cols;k++) {
        const tx=9+k*dx;
        box(tx,h+11,dx-9,17,'#783c32');
        box(tx+1,h+10,dx-11,15,ink);
        box(tx+3,h+12,dx-16,5,'#72a2ae');
        box(tx+dx/2-5,h+10,1.5,15,'#edc397');
        box(tx-2,h+8,dx-5,3,'#ffcf90'); box(tx-2,h+25,dx-5,3,'#e9b886');
        box(tx,h+front-23,dx-4,22,'#52322f');
        box(tx+2,h+front-23,dx-9,20,ink);
        box(tx+4,h+front-18,dx-13,12,(rnd()<(evening ? .75 : .4) || snow)?'#ffc46e':'#568891');
        box(tx+dx/2-4,h+front-21,2,18,ink);
      }
      if(shop) {
        box(2,h+30,w-4,18,ink);
        c.fillStyle='#fff1c1'; c.font='bold 13px sans-serif'; c.textAlign='center'; c.textBaseline='middle';
        const sign=district===3 ? ['BOAT CO.','BAKERY','GRILL'] : district ? ['BOOKS','CAFE','GROCERY'] : side>0 ? ['PIZZA','MARKET','DELI'] : ['CAFE','RECORDS','BAGELS'];
        const alt=district===3?['SAILS','WHARF','DOCKS']:['NOODLES','FLORIST','CHOWDER'];
        c.fillText((y>0&&(district===0||circle)?alt:sign)[n%3],w/2,h+39);
        awning(4,h+48,w*.42,cover); awning(w*.58-4,h+48,w*.42,cover);
      } else {
        const z=w/2-15;
        box(z,h+front-28,30,30,'#e1b088'); box(z+4,h+front-26,22,25,ink);
        box(z+6,h+front-23,8,20,cover); box(z+16,h+front-23,8,20,cover);
        for(let i=0;i<3;i++) box(z-2-i*2,h+front+i*4,34+i*4,4,i%2?'#8e7b6f':'#d0b098');
      }
      box(0,h-2,w,9,'#291c275e');
      box(0,0,w,h,ink);
      box(2,2,w-4,h-5,snow?'#c5d5e0':roof);
      if(pitched) {
        poly([3,3,w-3,3,w-22,h/2,22,h/2],snow?'#e3eff6':'#68717b');
        poly([3,h-4,22,h/2,w-22,h/2,w-3,h-4],snow?'#afc2d4':'#374251');
        for(let i=10;i<h-5;i+=7) box(4,i,w-8,1,'#181a252e');
        box(19,h/2-2,w-38,5,snow?'#f9ffff':'#938c85',1);
        for(let i=0;i<cols-1;i++) {
          let tx=12+i*(w-38)/(cols-1);
          box(tx+5,h-29,26,24,shade);
          box(tx,h-27,20,20,'#ecc89e'); box(tx+3,h-25,14,15,ink);
          box(tx+4,h-24,6,10,'#7b9ea8');
          poly([tx-3,h-26,tx+10,h-40,tx+23,h-26],snow?'#f1f8ff':'#ad6847');
        }
        chimney(w-31,20);
      } else if(shop && n===0 && y>0 && !district) {
        deck(w,h);
      } else {
        for(let j=0;j<h-20;j+=19) box(4,j+5,w-8,1,'#1e293a36');
        box(5,4,w-10,8,shade);
        box(5,4,5,h-8,shade);
        box(21,29,3,h-65,'#b5b1a9'); box(21,27,w-59,3,'#b5b1a9');
        vent(10,17);
        if(w>135) vent(46,17);
        const k=w-53;
        box(k+6,h-64,40,50,shade);
        box(k,h-71,40,48,'#454e5a');
        box(k,h-71,40,42,snow?'#e6f6ff':'#d2c5af');
        for(let i=0;i<3;i++) for(let j=0;j<2;j++) box(k+3+12*i,h-68+j*19,10,17,grad(k,h-68,k+30,h-32,'#8fbac5','#395064'));
        chimney(13,h-28);
      }
      box(0,0,w,4,snow?'#ffffff':'#ccb195');
      box(0,h-5,w,5,snow?'#f1f9ff':'#edc190');
      box(w-4,0,4,h,snow?'#e5f0f8':'#ac7959');
      box(0,0,3,h,'#32282980');
    });
  }

  // The T entrance, pocket parks and sidewalk furniture.
  const trees=[];
  function tree(x,y,r) {
    box(x-15,y-15,30,30,snow?'#a2adb2':'#886649',5);
    dot(x,y,14,snow?'#d8e3e6':'#7d853f'); trees.push({x,y,r});
  }
  function canopy({x,y,r}) {
    const pal=snow?['#4b626d','#617987','#8297a1','#d2e4ec','#f0f8ff']:pick([
      ['#5a4d2a','#8a6529','#ce8226','#edaa34','#ffce52'],
      ['#58302b','#923d21','#bd5726','#ea7835','#ffae44'],
      ['#2a4a36','#426337','#6b8737','#9eaa3f','#becd62'],
      ['#563027','#88362b','#b94428','#d95832','#f47f3a']
    ]);
    dot(x+22,y+28,r*1.04,'#15273843');
    dot(x+16,y+21,r,'#15273834');
    line(x,y,x-3,y-17,7,'#553e31');
    at(x-3,y-13,0,()=>{
      dot(2,4,r*.88,pal[0]);
      for(let n=0;n<14;n++) {
        const a=n*tau/14,d=r*(.58+.19*rnd()), X=Math.cos(a)*d, Y=Math.sin(a)*d;
        dot(X+2,Y+3,r*.31,pal[0]); dot(X,Y,r*.31,pal[1]);
      }
      dot(0,-2,r*.78,pal[1]);
      for(let j=0;j<52;j++) {
        const a=rnd()*tau,d=Math.sqrt(rnd())*r*.86, X=Math.cos(a)*d-1, Y=Math.sin(a)*d-2;
        const k=X+Y>r*.28 ? 1 : X+Y<-.46*r?3:2;
        dot(X,Y,r*(.09+.16*rnd()),pal[k]);
        dot(X-r*.07,Y-r*.09,r*(.04+.08*rnd()),pal[k+1]);
      }
    });
  }
  function bench(x,y,a) {
    at(x,y,a,()=>{
      box(-17,-4,40,18,shade,3);
      box(-19,-8,38,16,ink,2);
      for(let i=-7;i<8;i+=5) box(-18,i,36,3,snow?'#dde5ed':'#c8854b');
      for(let i of [-15,13]) box(i,-8,2,16,ink);
    });
  }
  function park(x,y) {
    box(x,y,322,195,'#885d45',20);
    box(x+4,y+4,314,187,snow?'#deebf3':'#829d4a',17);
    for(let i=0;i<600;i++) box(x+10+rnd()*300,y+12+rnd()*167,rnd()*6,rnd()*3,pick(['#fff4a338','#38482744']));
    box(x+119,y,83,195,paving); box(x,y+64,322,68,paving);
    for (const dx of [28,258]) for (const dy of [35,166]) tree(x+dx,y+dy,48);
    bench(x+88,y+50,0); bench(x+240,y+145,pi);
    // Small glass transit headhouse and roundel.
    at(x+161,y+105,0,()=>{
      box(-39,-55,102,139,shade,4);
      box(-44,-68,88,125,ink,4);
      for(let i=0;i<6;i++) box(-37,25+i*5,74,3,'#8b9091');
      box(-48,-69,96,96,'#194638',4);
      for(let i=0;i<3;i++) for(let j=0;j<3;j++)
        box(-42+i*30,-63+j*28,26,24,grad(-40,-63,40,18,snow?'#e4f6ff':'#8fbaba','#305362'),2);
      dot(0,-19,30,ink); dot(0,-19,26,'#fff8dd');
      box(-16,-34,32,7,ink); box(-4,-30,8,27,ink);
    });
  }
  function signal(x,y,a) {
    at(x,y,a,()=>{
      dot(0,0,6,ink); line(0,0,0,-24,4,ink);
      if(circle) {
        poly([-11,-27,11,-27,0,-8],'#ae3520');
        poly([-6,-24,6,-24,0,-13],'#f7f5dc');
        return;
      }
      box(-12,-26,24,10,'#e4ac59',2); box(-11,-25,22,8,ink,2);
      for(let j=0;j<3;j++) dot(-7+7*j,-21,2.6,['#853930','#ffd571','#22614c'][j]);
    });
  }
  seed = 72+(snow ? 1 : district);
  for(const sx of [-1,1]) for(const sy of [-1,1]) {
    const hasPark= district===0 ? sx<0 && sy>0 : district===3 ? sx===sy : sx>0 && sy>0;
    for(let row=0;row<4;row++) {
      const y=sy<0?-444-row*237:239+row*237;
      let start=238;
      if(!row && hasPark) { park(sx<0?-560:238,y); start+=342; }
      let n=0;
      while(start<950) {
        const w=pick([125,146,158,176]),h=pick([123,131,140]);
        building(sx<0?-start-w:start,y,w,h,n,sx,row);
        start+=w+(n===2 ? 27 : 0);
        n++;
      }
    }
    for(let i=0;i<4;i++) {
      const q=353+i*202;
      tree(189*sx,q*sy,33+rnd()*14);
      tree((q+24)*sx,193*sy,34+rnd()*10);
      bench(174*sx,(q-63)*sy,pi/2);
      bench((q-54)*sx,179*sy,0);
    }
    // Street lamps and signal posts stay clear of the crossing.
    signal(sx*169,sy*175,sy>0?pi:0);
    for (const i of [1,-1]) {
      const x=sx*(i===1?245:177),y=sy*(i===1?177:245);
      line(x,y,x+24,y+29,3,shade);
      dot(x,y,6,ink); line(x,y,x-4,y-14,4,ink);
      dot(x-4,y-16,7,ink); dot(x-4,y-17,5,'#ffe6a7');
    }
    if (hasPark) {
      tree(231*sx,232*sy,31);
    } else if (snow || (district===1 && sx<0) || (district===0 && sy>0)) {
      // Newspaper vending boxes and a blue mail drop.
      at(270*sx,212*sy,0,()=>{
        box(-30,-6,72,26,shade,4);
        for(let i=0;i<2;i++) {
          let a=-32+i*19;
          box(a,-12,17,23,i?'#b4402d':'#d38d21',2);
          box(a+3,-2,11,10,'#ffe9cc');
          box(a+5,0,7,3,ink);
          box(a,-12,17,7,snow?'#eef6ff':'#fff1a439');
        }
        box(11,-16,21,29,'#1f4568',4);
        box(11,-16,21,15,snow?'#f4fcff':'#37729c',4);
        box(14,-2,15,3,ink); box(17,5,9,4,'#c1dcec');
      });
    } else {
      for(let i=0;i<2;i++) {
        const x=(259+i*38)*sx,y=211*sy;
        dot(x+6,y+4,15,shade);
        dot(x,y,14,'#b45332');
        for(let j=0;j<8;j++) at(x,y,j*pi/4,()=>poly([0,0,14,0,10,10],j%2?'#ffe7ad':'#c9472f'));
        dot(x,y,3,'#a93821');
      }
    }
  }
  trees.sort((a,b)=>a.y-b.y).forEach(canopy);
  if(evening || snow) {
    if(evening) box(-950,-950,1900,1900,grad(-520,-450,500,590,'#b1604931','#17234d70'));
    for(const sx of [-1,1]) for(const sy of [-1,1]) {
      for (const i of [1,-1]) {
        const x=sx*(i===1?245:177)-4,y=sy*(i===1?177:245)-17;
        const r=snow?44:84,glow=c.createRadialGradient(x,y,4,x,y,r);
        glow.addColorStop(0,'#ffe7a9d9'); glow.addColorStop(.28,'#ffda845e');
        glow.addColorStop(1,'#ffbd5300');
        dot(x,y,r,glow); dot(x,y,5,'#fff9d4');
      }
    }
  }
  box(-950,-950,1900,1900,fleck);
  c.restore();
}
