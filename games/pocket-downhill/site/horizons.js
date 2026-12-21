// Race panoramas are painted once on course selection, outside the frame loop.
// Equirectangular space has 652 px/radian. The first drop faces x = 2048.
function line(ctx,color,width,pts){
  ctx.beginPath();
  for (const [a,b] of pts) ctx.lineTo(a,b);
  ctx.strokeStyle=color;
  ctx.lineWidth=width;
  ctx.stroke();
}

export function paintOrbit({ctx,W,H,r,pick,fill,wash,poly,oval,glow}){
  fill(wash(0,H,'#060626','#100b44','#211353','#10082c','#040928'),0,0,W,H);
  const tau=2*Math.PI;
  const spark=(x,y,d,color)=>{
    glow(x,y,d*2.5,color+'94');
    poly(color,[[x,y-d],[x+d*.15,y-d*.15],[x+d*.78,y],[x+d*.15,y+d*.15],[x,y+d],[x-d*.15,y+d*.15],[x-d*.78,y],[x-d*.15,y-d*.15]]);
  };
  // A broad, uneven nebula. Fine pinpoints stay sharp under the glow.
  for(let i=0;i<84;i++){
    const x=r(127,W-127),y=468+154*Math.sin(.006*x)+r(-119,91);
    glow(x,y,r(80,240),pick(['#834ffc4d','#ce398860','#0c7bd755','#1ae6e226']));
  }
  for(const [offset,color] of [[0,'#14fcea'],[39,'#3a8fff'],[199,'#f45ead']]){
    const edge=[],rim=[];
    for(let i=0;i<=680;i++){
      const x=W*i/680,theta=tau*i/680;
      const a=491+offset+123*Math.cos(3*theta+.005*offset)+76*Math.sin(7*theta-.021*offset)+14*Math.sin(24*theta);
      const height=170+47*Math.sin(28*theta+offset);
      const point=[x,a];
      rim.push(point);
      edge.push([x,a-height]);
      if(i){
        const g=wash(a-height,a,color+'00',color+'17',color+'5d');
        poly(g,[edge[i-1],edge[i],point,rim[i-1]]);
        fill(color+'22',x,a-r(12,80),r(.3,1.5),r(14,93));
      }
    }
    // Soften the curtain between the brighter parallel shafts.
    poly(color+'13',rim.concat(edge.reverse()));
    line(ctx,color+'5b',1.5,rim);
  }
  for(let i=0;i<4100;i++){
    const x=r(0,W), y=r(8,H-8), d=r(.4,1.93);
    if(i%100===0)spark(x,y,r(4,12),pick(['#7beaff','#fac5ff','#fff5db']));
    else fill(pick(['#abf8ffbb','#ffeeffdd','#c0acffe0','#ffedd498']),x,y,d,d);
  }
  for(let i=0;i<32;i++){
    const x=r(50,W-50),y=r(145,804),w=r(27,103);
    const trail=ctx.createLinearGradient(x,y,x+w,y-w*.39);
    trail.addColorStop(0,'#ecfaff');trail.addColorStop(1,'#0088ff00');
    poly(trail,[[x,y],[x+w,y-w*.39],[x,y+1.7]]);
    glow(x,y,8,'#9abfff77');
  }
  // Split the ring into two arcs. The near arc occludes the lower
  // hemisphere while the far arc disappears behind the cloud layers.
  function planet(x,y,radius,tilt,cool,ring){
    ctx.save();ctx.translate(x,y);ctx.rotate(tilt);
    const s=radius/100;ctx.scale(s,s);
    const tint=cool?'#00f4fc':'#ffaa57';
    glow(0,0,154,tint+'a3');
    const arc=(start,end)=>{
      for(const [a,b,color] of [[172,67,tint+'33'],[139,6,tint+'78'],[155,14,tint+'ab'],[168,6,'#c5b6ff'],[178,4,'#fffde2'],[191,8,tint+'bf'],[206,2,'#fff9dc']]){
        ctx.beginPath();
        ctx.ellipse(0,0,a,a*.221,0,start,end);
        ctx.strokeStyle=color;ctx.lineWidth=b;ctx.stroke();
      }
    };
    if(ring)arc(Math.PI,tau);
    ctx.save();
    oval(cool?'#75cdfe':'#ffa166',0,0,100,100);ctx.clip();
    const brush=cool?['#588aff','#e9ffff','#41efff','#2987d4','#1e5294']:['#ffe4be','#fa6566','#ffd375','#ffab4f','#d54c64'];
    for(let i=0;i<55;i++){
      const h=r(-108,107),d=r(.36,10);
      ctx.beginPath();ctx.moveTo(-103,h);
      ctx.quadraticCurveTo(0,h+32,103,h);
      ctx.lineWidth=d;ctx.strokeStyle=pick(brush)+(i<17?'bd':'6b');ctx.stroke();
    }
    oval('#eeffff6e',12,-23,24,6);oval('#fffecc50',8,-23,12,3);
    const sh=ctx.createRadialGradient(52,-72,1,55,-75,153);
    sh.addColorStop(0,'#ffffccc8');sh.addColorStop(.27,'#fffed600');
    sh.addColorStop(.58,'#4821732c');sh.addColorStop(.83,'#211248da');sh.addColorStop(1,'#140e3cfc');
    fill(sh,-100,-100,200,200);
    const rim=ctx.createRadialGradient(0,0,87,0,0,100);
    rim.addColorStop(0,'#8c46ff00');rim.addColorStop(.76,tint+'44');rim.addColorStop(1,'#fffad9eb');
    fill(rim,-100,-100,200,200);ctx.restore();
    if(ring)arc(0,Math.PI);
    glow(59,-80,38,'#ffffb9aa');
    ctx.restore();
  }
  planet(467,405,93,.37,true,false);
  planet(1172,603,120,.17,true,true);
  planet(1812,547,38,.53,true,false);
  planet(2151,478,86,-.26,false,true);
  planet(2346,589,52,.19,true,false);
  planet(2949,415,36,.23,false,false);
  planet(3611,567,95,-.19,false,true);
  // Habitat wheels and solar wings recede into a second, lower orbit.
  function station(x,y,scale,angle){
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(scale,scale*.69);
    for(const [rad,w,col] of [[73,13,'#120e39'],[77,4,'#7141b2'],[79,2,'#ff9cf6'],[68,1.5,'#42e3ff']]){
      ctx.beginPath();ctx.arc(0,0,rad,0,tau);ctx.strokeStyle=col;ctx.lineWidth=w;ctx.stroke();
    }
    for(let i=0;i<16;i++){
      ctx.rotate(tau/16);
      if(i%4===0){
        fill('#170d38',-3,-72,6,70);
        fill('#73a1df',-3,-72,1,69);
        fill('#905eb4',-15,-87,30,13);
      }
      fill('#fffce8',-6,-78,9,2);
      fill('#2bedff',-4,-69,6,2);
    }
    oval('#654394',0,0,20,20);
    oval('#191a49',0,0,17,17);
    spark(0,0,11,'#ffb989');
    for(const side of [-1,1]){
      const x=side>0?87:-147;
      fill('#071948',x,-21,60,42);
      for(let i=0;i<5;i++)for(let j=0;j<3;j++)fill(j===0?'#5466e9':'#354495',x+1+i*12,j*14-20,10,12);
      fill('#b699f8',side*119-45,-1,90,2);
    }
    ctx.restore();
  }
  station(1636,408,.69,.24);station(1897,735,.43,-.39);
  station(2443,439,.42,.38);station(3060,605,.95,-.3);
  for(let i=0;i<14;i++)spark(r(1300,2770),r(353,738),r(3,9),pick(['#fffdeb','#98e4ff','#ffc4ff']));
  fill(wash(850,H,'#080f2100','#080f21'),0,850,W,H-850);
}

// Layered bay silhouettes and a suspension bridge in two-point perspective.
export function paintBay({ctx,W,H,r,pick,fill,wash,poly,oval,glow,clouds,hills,headland}){
  const sun=2055,water=538;
  fill(wash(0,542,'#352562','#614594','#c45779','#ff9271','#ffd186'),0,0,W,H);
  for(let i=0;i<440;i++)fill('#fffce985',r(0,W),r(0,291),r(.55,1.5),1);
  glow(sun,442,245,'#ffac45bb');
  glow(sun,442,97,'#ffec79cd');
  oval('#fffbd8',sun,442,36,36);
  for(let i=0;i<24;i++)clouds(r(150,W-150),r(153,448),r(.34,1.35),r(.28,.73));
  for(let i=0;i<62;i++){
    const a=r(93,W-93),b=r(311,482),u=r(50,155);
    oval('#fedaa572',a,b,u,r(.8,4.2));
    oval('#ffb77bad',a-u*.47,b+5,u*.59,r(.53,1.3));
  }
  // Rooftop details such as water tanks, aerials and individual lit offices.
  function city(x,width,y,scale,palette){
    const [lit,shade,dark]=palette;
    const glass=pick(['#ffde97','#fff3b0','#fcb186','#a5d7fa']);
    for(let a=x-width/2;a<x+width/2;){
      const t=Math.max(0,1-2*Math.abs(a-x)/width);
      const h=scale*r(17,45+t*t*108),w=scale*r(7,24),b=y-h;
      const boxColor=pick([shade,dark]);
      fill(boxColor,a,b,w,h);
      fill(lit,a+(a<sun?w*.71:0),b,w*.29,h);
      if(r()>.5)fill(shade,a+.28*w,b-4*scale,w*.4,5*scale);
      if(r()>.84){
        fill(dark,a+w*.49,b-24*scale,scale,24*scale);
        fill('#ff8670',a+w*.49,b-24*scale,scale*1.2,2*scale);
      }
      if(scale>.5){
        const stride=scale*4;
        for(let v=2.5*scale;v<h;v+=stride)for(let q=1.5*scale;q<w-stride*.55;q+=stride){
          if(r()>.36)fill(pick([glass+'ac',glass+'5f',lit,shade]),a+q,b+v,1.8*scale,1.35*scale);
        }
      }
      a+=w*r(.78,1.14);
    }
  }
  hills(487,54,4,'#ae6889');
  hills(507,58,10,'#845485');
  const far=['#c47787','#845384','#764e7c'];
  for(const x of [460,1150,1470,1930,2511,2729,3430])city(x,410,548,.44,far);
  fill(wash(water,H,'#ffb172','#86649c','#385486','#2f406b','#172742'),0,water,W,H-water);
  for(let i=0;i<1610;i++){
    const t=r(),hot=i<340;
    fill(hot?pick(['#ffbf6bb8','#fff5baee','#ffdd9673']):pick(['#dbf4ff4a','#ffbf8979','#232c602d']),
      hot?sun+r(-1,1)*(24+t*127):r(0,W),water+t*t*400,r(2,25),r(.7,2.1));
  }
  headland(1811,564,266,69,'#65487c','#9b607e',true);
  headland(2094,554,624,47,'#86537a','#9c6273',true);
  headland(575,628,1217,137,'#4d3864','#93546d',true);
  headland(2341,630,1278,104,'#4d3864','#93546d',true);
  // North Beach looking towards the tall glass office towers.
  const sky=['#c77170','#604071','#4c3c70'];
  for(const x of [1404,2533,3037]){
    city(x,415,587,.8,sky);
    if(x!==2533)continue;
    const h=220;
    const u=x+31,y=586-h;
    oval('#503d73',u,y+46,15,46);
    fill('#503d73',u-15,y+46,30,h-45);
    oval('#ae6478',u-7,y+33,7,30);
    fill('#ae6478',u-14,y+32,11,h-33);
    for(let b=y+17;b<587;b+=4)fill('#fad6b476',u-12,b,24,.85);
    fill('#ffe6ac',u-6,y+6,12,2);
  }
  // Bright, tapering pyramid and twin fins.
  poly('#ffc791',[[2444,404],[2468,586],[2418,586]]);
  poly('#753e6a',[[2444,404],[2468,586],[2447,586]]);
  fill('#e9a878',2432,469,6,58);fill('#663760',2451,469,6,58);
  for(let i=0;i<26;i++)fill('#57365ac5',2443-i*.84,442+5*i,3+i*.86,1.5);
  const near=['#965365','#463160','#302452'];
  for(const x of [1421,1571,2517,2726,3028])city(x,284,610,.63,near);
  // Red cables rise from a shallow parabolic span. Towers taper into the bay.
  const base=x=>533+.065*(x-2054);
  const tower=(x,scale,depth)=>{
    const y=base(x);
    ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
    const red=depth?'#8e3144':'#db462d', shadow=depth?'#5c2b51':'#822948';
    for(let k=0;k<5;k++){
      const v=-129+28*k;
      fill(shadow,-21,v,42,7);fill(red,-21,v,42,4);
    }
    for(const side of [-1,1]){
      const u=side*18;
      poly(shadow,[[u-6,-143],[u+5,-143],[u+8,56],[u-7,56]]);
      poly(red,[[u-5,-143],[u+3,-143],[u+5,56],[u-6,56]]);
      fill('#ff8c4e',u-5,-142,1.6,188);
      fill('#f45e35',u-5,-146,8,4);
      fill('#ffdb95',u-4,-150,2,4);
      fill('#ffac52',u-6,-116,11,2);
      fill(shadow,u-10,49,21,8);
    }
    fill('#553858',-32,55,65,8);
    fill('#d76553',-31,55,23,8);
    fill('#ffdfa9',-33,63,68,1);
    ctx.restore();
    for(let i=0;i<48;i++){
      const t=r();
      fill(pick(['#fb976685','#c7525b66','#582d6280']),x+r(-1,1)*(26+t*21),y+64*scale+t*68,r(1.5,16),1.6);
    }
  };
  const nearX=2097, farX=1992;
  function cables(direction){
    const points=[];
    for(let x=1670;x<=2426;x+=2){
      const t=(x-farX)/(nearX-farX),s=.57+t*.14;
      const sag=t<0?.57*143*Math.pow(Math.max(0,t*.53+1),2):t>1?143*.71*Math.pow(Math.max(0,1.53-.53*t),2):143*s-244*t*(1-t);
      const a=x+direction*18*Math.max(.4,s),b=base(x)-sag;
      if(sag>0&&x%6===2)fill(direction<0?'#bc453a':'#883a50',a,b,1,sag);
      points.push([a,b]);
    }
    line(ctx,direction<0?'#fe7239':'#833249',direction<0?3:2.2,points);
  }
  cables(1);tower(farX,.57,true);tower(nearX,.71,false);
  const deck=(a,b)=>[[1670,base(1670)+a],[2423,base(2423)+a],[2423,base(2423)+b],[1670,base(1670)+b]];
  poly('#87304a',deck(-1,9));
  poly('#f55c34',deck(0,4));
  poly('#ffa863',deck(-1,0));
  for(let x=1676;x<2420;x+=10)fill('#ffdf8b',x,base(x)-2,3,2);
  cables(-1);
  // Masonry foundations under the approach viaduct and anchor bluffs.
  for(let x=1686;x<2420;x+=39) {
    if(x>1810 && x<2290) continue;
    fill('#772a49',x,base(x)+7,5,611-base(x));
    fill('#fa7041',x,base(x)+7,1.3,611-base(x));
  }
  headland(1480,618,351,203,'#4a2a57','#7b3a62',true);
  headland(2263,610,313,157,'#492450','#783058',true);
  headland(1172,619,624,127,'#3a305e','#713858',true);
  headland(2333,641,954,91,'#342955','#723855',true);
  // Ferry wakes, piers and distant window reflections.
  for(const [x,y] of [[1884,661],[2262,689],[1372,719],[2729,721],[2490,659],[1767,776]]){
    poly('#ffe8c7b5',[[x+17,y+4],[x+101,y+3],[x+124,y+7]]);
    poly('#211f45',[[x-23,y-2],[x+19,y-2],[x+19,y+4],[x-17,y+4]]);
    fill('#ffdac0',x-13,y-8,30,6);fill('#e05244',x+7,y-13,5,5);
    for(let k=0;k<6;k++)fill('#503869',x-11+k*4.5,y-7,3,2);
  }
  const hill=hills(814,42,2,'#2f244a',2);
  for(let i=0;i<1700;i++){
    const x=r(1,W),y=hill(x)+r(6,107);
    fill(pick(['#ff9171','#ffcc93','#ffdde4','#746999']),x,y,r(1.4,4.4),r(.85,2.4));
  }
  hills(889,64,1,'#201834');
}
// A sunlit lagoon with forested basalt stacks, river mouths and a reef.
export function paintReef({ctx,W,H,r,pick,fill,wash,poly,oval,glow,clouds,hills,headland}){
  const sea=512;
  fill(wash(0,530,'#035fb8','#098ed8','#48d9ec','#9ef0ef','#fffee9'),0,0,W,H);
  glow(2240,347,201,'#fff7ada8');glow(2240,347,71,'#ffffdcdb');
  oval('#fffddd',2240,347,26,26);
  for(let i=0;i<41;i++)clouds(r(140,W-140),r(130,483),r(.4,1.73),r(.52,.81));
  for(let i=0;i<26;i++)clouds(r(100,W-100),r(440,488),r(.25,.94),r(.57,.92));
  for(const [x,y,s] of [[1460,330,1.65],[1921,380,.98],[2068,302,.68],[2483,374,1.39],[2940,440,.99]])clouds(x,y,s,.87);
  hills(499,45,2,'#85c8c8');
  fill(wash(sea,H,'#67dadc','#1cbfc8','#02cbbb','#018dac','#006989'),0,sea,W,H-sea);
  // Coral shelves are visible beneath the shallows.
  for(let i=0;i<401;i++){
    const x=r(1,W), y=r(596,H), w=r(19,120), h=w*r(.075,.36);
    oval(pick(['#88f7b34b','#b5fcbd75','#008baa51','#00aab087']),x,y,w,h);
  }
  for(let i=0;i<1860;i++){
    const t=r(),x=i<256?2240+r(-1,1)*(43+t*123):r(2,W-5),y=sea+t*t*470;
    fill(i<256?'#ffffffbd':pick(['#ffffff70','#c3fff68d','#10729b40']),x,y,r(2,23),r(.6,2.1));
  }
  for(const [a,w] of [[188,1333],[1560,594],[2250,779],[3183,884]]){
    headland(a,538,w,85,'#64b3b1','#7bc7ac',true);
  }
  function island(x,y,w,h,depth,falls=0){
    const far=depth===0;
    const shade=far?'#378a92':'#194966',shadow=far?'#2c7888':'#11375a';
    const leaf=far?['#3c9998','#4da994','#63c484']:['#06576a','#0c7c72','#29a046','#70c744','#b7df5c'];
    const light=far?'#71b3a8':'#549682';
    const outer=[[-1,0],[-.82,-.18],[-.71,-.52],[-.66,-.62],[-.53,-.67],[-.43,-.92],[-.26,-.95],[-.18,-1],[0,-.98],[.16,-.91],[.23,-.79],[.39,-.77],[.53,-.61],[.6,-.26],[.86,-.12],[1,0]];
    // Break the skyline into plateaus, isolated chimneys and leaning peaks.
    const lean=Math.cos(x*.78)*.21,flat=far?.55:1;
    const crest=outer.map(([u,v],i)=>{
      const shift=Math.sin(x*.72+i*.65)*.1;
      const dx=u+lean*v*v+shift*v;
      const dy=v*(1+.13*Math.sin(x+i*.37))*flat;
      return [x+w*dx,y+h*dy];
    });
    oval('#005e8f46',x,y+4,w*1.27,h*.105);
    oval('#b3fff1',x,y,w*1.16,h*.052);
    oval('#ffebae',x,y-1,w*1.11,h*.043);
    poly(shade,crest);
    // Concave fluting on the face. Vary stem widths and basal buttresses.
    for(let i=1;i<crest.length-1;i++){
      const [a,b]=crest[i], [c,d]=crest[i+1];
      const shift=(a-x)*.29;
      const face=i%3===0?shadow:i<8?shade:light;
      poly(face,[[a,b],[c,d],[a+shift+(c-a)*.5,y-(y-b)*.47],[c+shift*.9,y],[a+shift*.82,y]]);
      poly(i%2?light:shadow,[[a,b],[a+shift*.37,b+(y-b)*.58],[a+(c-a)*.3,b+(y-b)*.31]]);
    }
    for(let i=1;i<crest.length-1;i++){
      const [a,b]=crest[i], [c,d]=crest[i+1];
      for(let j=0;j<5;j++){
        const p=j/5, u=a+(c-a)*p,v=b+(d-b)*p,dia=w*r(.025,.105);
        const accent=pick(leaf.slice(1));
        oval(leaf[0],u,v+4,dia,dia*r(.74,1.57));
        oval(accent,u+dia*.17,v,dia*.86,dia*r(.42,.83));
        if(j%3!==1) oval(leaf[leaf.length-1],u+dia*.29,v-.35*dia,dia*.42,dia*.16);
        if(!far&&j%3===0) {
          // Vines and grass grow down from the lip of the falls.
          const vine=dia*(1.33+Math.sin(2*u)*.81);
          poly(accent,[[u-dia*.31,v],[u-.4*dia,v+vine*.4],[u,v+vine],[u+dia*.32,v],[u+dia*.55,v+vine*.3]]);
          oval(leaf[2],u-dia*.33,v+.21*dia,dia*.31,dia*.23);
        }
      }
    }
    if(falls){
      for(let i=0;i<falls;i++){
        const xp=crest[8+i][0],v=crest[8+i][1]+6,len=y-v,span=w*(i===0?.092:.05);
        const water=wash(v,y,'#efffff','#6fdadf','#edfffe');
        const drop=(a,b,c)=>poly(c,[[xp+a*span,v],[xp+b*span,v],[xp+(b-.19)*span,v+len*.31],[xp+(b+.14)*span,v+len*.41],[xp+(b+.51)*span,y],[xp+(a-.28)*span,y],[xp+(a-.09)*span,v+len*.41],[xp+(a-.17)*span,v+len*.31]]);
        drop(-.24,1.31,'#27c7eb7b');drop(0,1,water);drop(.24,.41,'#f4ffff');
        for(let j=0;j<37;j++)fill('#eeffffaf',xp+r(-.2,1.2)*span,v+r(0,.87)*len,1,r(2,14));
        oval('#ffffdbb8',xp,y+7,span*2.29,2);
        for(let j=0;j<11;j++)oval('#e7faf5b8',xp+r(-1.28,1.71)*span,y+r(-9,3),r(3,9),r(3,10));
        glow(xp,y-9,span*3,'#f3fffcbb');
      }
    }
    for(let i=0;i<13;i++){
      const side=i%2?-1:1,u=x+r(.46,.93)*side*w,v=y-h*r(.01,.09),d=w*r(.045,.115);
      oval(leaf[1],u,v,d,d*.71);oval(pick(leaf.slice(2)),u+2,v-4,d*.86,d*.44);
    }
    for(let i=0;i<43;i++){
      const b=r(1,46);
      fill(pick(['#22486835','#20777664','#ffffff70']),x+r(-w,w),y+b,r(3,17),r(.4,1.5));
    }
  }
  for(const [x,w,h] of [[510,265,239],[1030,156,139],[1127,74,209],[1350,140,147],[1569,148,235],[1837,144,151],[1995,54,88],[2293,89,113],[2507,124,246],[2722,113,180],[3427,201,189]])island(x,555,w,h,0);
  for(const [x,y,w,h,n] of [[722,655,211,252,1],[1349,660,138,234,3],[1615,608,71,171,0],[1778,607,167,209,1],[1918,616,64,79,0],[2156,597,109,203,2],[2397,630,113,84,0],[2630,668,130,281,3],[2994,702,276,191,0],[3391,653,73,111,0],[3816,651,164,174,3]])island(x,y,w,h,1,n);
  // Small outriggers and paired white sails, staggered through the channels.
  for(const [x,y,s] of [[1198,599,.51],[1480,711,.92],[1723,738,.91],[1963,655,.79],[2020,573,.44],[2296,678,1.11],[2499,626,.55],[2720,768,1.5],[3142,644,.78]]){
    ctx.save();ctx.translate(x,y);ctx.scale(s,s);
    poly('#d7ffecb9',[[-19,4],[65,4],[99,11]]);
    oval('#173f6db8',0,4,24,4);
    poly('#194970',[[-24,-3],[18,-2],[16,3],[-17,3]]);
    fill('#fff5bb',-2,-51,1.8,50);
    poly('#fc5742',[[-2,-49],[-20,-7],[-2,-7]]);
    poly('#fff9da',[[-2,-49],[-17,-13],[-2,-13]]);
    poly('#ffffff',[[1,-45],[1,-6],[19,-8]]);
    fill('#f17e38',-18,-2,32,2);ctx.restore();
  }
  for(let i=0;i<18;i++){
    const x=r(1440,2690),y=r(287,499),d=r(4,9);
    line(ctx,'#205776',1.6,[[x-d,y-3],[x-d*.64,y-4],[x,y],[x+d*.42,y-4],[x+d,y-4.5]]);
  }
}
