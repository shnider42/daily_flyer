// Horizontal view centre is 2048 in the chase camera. The menu looks
// farther right. A split view of each landmark keeps both shots legible.
export const horizons={dam:.296,bazaar:.419,glow:.361,orchard:.424,storm:.277};
const {PI,sin,cos,min,max,abs,round}=Math;
const tau=2*PI;
export function paintPanorama(id,o){
  const {ctx,W,H,fill,wash}=o;
  o.line=(col,width,list)=>{
    ctx.beginPath();
    for(const [x,y] of list)ctx.lineTo(x,y);
    ctx.lineWidth=width;ctx.strokeStyle=col;ctx.stroke();
  };
  o.shape=(col,svg)=>{
    ctx.fillStyle=col;ctx.fill(new Path2D(svg));
  };
  o.at=(x,y,w,h,turn,fn)=>{
    ctx.save();ctx.translate(x,y);ctx.rotate(turn);ctx.scale(w,h);
    fn();ctx.restore();
  };
  const end={
    dam:['#095292','#17314a'],
    bazaar:['#281743','#241835'],
    glow:['#167eb3','#04122e'],
    orchard:['#8661a3','#413450'],
    storm:['#100f27','#17172b']
  }[id];
  ({dam,bazaar,glow:abyss,orchard,storm})[id](o);
  // The sphere samples horizontal texel rows at its poles. Keep those
  // rows uniform when an impact tips the camera beyond the painted zone.
  fill(wash(0,80,end[0],end[0]+'00'),0,0,W,80);
  fill(wash(H-120,H,end[1]+'00',end[1]),0,H-120,W,120);
}

// Periodic distant layers stay continuous as a complete turn crosses the seam.
function ridge({W,H,poly},y,height,color,phase,count=5){
  const level=x=>{
    const t=x*tau/W;
    return y+height*(.6*sin(t*count-phase)+.23*cos(t*11+phase)+.19*sin(t*25-phase)
        +.11*sin(t*56+2*phase)+.06*cos(t*107)+.035*sin(t*239+phase));
  };
  const pts=[[0,H]];
  for(let x=0;x<=W;x+=4)pts.push([x,level(x)]);
  poly(color,pts.concat([[W,H]]));
  return level;
}

function water({r,pick,W,H,fill,wash},y,hues,shade,amount=660){
  fill(wash(y,H,...hues),0,y,W,H-y);
  for(let i=0;i<amount;i++){
    const x=r(48,W-48),t=r()**1.62;
    fill(pick(shade),x,y+t*(H-y),r(2,39),r(.46,1.8)+t*.66);
  }
}

function clouds({W,r,pick,oval,poly},upper,lower,colors,count){
  for(let i=0;i<count;i++){
    const x=r(170,W-170),y=r(upper,lower),w=r(15,116);
    const color=pick(colors);
    poly(color,[[x-w,y],[x-w*.5,y-3],[x+w*1.48,y-2],[x+w*.69,y+5]]);
    for(let j=-3;j<4;j++){
      const h=(4-abs(j))*w*r(.029,.118);
      oval(color,x+j*.25*w,y-h*.81,w*r(.15,.30),h);
    }
    oval(color,x+w*.44,y+9,w*.56,r(.56,2.3));
  }
}

// Snow fingers run down the lit facets. A dark face on the left gives
// silhouette contrast against the reservoir and high clouds.
function pinnacle(o,x,y,radius,base,colors){
  const {poly,r,pick,at}=o;
  at(x,y,radius/100,(base-y)/100,0,()=>{
    const [base,mid,light,dark,snow,cap]=colors;
    poly(base,[[-100,100],[-80,84],[-68,79],[-52,50],[-41,48],[-30,19],[-23,24],[-7,7],[0,0],[7,6],[14,31],[30,15],[39,22],[47,51],[52,46],[74,80],[100,100]]);
    poly(mid,[[-60,97],[-28,49],[-16,41],[-5,11],[0,0],[8,67],[-13,80],[-15,96]]);
    poly(light,[[0,0],[7,6],[14,31],[30,15],[39,22],[47,51],[52,46],[74,80],[94,97],[37,87],[14,57],[10,71],[3,32],[-5,20]]);
    poly(dark,[[28,16],[14,31],[14,51],[23,70],[20,39],[28,31],[31,39]]);
    poly(dark,[[-35,41],[-30,19],[-24,42],[-31,57],[-35,58]]);
    poly(dark,[[-44,91],[-9,52],[0,49],[-8,74],[-15,61]]);
    poly(mid,[[34,35],[52,74],[69,86],[43,70]]);
    poly(mid,[[-52,50],[-46,61],[-72,80]]);
    poly(cap,[[0,0],[7,6],[12,28],[6,21],[5,12],[2,11],[5,37],[-4,20],[-8,27],[-15,26],[-16,33],[-23,36],[-10,14]]);
    poly(snow,[[30,15],[39,22],[46,51],[38,32],[33,35],[31,24],[28,27],[24,21]]);
    poly(snow,[[-30,19],[-27,22],[-26,32],[-31,25],[-38,37]]);
    for(let j=0;j<24;j++){
      const a=r(-46,48),b=r(37,87);
      if(abs(a)>b*.7)continue;
      const l=r(4,15);
      poly(pick([mid,light,dark,snow]),[[a,b],[a-1,b-3],[a+l*(a>8?.45:-.61),b+l]]);
    }
  });
}

function dam(o){
  const {W,H,fill,wash,r,pick,poly,line,glow,oval}=o;
  fill(wash(0,510,'#155ead','#238dce','#68d2f0','#c3eff4','#f9f1cc'),0,0,W,H);
  glow(2245,332,282,'#ffecac99');
  glow(2245,332,116,'#ffeb94e0');oval('#fffad8',2245,332,37,37);
  clouds(o,169,397,['#f3faffb1','#fffce590','#f2fbff9a'],41);
  ridge(o,431,96,'#a4c2dc',5);
  const distant=['#637da3','#8eadd1','#b9d8e7','#5177a3','#b7d8ee','#defbff'];
  for(let x=92;x<W-90;x+=r(104,179))pinnacle(o,x,r(338,422),r(95,218),508,distant);
  const ice=['#2d507e','#55789f','#709db9','#2b4766','#b5e3ff','#f4fffb'];
  for(const [x,y,w] of [[320,220,275],[665,270,190],[1222,252,230],[1500,199,222],[1728,317,200],[1878,282,184],[2118,375,182],[2398,331,178],[2562,282,199],[2765,166,273],[3100,337,204],[3550,269,219],[3786,301,135]]){
    pinnacle(o,x,y,w,520,ice);
  }
  fill(wash(367,525,'#9ff7ee00','#94d8ee96'),0,367,W,158);
  let rim=ridge(o,518,43,'#305976',2.1);
  function firs(level,num,scale){
    for(let i=0;i<num;i++){
      const x=r(12,W-12),y=level(x)+r(0,5),w=r(1,4)*scale;
      poly(pick(['#21445f','#345870','#447384']),[[x-w,y],[x,y-r(3,6)*w],[x+w,y]]);
    }
  }
  firs(rim,850,.8);
  water(o,515,['#7de0e5','#159fb9','#102f57'],['#418fb381','#e2fffeb8','#92e9f1ac']);
  // A bowed concrete wall retains the upper pool. Each bay has its
  // own intake lintel, gantry, spill veil, and pool of foam.
  function spillway(x,count,bay,y,height){
    const curve=i=>y+22*(1-(i*2/count-1)**2);
    const wall=wash(y,y+height,'#c6dee4','#8daec0','#4a718b','#264c66');
    const spray=wash(y+68,y+height,'#28a7bb','#9be6ef','#dafdff','#93c9dc','#b2f3f6');
    const z=y+height;
    for(let i=0;i<count;i++){
      const a=x+bay*i,b=a+bay,top=curve(i),next=curve(i+1);
      poly(wall,[[a,top],[b,next],[b,z+5],[a,z+5]]);
      line('#dafbff',4,[[a,top],[b,next]]);
      line('#293e50',2,[[a,top-4],[b,next-4]]);
      for(let j=0;j<10;j++)fill('#28425b',a+j*bay/10,top-5+(next-top)*j/10,1,5);
      fill('#65859e',a,top+10,bay,1.6);
      fill('#274263',a+6,top+20,bay-12,34);
      fill('#13273f',a+8,top+24,bay-15,30);
      fill('#b95c31',a+8,top+21,bay-16,6);
      for(let j=0;j<4;j++)fill('#45617e',a+10,top+30+j*5,bay-18,2);
      if(i%4!==0){
        poly(spray,[[a+8,top+36],[b-8,top+36],[b-4,z-16],[b+6,z],[a-5,z],[a+7,z-23]]);
        for(let j=0;j<22;j++){
          const u=r(.02,.96),v=r(.1,.76);
          const start=top+36+(z-top-36)*v;
          fill(pick(['#449bc75e','#e7ffffad','#fff8']),a+6+(bay-13)*u,start,r(.5,4.8),min(z-start,r(12,81)));
        }
        fill('#c3f8ff',a+9,top+38,bay-18,2);
      }
      poly('#497089',[[a-5,top+14],[a+6,top+14],[a+12,z],[a-8,z]]);
      poly('#a9bdc8',[[a+3,top+14],[a+6,top+14],[a+12,z],[a+5,z]]);
      if(i%3===1){
        fill('#233c56',a-7,top-27,14,27);fill('#eee3bf',a+3,top-26,6,26);
        fill('#c63624',a-15,top-34,29,9);fill('#fe7841',a-16,top-36,31,3);
        for(let j=0;j<4;j++)fill('#1f314d',a-11+j*6,top-32,4,4);
        fill('#284665',a-3,top-54,1.6,19);
        fill('#f5441b',a-4,top-56,4,4);
      }
    }
    for(let i=0;i<count*11;i++){
      const p=x+r(-9,count*bay+9),q=z+r(-6,12),w=r(6,27);
      oval(pick(['#8ce4edab','#b7fcffca','#cce9fe9e','#eefcff9d']),p,q,w,w*r(.4,1));
      if(i%4===0)glow(p,q-10,57,'#ddfaff82');
    }
  }
  spillway(214,11,52,540,158);
  spillway(936,9,63,541,169);
  spillway(1879,10,61,527,190);
  spillway(2911,7,54,542,135);
  spillway(3490,9,51,560,166);
  const rocks=['#163552','#2c5671','#447994','#1f384f','#36718e','#3f7095'];
  for(const [x,y,w] of [[120,413,185],[822,382,196],[1534,412,242],[1692,363,316],[1803,447,172],[2583,415,211],[2768,374,222],[3375,347,224],[3991,376,161]]){
    pinnacle(o,x,y,w,760,rocks);
  }
  water(o,752,['#5ec8d7','#176e89','#143354'],['#88f7ff44','#f5feffc3','#175177'],350);
  rim=ridge(o,853,74,'#1c3951',2);
  firs(rim,790,1.68);
  ridge(o,893,90,'#1b3148',7);
}

function bazaar(o){
  const {ctx,W,H,r,pick,fill,wash,poly,oval,line,glow,shape,at}=o;
  fill(wash(0,558,'#21133b','#452064','#ab3575','#ec5267','#ffa352','#ffd585'),0,0,W,H);
  for(let i=0;i<910;i++)fill('#fff8de99',r(1,W-1),r(45,342),r(.46,2),1.35);
  glow(2170,359,269,'#ff983a8d');
  glow(2170,359,62,'#fff8cc99');
  shape('#fffad7','M2175 333A26 26 0 1 1 2145 366A24 24 0 0 0 2175 333Z');
  clouds(o,227,452,['#fd8e9847','#ffd58933','#d8648170'],34);
  ridge(o,493,73,'#bf5370',4);
  ridge(o,526,72,'#a74a6b',3);
  function palm(x,y,w){
    at(x,y,w,w,r(-.18,.18),()=>{
      shape('#512343','M 0 0 Q 4 -28 -1 -51 Q 9 -30 7 0 Z');
      ctx.translate(0,-51);
      for(let i=0;i<9;i++){
        ctx.rotate(.77);
        shape('#421e3e','M0 0 Q14 -10 31 11 Q19 6 8 6 L7 2 6 6 0 2Z');
      }
    });
  }
  function mosque(x,y,s,teal){
    at(x,y,s,s,0,()=>{
      fill('#792548',-67,-26,134,65);
      fill('#ce644e',-69,-31,138,8);
      fill('#92344d',-53,-56,106,29);
      for(let j=-4;j<=4;j++){
        fill('#55223d',j*11-3,-46,6,14);
        oval('#ffb14b',j*11,-45,2,3);
        fill('#ffad43',j*11-2,-45,4,8);
      }
      fill('#ffe290',-53,-55,106,3);
      const col=teal?['#0e394c','#0f6171','#3cc4bc','#8affdc']:['#8d2951','#e57619','#ffb721','#fffbc3'];
      const g=ctx.createLinearGradient(-50,0,50,0);
      [0,1,2,3,2].forEach((k,i)=>g.addColorStop(i/4,col[k]));
      shape(g,'M-43 -56C-69 -93 -16 -96 0 -126C16 -96 69 -93 43 -56Z');
      for(let j=-4;j<=4;j++){
        ctx.beginPath();ctx.moveTo(0,-126);
        ctx.bezierCurveTo(j*4,-96,j*17,-93,j*10.6,-56);
        ctx.strokeStyle='#ffeca296';ctx.lineWidth=1.3;ctx.stroke();
      }
      fill('#ffc45b',-1,-151,2,28);
      for(let j=0;j<3;j++)oval('#fff0ad',0,-126-7*j,3.8-.91*j,3.8-.91*j);
      fill('#651d49',-48,-61,96,4);
      glow(0,-89,84,teal?'#1decff2d':'#ff8c1f69');
    });
  }
  function tower(x,y,s){
    at(x,y,s,s,0,()=>{
      fill('#8b354c',-20,-177,40,177);
      fill('#cb5947',5,-177,16,177);
      fill('#ff9b57',18,-177,3,177);
      for(const y of [-173,-125,-71,-27]){
        fill('#4e203d',-24,y,48,7);
        fill('#fb9b55',-24,y,48,2);
      }
      for(let j=-2;j<=2;j++)fill('#fdc356',j*9-1,-120,3,3);
      for(const y of [-154,-103,-55])for(const x of [-13,-3,11]){
        oval('#4d1d42',x,y,4,6);
        fill('#4d1d42',x-4,y,8,16);fill('#ffae51',x-2,y,4,16);
        oval('#ffe38a',x,y,2,3);
      }
      fill('#ac4d4c',-12,-204,24,27);
      for(let j=-3;j<=3;j++)fill('#ce744e',j*6-2,-182,4,5);
      poly('#1b6062',[[-16,-204],[0,-220],[16,-204]]);
      fill('#ffcf64',-1,-241,2,21);
      oval('#ffeb8a',0,-226,4,4);oval('#ffce57',0,-235,2,2);
    });
  }
  for(let layer=0;layer<3;layer++){
    const base=ridge(o,548+layer*89,47,['#963755','#79294d','#482442'][layer],layer+4);
    for(let x=4;x<W-32;x+=r(13,32)){
      const w=r(18,54),h=r(18,47),y=base(x)-h;
      const color=pick([['#a44256','#b3414d','#c26251'],['#723052','#88334c','#974754'],['#642846','#50233d','#852943']][layer]);
      fill(color,x,y,w,h+59);fill('#57203b88',x,y,w*.34,h+59);
      fill('#421934',x-2,y,w+5,3);
      if(r()<.46)for(let u=0;u<w;u+=7)fill(color,x+u,y-4,4,5);
      if(r()<.36){
        fill('#4c2038',x+w*.5,y-20,1.2,20);
        poly('#d25051',[[x+w*.5,y-20],[x+w*.5+12,y-18],[x+w*.5,y-14]]);
      }
      for(let i=0;i<3;i++)for(let j=0;j<3;j++)fill(r()>.57?'#492038':pick(['#fea55a','#ffbf62','#ffc677']),x+4+j*w*.3,y+8+i*10,3.6,4.5);
    }
    if(!layer){
      for(let x=82;x<W-66;x+=r(156,368)){
        if(x>1730&&x<2570)continue;
        mosque(x,base(x),r(.4,1.01),r()<.55);
        tower(x+71,base(x)+16,r(.41,.9));
      }
      mosque(1889,560,1.19,true);
      tower(1957,547,.79);
      mosque(2122,535,.91,false);
      tower(2224,566,.89);
      tower(2363,526,.86);
      mosque(2460,539,1.3,false);
      tower(2549,571,.73);
    }else if(layer===1){
      for(let x=70;x<W-80;x+=r(130,362)){
        ctx.save();ctx.translate(x,base(x)-15);
        palm(0,0,1.15);ctx.restore();
      }
    }
    fill(wash(534+layer*88,640+layer*88,'#ef692500','#ef692557'),0,534+layer*88,W,110);
  }
  ridge(o,760,61,'#301c3e',10);
  for(let i=0;i<850;i++){
    const x=r(11,W-11),y=r(689,854);
    const col=pick(['#ffad56','#ffe89e','#de4e52']);
    if(i%10===0)glow(x,y,12,col+'99');
    oval(col,x,y,r(.55,2.75),1.53);
  }
}

// A glassy ceiling casts shafts down through several scales of fauna and
// stepped stone terraces. Cool reflected highlights soften the silhouettes.
function abyss(o){
  const {ctx,W,H,r,pick,fill,wash,poly,oval,line,glow,at,shape}=o;
  fill(wash(0,869,'#12559f','#1fe6ec','#15bcd8','#0e6899','#073267','#0d1944'),0,0,W,H);
  for(let i=0;i<1450;i++){
    const x=r(25,W-25),y=r(43,271);
    const w=r(3,61),h=r(1,9);
    poly(pick(['#b9fdff36','#cdffff5a','#037bbb1a']),[[x-w,y],[x,y-h],[x+w,y-1],[x+w*.2,y+h]]);
  }
  for(let i=0;i<132;i++){
    const x=r(160,W-160),a=240*sin(5*tau*x/W),y=r(118,241),w=r(2,58);
    const ray=wash(y,y+514,'#f1ffee33','#21dade07');
    poly(ray,[[x,y],[x+w,y],[x+a+1.5*w,y+514],[x+a-w*.5,y+514]]);
  }
  const cut=ridge(o,739,170,'#08376996',.7);
  for(let i=0;i<69;i++){
    const x=r(52,W-52),y=cut(x),h=r(60,179),w=r(18,72);
    poly('#09295670',[[x-w,y+53],[x-9,y-h],[x+w*.32,y-h+6],[x+w,y+91]]);
    for(let j=0;j<5;j++)fill('#64d5da49',x-4+j*6,y-h+3,1.5,r(25,104));
  }
  function temple(x,y,s){
    at(x,y,s,s,0,()=>{
      fill('#082851',-89,-11,178,11);
      fill('#104f70',-73,-16,146,6);
      for(let i=-3;i<=3;i++){
        const a=20*i;
        fill('#072747',a-5,-71,11,55);
        fill('#145677',a+1,-70,5,54);
        fill('#156886',a-8,-75,16,6);
        fill('#0d5479',a-7,-21,14,5);
      }
      poly('#084066',[[-80,-74],[0,-106],[80,-74]]);
      line('#2da0a5',4,[[-80,-74],[0,-106],[80,-74]]);
      oval('#68ebe8',0,-86,5,5);glow(0,-86,18,'#2cebeca6');
    });
  }
  for(const p of [[273,699,.74],[885,647,.92],[1575,662,1.02],[1872,624,.98],[2375,706,1.26],[2911,659,1.03],[3276,648,.77],[3777,626,1.21]])temple(...p);
  ridge(o,725,83,'#082454',3);
  ridge(o,808,103,'#041632',1);
  function whale(x,y,s,tilt,heading){
    at(x,y,s*heading,s,tilt,()=>{
      const deep=wash(-37,29,'#2987a0','#08517d','#092b55','#071e45');
      // Flukes and pectoral fin behind a curved, pleated body.
      shape(deep,'M-96 1C-81 -28 -5 -28 38 -25L53 -37L57 -24Q84 -20 110 -34L108 -20Q76 -2 42 13C14 33 -79 29 -96 1Z');
      shape('#0d436c','M101 -22Q96 -47 75 -61Q104 -62 112 -43Q126 -51 152 -51Q144 -34 109 -23Z');
      shape('#71d8e7','M-96 1C-79 10 -42 13 -11 4Q28 -3 51 6Q23 28 -31 24Q-82 23 -96 1Z');
      shape('#2081a3','M-95 1Q-72 14 -19 7Q-47 15 -82 9Z');
      for(let j=0;j<5;j++){
        ctx.beginPath();ctx.moveTo(-79+2*j,10+j*1.45);
        ctx.quadraticCurveTo(-53,15+j*3,-9+j*3,7+j*3.4);
        ctx.strokeStyle='#145682';ctx.lineWidth=.92;ctx.stroke();
      }
      shape('#0b3c6a','M-14 6Q15 9 46 56Q48 65 29 53Q0 42 -19 13Z');
      shape('#94e5ed','M-19 13Q8 41 43 59Q25 57 -19 13Z');
      shape('#5dbbce','M-92 -3Q-78 -24 36 -25Q-50 -22 -92 -3Z');
      for(let i=0;i<47;i++)oval('#ace9e698',r(-75,20),r(-9,0),r(.23,1.34),.71);
      oval('#052341',-56,-2,2.7,1.9);
      oval('#befbff',-57,-2,1.1,1.1);
    });
  }
  whale(561,473,1.46,.14,-1);whale(1280,359,1.01,.12,1);
  whale(1822,486,.72,-.17,1);
  whale(2126,471,1.13,-.14,1);
  whale(2444,429,.9,.19,-1);
  whale(3070,446,1.76,-.08,-1);whale(3698,390,1.23,.19,1);
  for(let k=0;k<14;k++){
    const a=130+(W-300)*k/14,b=r(401,626),d=r()>.48?1:-1;
    for(let j=0;j<18;j++){
      const x=a+j*8,y=b+18*sin(j*.18+k)+r(-16,16),s=r(.32,.84);
      at(x,y,s*d,s,-.24,()=>shape('#08274aab','M-10 0Q-4 -6 4 -1L9 -5L9 5L4 1Q-4 6 -10 0Z'));
    }
  }
  function bell(x,y,s){
    at(x,y,s,s,r(-.34,.34),()=>{
      glow(0,0,92,'#fe39faae');
      const tissue=wash(-30,30,'#fbf0ff','#f594f9aa','#cc3eff95','#5b15b333');
      shape(tissue,'M-35 8C-34 -46 35 -43 36 8Q6 19 -35 8Z');
      for(let j=-3;j<=3;j++){
        const tentacle=[[j*8,6]];
        for(let n=0;n<=9;n++)tentacle.push([j*7+4*cos(j+n*1.32),9+n*(8+sin(j*9)*3)]);
        line(wash(5,101,'#ffb2ffcb','#cd55ff00'),1.4,tentacle);
      }
      oval('#f276f6',1,8,35,6);oval('#ea35e2',1,10,33,4);
      oval('#ffeeff',-3,3,13,7);glow(-4,4,27,'#fffafaee');
      oval('#fff9ffb9',-9,-21,7,2);
    });
  }
  for(const [x,y,s] of [[265,355,.93],[732,566,1.24],[1081,461,.74],[1589,477,1.1],[1907,345,.84],[1967,316,.39],[2246,498,.91],[2186,515,.39],[2345,520,.53],[2576,321,1.06],[2810,389,.89],[3257,329,.78],[3921,530,1.33]])bell(x,y,s);
  for(let j=0;j<1280;j++){
    const x=r(14,W-14),y=r(272,863),d=r(.5,2);
    if(j%21===0)glow(x,y,9,'#85fbff66');
    oval('#b6efff96',x,y,d,d);
  }
}

function orchard(o){
  const {ctx,W,H,r,pick,fill,wash,poly,oval,line,glow,at,shape}=o;
  fill(wash(0,538,'#88659f','#d990a3','#ffaf85','#ffdb90','#ffe6b8'),0,0,W,H);
  glow(1987,397,206,'#ffd476e5');
  glow(1987,397,118,'#fff7b0a6');
  oval('#fffad2',1987,397,39,39);
  clouds(o,243,431,['#fff7e2ae','#ffdca2b3','#ffd4a490'],38);
  ridge(o,488,53,'#ca7a82',4);
  ridge(o,524,46,'#b95d75',0);
  ridge(o,552,37,'#9f526e',4);
  const basin=ridge(o,615,49,'#a47b52',1);
  for(let i=0;i<88;i++){
    const x=i*47,y=basin(x);
    for(let j=0;j<7;j++){
      poly(j%2?'#90aa57':'#7b8943',[[x+j*7,y+14],[x+j*7+6,y+12],[x+j*9+67,y+164],[x+j*9+61,y+164]]);
    }
  }
  function hoodoo(x,y,s){
    at(x,y,s,s,r(-.11,.11),()=>{
      poly('#b2595b',[[-54,0],[-24,-57],[-12,-124],[8,-124],[19,-63],[34,-24],[62,0]]);
      poly('#eba665',[[-17,-63],[-12,-124],[8,-124],[19,-63],[34,-24],[55,-4],[-21,-11]]);
      poly('#ffdb90',[[-3,-124],[8,-124],[19,-63],[25,-42],[9,-49]]);
      poly('#f5ba7d',[[-29,-43],[-19,-59],[-21,-15],[-42,-9]]);
      poly('#8f4254',[[-24,-122],[-12,-141],[2,-146],[19,-135],[24,-121],[-13,-115]]);
      poly('#c86956',[[2,-146],[19,-135],[24,-121],[-9,-127]]);
      for(let i=0;i<4;i++){
        const x=r(-14,5),y=r(-94,-32);
        oval('#692f43',x,y,2.2,2.9);fill('#693649',x-2.1,y,4.2,4.1);
      }
    });
  }
  for(let i=0;i<60;i++){
    const x=r(70,W-70);
    hoodoo(x,basin(x)+r(-16,34),r(.32,.78));
  }
  for(const item of [[312,698,1.51],[1373,711,1.75],[1797,647,1.33],[1897,674,.95],[2142,655,.95],[2389,685,1.17],[2456,681,.92],[2677,660,1.58],[3319,682,1.39]])hoodoo(...item);
  const near=ridge(o,714,42,'#697045',.2);
  for(let i=0;i<855;i++){
    const x=r(17,W-17),y=near(x)+r(-3,41),d=r(3,9);
    oval(pick(['#687639','#6e643c','#85753d','#568047']),x,y,d,d*1.2);
    oval('#acb93f',x+2,y-d*.64,d*.79,d*.64);
  }
  ridge(o,787,81,'#6a483e',3.7);
  const palettes=[['#d32b4d','#ffdc73','#fff2b3','#c42451'],['#12728d','#2ab4a8','#fee175','#f55e40'],['#af2c5f','#544693','#f28a50','#ffdd9f'],['#dc541d','#ff952d','#ffdd6d','#fff1bf']];
  function balloon(x,y,s,i){
    const a=palettes[i%palettes.length];
    at(x,y,s,s,0,()=>{
      line('#734634',1.8,[[-11,53],[-7,73],[7,73],[11,53]]);
      fill('#733b37',-8,69,16,9);fill('#d89345',-3,71,10,7);
      if(i%3===1){glow(0,56,25,'#ffd537c9');oval('#fff1b9',0,56,2.4,5)}
      ctx.save();
      const balloon=new Path2D('M-12 56C-20 36 -56 23 -54 -15C-50 -77 50 -77 54 -15C56 23 20 36 12 56Z');
      ctx.fillStyle=a[0];ctx.fill(balloon);ctx.clip(balloon);
      for(let j=-5;j<=5;j++){
        const l=j*13;
        shape(a[abs(j)%2],'M0 -62Q'+(l*1.73)+' -20 '+(j*2.6)+' 56L'+((j+1)*2.6)+' 56Q'+((l+13)*1.73)+' -20 0 -62Z');
      }
      for(const k of [-31,9,46]){
        fill(a[2],-56,k,112,4);
        if(k===9)for(let j=-5;j<=5;j++)poly(a[3],[[j*12,k-13],[j*12-6,k-3],[j*12,k+8],[j*12+6,k-3]]);
      }
      const sh=ctx.createRadialGradient(-29,-41,1,-26,-26,85);
      sh.addColorStop(0,'#fff9b987');sh.addColorStop(.45,'#fece6a10');sh.addColorStop(1,'#661341af');
      fill(sh,-60,-70,120,140);
      ctx.restore();fill('#782f47',-11,54,22,3);
    });
  }
  for(let i=0;i<77;i++)balloon(r(53,W-53),r(174,553),r(.075,.43),i);
  for(const item of [[198,332,.8,2],[687,259,1.11,3],[1023,416,.84,0],[1456,354,.93,0],[1681,328,1.17,1],[1920,373,.73,2],[2155,363,1.15,0],[2285,437,.68,3],[2380,347,.91,1],[2517,285,.62,3],[2933,345,1.31,3],[3374,269,.82,1],[3706,348,1.56,0]])balloon(...item);
}

function storm(o){
  const {ctx,fill,wash,line,glow,r,W,H,poly,oval,pick}=o;
  fill(wash(0,586,'#181734','#232044','#433765','#6f63a1','#b699cf','#f5a9b6'),0,0,W,H);
  // Layer the undersides of the storm so the gaps catch the remaining light.
  for(let j=0;j<3;j++){
    for(let i=0;i<44;i++){
      const x=r(195,W-195),y=r(290,473)-j*89,w=r(58,178);
      const shades=['#5e5592','#3a3466','#1c1b40'];
      const g=wash(y-w*.6,y,shades[j],shades[j]+'ee','#8575a999');
      oval(g,x,y-w*.33,w,w*.33);
      for(let l=-4;l<5;l++){
        const dy=r(.16,.35)*w;
        oval(g,x+l*w*.19,y-dy-abs(l)*w*.045,w*.31,dy);
      }
    }
  }
  clouds(o,397,498,['#5e548fb0','#baa1d760','#7a659080'],25);
  for(let i=0;i<280;i++){
    const x=r(260,W-32),y=r(293,458),d=r(62,216);
    poly('#4030660e',[[x,y],[x+r(1,39),y+8],[x-d,640],[x-d-26,640]]);
  }
  ridge(o,560,75,'#8e79a1',6.83);
  function strike(x,y,d,s){
    glow(x,y,221*s,'#8e75ffb7');glow(x,y,92*s,'#b8b1ffe5');
    ctx.save();ctx.lineJoin='round';
    function fork(x,y,d,s,drift,main){
      const p=[[x,y]];
      for(let i=0;i<16;i++){
        x+=r(-12,12)*s+drift;
        y+=d*r(.035,.086);
        if(main&&i%4===1)fork(x,y,d*r(.19,.41),.65*s,pick([-1,1])*r(2,5),false);
        p.push([x+r(-11,11)*s,y-2],[x,y]);
      }
      if(main){
        line('#907aff33',s*23,p);line('#9c86fd79',s*9,p);
      }
      line('#bcb2fe',s*(main?4:1.6),p);
      line('#fff5ff',s*(main?2.3:.91),p);
    }
    fork(x,y,d,s,.05,true);ctx.restore();
  }
  for(const p of [[275,256,332,.72],[1048,237,314,.58],[1434,328,258,.95],[2111,348,299,1.32],[2382,333,273,.73],[3298,311,288,.98],[3592,233,375,.51]])strike(...p);
  const distant=['#554875','#655682','#8578a3','#493c65','#aa96c3','#cdbce4'];
  const near=['#2b294a','#383560','#585785','#20203f','#928db8','#aca7d5'];
  for(let i=0;i<27;i++){
    const x=86+i*148;
    pinnacle(o,x,r(362,531),min(158,x,W-x,r(91,178)),662,distant);
  }
  for(const p of [[584,304,156],[794,433,123],[1178,316,171],[1719,325,151],[1793,405,131],[1887,375,138],[2019,502,89],[2283,461,87],[2472,387,139],[2558,332,171],[2798,448,121],[3065,366,165],[3422,419,130],[3828,300,190]])pinnacle(o,...p,697,near);
  clouds(o,491,617,['#9284c25a','#aea5d246','#6778a880'],44);
  ridge(o,612,63,'#33355b',7);
  ridge(o,655,59,'#242e50',3);
  water(o,681,['#827eb2','#475482','#1d2d48'],['#d8cdfb9a','#5f7f9da8','#344371bd']);
  for(let i=0;i<87;i++){
    const x=r(2064,2133),y=684+141*r()**2;
    fill('#e0bffa78',x,y,r(2,31),r(.5,2.2));
  }
  ridge(o,817,79,'#191d36',4.1);
}
