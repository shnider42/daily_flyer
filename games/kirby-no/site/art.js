'use strict';
// A shared ink palette and facial rig for the cover and the playable cat.
const CatArt=(()=>{
let c;
const {sin,cos,PI}=Math, ink='#0b0920', butter='#fff3cb', gold='#ffd468';
function fill(s,co,stroke,w=1){let p=new Path2D(s);if(co){c.fillStyle=co;c.fill(p,'evenodd')}if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke(p)}}
function line(s,col,w=1){fill(s,null,col,w)}
function oval(x,y,w,h,col,a=0){c.beginPath();c.ellipse(x,y,w,h,a,0,PI*2);c.fillStyle=col;c.fill()}
function rect(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
function grad(x,y,u,v,...colors){let g=c.createLinearGradient(x,y,u,v);colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s));return g}
function glow(x,y,r,col){let g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');rect(x-r,y-r,r*2,r*2,g)}
function space(x,y,z=1,a=0,fy=z){c.save();c.translate(x,y);c.rotate(a);c.scale(z,fy)}
function end(){c.restore()}
function spark(x,y,s,col=butter,a=0){space(x,y,s,a);fill('M0 -1 Q.1 -.07 .68 0 Q.1 .07 0 1 Q-.08 .09 -.68 0 Q-.08 -.08 0 -1',col);end()}
function paws(x,y,s,co,a=0){space(x,y,s,a);fill('M-11 5 Q0 -14 11 5 C19 18 6 12 0 12 C-6 12 -19 17 -11 5',co);for(let i of [-1,1]){oval(5*i,-9,4,6,co,i*.19);oval(i*14,-3,3.6,5.5,co,i*.55)}end()}
function init(ctx){c=ctx;c.lineCap='round';c.lineJoin='round'}
// Kirby has a broad, soft black face, warm golden eyes and a few very pale whiskers.
// The small sprite gets slightly bigger eyes and bolder highlights for readability.
function head(t,blink,look,large,upset=false,panda=false,mood=''){
  const rim=large?'#606b92':'#727d9c';
  const wet=mood==='soaked', startled=wet||mood==='alert', sweet=mood==='held'||mood==='hug';
  const doze=mood==='doze',resigned=mood==='resigned';
  const shape=(wet?
    'M-137 -69 Q-183 -90 -191 -123 Q-194 -150 -63 -129 Q-7 -147 62 -126 Q194 -150 190 -125 Q180 -83 144 -65':
    'M-137 -69 C-153 -124 -157 -221 -130 -212 Q-104 -207 -61 -132 Q-7 -147 62 -126 C92 -158 124 -206 144 -193 Q161 -176 144 -65')+
    ' C183 16 161 64 104 87 Q47 116 -4 121 C-51 123 -113 96 -146 58 Q-178 13 -137 -69Z';
  fill(shape,grad(-25,-181,8,119,'#2e3140','#10111e','#070814','#13131f'),'#080815',8);
  if(wet){
    line('M-164 -90 Q-239 -156 -64 -128 Q8 -143 66 -125 Q234 -156 165 -89','#a6cbec',8);
    for(let d of [-1,1]){
      space(0,0,d,0,1);
      fill('M100 -117 Q199 -137 149 -94 L144 -104 L132 -96Z','#995d56');
      line('M147 -45 L154 -21 M143 19 L137 34 M119 57 L104 69','#89bbde',8);
      end()
    }
  }else{
    line('M-142 -106 Q-155 -205 -133 -208 Q-112 -210 -65 -134 M-57 -130 Q-2 -143 58 -124 M76 -134 Q123 -197 138 -191 Q155 -188 145 -94',rim,large?5:7);
    // Dark velvet inside the ear with a thread of warm light along its fold.
    fill('M-132 -94 Q-145 -176 -127 -178 Q-115 -174 -83 -123 L-108 -113 L-118 -127 L-116 -108Z',grad(-118,-180,-131,-93,'#392532','#8a584d','#31202b'));
    fill('M87 -116 Q137 -183 137 -152 L132 -89 L120 -115 L114 -99Z',grad(132,-167,110,-94,'#4b3037','#80534b','#35212b'))
  }
  if(large){
    line('M-130 -145 Q-129 -123 -120 -113 M-125 -132 L-118 -119 M130 -140 L128 -124 M126 -145 L120 -122','#bf886d',2);
    fill('M-141 -66 Q-91 -119 -40 -117 Q-95 -102 -121 -67 L-117 -80Z M92 -107 Q141 -90 151 -39 L126 -69 L129 -57Z','#292a3a');
    fill('M-155 18 Q-156 43 -119 67 Q-136 45 -135 30Z M153 8 Q148 66 92 83 Q127 53 129 35 L131 45Z','#1d1d2b');
  }
  // Panda's broken blaze spreads into a white mask below the cheeks. The tip
  // stays anchored on the forehead while the bridge follows the nose.
  if(panda){
    space(-3+look*6,0);
    fill('M-7 -108 C-27 -67 -11 -19 -34 12 Q-52 39 -98 43 L-91 50 L-126 57 Q-97 95 -47 108 Q0 126 48 107 Q96 91 120 57 L91 55 L100 49 Q47 42 31 12 Q11 -18 12 -75 L5 -63Z',grad(0,-106,8,121,'#a7bedc','#f3f4ff','#fffcf0','#c3c4db'));
    if(large){
      fill('M-8 -85Q-20 -15 -28 8Q-11 -2 -7 -22L-3 -12Q-6 -50 -8 -85','#ffffff99');
      fill('M-109 62 Q-74 90 -40 88 L-47 93 Q0 107 44 93 L39 90 Q72 89 99 72 Q68 105 2 112 Q-73 104 -109 62','#a9a2c861')
    }
    end()
  }
  for(const d of [-1,1]){
    let x=d*66+look*8-3;
    if(blink<=.055){
      line('M'+(x-32)+' 5 q32 27 65 -2',panda?'#8de5bb':large?'#e3be79':'#efcf89',large?5:10);
      continue
    }
    space(x,-2,large?1:startled?1.17:1.08,-.105*d,doze||resigned?1:blink*(large?1:startled?1.28:1.12));
    // Slide the lids over round pupils. The cheek on the pillow squints more.
    if(doze||resigned){
      const lid=37-80*blink+(doze?d*6:0),tilt=resigned?d*13:0;
      c.beginPath();c.moveTo(-60,lid+tilt);c.quadraticCurveTo(0,lid-7,60,lid-tilt);
      c.lineTo(60,61);c.lineTo(-60,61);c.closePath();c.clip()
    }
    // Lids squeeze down toward the nose when Kirby sprints or swipes.
    if(upset){c.beginPath();c.moveTo(-72,-27+d*47);c.lineTo(72,-27-d*47);c.lineTo(72,76);c.lineTo(-72,76);c.clip()}
    const eye='M-47 -9 C-42 -59 32 -57 47 -9 C45 58 -40 54 -47 -9Z';
    const iris=panda?grad(0,-42,0,41,'#14766f','#63d9ae','#c6ffb5','#5fd0a3'):grad(0,-42,0,41,'#a76e36','#f4cc73','#ffe99b','#efb858');
    fill(eye,iris,'#03040d',large?8:6);
    const pupil=look*11.5;
    const pupilWidth=doze?32:resigned?25:large?18:sweet?29:startled?25:18.5;
    oval(pupil,0,pupilWidth,large?30.8:33,'#080812',-.03);
    if(large){
      line('M-37 6 Q-35 17 -24 24',panda?'#ebffe4':'#fff5b2',4);
      line('M-22 -28 Q0 -43 29 -25',panda?'#b4f5e2':'#ffe9a1',3);
      for(let i=0;i<5;i++){const a=.27*i+.5;line('M'+(35*cos(a))+' '+(31*sin(a))+' l'+(5*cos(a))+' '+(5*sin(a)),panda?'#47a591':'#d89842',1.8)}
    }
    if(doze||resigned){
      oval(pupil+4,18,14,9,'#526079',-.32);
      oval(pupil-8,10,7,7,'#fffbe4')
    }else{
      oval(pupil-10,-16,large?9:10.5,large?11:12,'#fffbe4',.34);
      oval(pupil+8,6,sweet?6:3.6,sweet?6:4.6,'#ffeec4')
    }
    end()
  }
  space(-3+look*12,0);
  if(large&&panda){
    fill('M0 53 Q-21 24 -55 39 Q-78 56 -56 74 Q-29 91 0 66 Q25 89 54 73 Q71 60 58 41 Q24 24 0 53',grad(0,37,0,80,'#fffef4','#f0eef1','#d5cfe2'));
  }else if(large){
    fill('M-26 30 Q-15 12 -15 -10 Q-3 3 10 -10 L29 31 Q1 47 -26 30',grad(1,-8,1,34,'#11111c','#2c2f3e'));
    fill('M0 53 Q-24 21 -63 39 Q-74 73 -37 79 Q-12 83 0 66 Q15 83 35 79 Q64 77 65 43 Q37 21 0 53',grad(0,37,0,80,'#1f1f2c','#090a13'));
  }
  const nose=panda?grad(-3,32,0,56,'#ffc6bf','#f88b90','#c54e79'):grad(-3,32,0,56,'#434452','#080810','#030308');
  fill('M-19 38 Q-10 31 7 34 Q26 35 15 46 L4 55 Q-1 59 -6 54 Q-21 45 -19 38Z',nose,panda?'#5a3046':'#080812',large?3:4);
  line('M-12 39 Q-8 36 0 37',panda?'#ffede5':large?'#818297':'#aaa5ad',large?3.8:6);
  if(wet||mood==='free'||mood==='lunge'){
    oval(1,77,wet?14:20,wet?16:19,'#2e1027');
    oval(1,82,wet?11:15,wet?9:11,'#ff8997')
  }else if(doze){
    fill('M-15 63 Q-12 96 2 94 Q17 94 17 63 Q0 68 -15 63Z',grad(0,62,0,93,'#c55573','#ff9aa8'),'#3e1933',3);
    line('M1 68 L1 78','#c15a73',2.5)
  }else if(mood==='held'&&panda)fill('M-12 65 Q-10 105 10 86 L14 63Z','#ff89a2','#5a3146',4);
  line('M0 54 Q-4 71 -25 65 M0 54 Q7 73 27 60',panda?'#453046':large?'#868695':'#b6a8a7',large?3.5:5.5);
  // Very pale, long lower whiskers over a dark muzzle.
  for (let d of [-1,1]){
    space(0,0,d,0,1);
    if(large){
      for (let [x,y] of [[45,48],[54,55],[46,62],[60,65]])oval(x,y,2.2,2,'#64606b');
      line('M51 60 Q148 63 189 104 M62 68 Q113 74 159 122 M74 65 Q103 67 142 81',panda?'#bbb6d2':'#d9d3d5',2.15);
      line('M69 49 Q163 36 211 56 M70 55 Q169 51 189 71',panda?'#9893b1':'#a19daa',1.5)
    }
    else if(doze&&d>0)line('M65 47 Q135 25 162 -10 M60 56 Q129 49 152 25 M64 66 Q98 71 127 65','#fff3ea',4);
    else if(doze||resigned)line('M62 47 Q147 31 214 53 M59 58 Q147 52 191 95 M63 71 Q136 85 169 132','#fff3ea',4.5);
    else if(wet)line('M70 49 Q168 48 186 108 M63 60 Q148 81 149 145 M69 70 Q117 99 121 139','#d2e5f6',5);
    else line('M70 49 Q148 35 201 50 M63 60 Q144 59 187 88 M69 70 Q126 79 159 113','#ddd6d9',5);
    end()
  }
  end()
}
function hero(t,panda){
  let breathe=sin(t*2.2),wave=sin(1.9*t),p= Math.pow(.5+.5*sin(t*2.6),6);
  oval(40,0,268,26,'#211126a6');oval(97,6,216,14,'#21112679');
  space(208,-47,1,.07*wave);
  let tail='M-24 5 C119 22 155 -88 131 -174 C117 -227 72 -222 81 -284 Q85 -308 '+(118+14*wave)+' -320';
  line(tail,ink,49);line(tail,'#424457',40);line(tail,'#0e101c',34);end();
  space(0,0,1,0,1+breathe*.012);
  fill('M-66 -29 C-114 -130 -73 -239 25 -259 C174 -283 248 -168 249 -69 Q270 -43 256 -16 Q250 19 222 10 L25 1 Q-57 0 -66 -29Z',grad(195,-258,253,-24,'#37394d','#10111d','#070810'),ink,8);
  line('M111 -246 Q225 -224 245 -82','#606784',5);
  fill('M159 -107 Q224 -172 251 -71 L255 -34 Q257 8 208 8 L131 8 Q115 -32 173 -42', '#10121d',ink,6);
  fill('M-34 -125 Q-52 -49 -5 -11 L92 0 Q81 -107 103 -172', '#080910');
  if(panda){
    fill('M-40 -134 Q-51 -41 -4 -14 L82 -8 L81 -112Z',grad(-28,-120,0,-14,'#949abd','#f7f3ec','#afb2cc'));
    fill('M142 -29 Q152 -39 172 -39 L188 -34 L187 -40 Q208 -28 211 4 L130 4Z',grad(145,-35,140,9,'#ebf0ff','#c0c3d8','#9194b5'));
    line('M171 -39 Q199 -29 206 -11','#fff5dd',3)
  }
  fill('M67 -122 C61 -95 65 -61 62 -47 Q8 -42 17 -7 Q20 12 63 11 L119 10 C151 10 141 -16 143 -79',grad(20,-53,115,-42,'#20202d','#0d0e19'),ink,7);
  if(panda){
    fill('M20 -8 Q17 -37 65 -44 L68 -67 L83 -59 L85 -64 Q111 -52 136 -53 Q143 5 116 6 L52 7 Q22 5 20 -8Z',grad(76,-68,78,8,'#a0a3c8','#e3e7f7','#fff6e8','#c5bdd1'));
    line('M23 -19 Q29 -37 62 -36','#fffff3',4)
  }
  line('M23 -21 Q37 -41 59 -35 M40 4 q-1 -14 7 -19 M65 6 Q63 -8 71 -13 M156 2 Q155 -13 166 -19 M184 3 Q181 -15 194 -20',panda?'#9396b5':'#353545',5);
  fill('M-22 -135 Q33 -116 88 -149 Q85 -131 54 -114 L63 -115 Q38 -94 13 -99 L18 -93 Q-7 -89 -26 -102Z',grad(-12,-138,25,-94,'#090914','#1d1e2b'));
  if(panda){
    fill('M-62 -153 Q8 -114 89 -165 Q88 -124 63 -111 L70 -112 Q62 -93 30 -84 L33 -80 Q12 -59 -5 -64 L-53 -106Z',grad(10,-149,28,-61,'#9599bc','#dedff0','#fff8ea'));
    line('M75 -137 Q70 -123 57 -116 M55 -108 L41 -101','#fcf4ed',3)
  }
  space(-17,-113,1.19,-.045*wave,1);
  space(-21*p,0);
  fill('M-19 -46 C-39 -59 -93 -19 -151 -37 Q-191 -56 -204 -25 C-227 13 -188 38 -150 37 Q-63 52 -26 8',grad(-164,-46,-185,29,'#292a3a','#11121e','#0c0d18'),ink,7);
  if(panda){
    fill('M-200 -23 Q-192 -46 -163 -36 L-138 -31 Q-145 -9 -133 9 L-138 7 Q-136 25 -124 34 L-160 33 Q-221 30 -200 -23',grad(-157,-38,-178,34,'#fff8eb','#fbfeff','#d8d7eb','#9295b6'));
    line('M-194 -30 Q-186 -39 -166 -34','#fffcee',4)
  }
  line('M-203 -20 Q-192 -43 -162 -34 M-207 5 q9 2 15 11 M-192 24 q8 1 12 9',panda?'#9396b5':'#545367',5);end();end();
  space(-59-4*p,-235+4*breathe+5*p,1,-.10-.045*wave);
  head(t,Math.min(1,Math.abs((t+2.7)%4.3-2.15)*12),-1,true,false,panda);end();end()
}
// The living-room floor nap leaves the less convincing half of Kirby in view.
function carton(t,dir,panda){
  const z=sin(t*2.8);
  line('M-33 -15 Q-55 -15 -65 -28 Q-75 -42 -84 '+(-34+z*3),'#0d0e18',6);
  line('M-28 -9Q-38 -5 -55 -5 M-23 -8L-36 -1L-46 -1','#080914',7);
  if(panda){
    line('M-45 -5L-55 -5','#bfc8dd',5.4);
    line('M-38 -1L-46 -1','#fff7ec',5.4)
  }
  fill('M-8 -33L5 -47H69L59 -34Z','#398568',ink,1.8);
  fill('M59 -34L69 -47V-12L59 0Z','#7b2436',ink,1.8);
  fill('M-8 -33L59 -34V0H-8Z',grad(0,-34,0,0,'#dd4355','#982536'),ink,2);
  fill('M-8 -33L59 -34V-25L-8 -14Z','#267359');
  line('M-8 -14L59 -25','#efc769',1.4);
  fill('M-8 -33L-17 -25L-6 -20Z M-8 -12L-15 -5L-8 0Z','#e76c58',ink,1.4);
  space(22,-18,dir,-.12*dir,1);
  oval(0,0,20,12.5,'#f3b54d');oval(0,0,18.5,11,'#fff2cb');
  c.fillStyle='#af293b';c.textAlign='center';c.textBaseline='middle';
  c.font='italic 900 13px Nunito, sans-serif';c.fillText('FIZZ',0,1);end();
  oval(46,-9,4,4,'#ff7984');oval(52,-7,4,4,'#ef485b');line('M46 -12L50 -16L52 -11','#99c971',1.5);
}
// Paws and knees articulated in cat-local coordinates. The white socks stay
// attached to the feet as the ankle flexes. Turned paws show the toe pads.
function limb(panda,x,y,kx,ky,tx,ty,far=false,pads=false,a=0){
  const fur=far?'#10101e':'#202133', toe=panda?(far?'#b8bfdc':'#fffdf0'):fur;
  const leg='M'+x+' '+y+' Q'+kx+' '+ky+' '+tx+' '+ty;
  line(leg,ink,13);line(leg,fur,9.5);
  space(tx,ty,1,a);
  oval(0,0,8.1,pads?8.4:6.6,ink);
  oval(0,0,6.5,pads?6.9:5.3,toe);
  if(pads){
    const beans=panda?'#f58c9c':'#ca889c';
    oval(0,2.2,3.2,2.1,beans);
    for(let j=-1;j<=1;j++)oval(3.5*j,-3+Math.abs(j),1.25,1.7,beans,.46*j)
  }else if(!far){
    line('M1 5 L1 2 M4 4 L4 2',panda?'#afaac5':'#45475b',1.2)
  }
  end()
}
function torso(x,y,w,h,panda){
  space(x,y,w/32,0,h/20);
  oval(0,0,33,21,ink);
  oval(0,0,31,19,grad(0,-20,3,18,'#333448','#10111f','#0b0b17'));
  line('M-27 -9 Q-19 -19 -3 -19','#61647d',1.7);
  if(panda)fill('M-17 12 Q-1 9 2 -14 L25 -12 Q33 -2 23 9 L21 6 Q9 19 -4 17 L0 15Z',grad(0,-11,1,17,'#abb8d7','#fffcef','#d4d3e4'));
  end()
}
function apartmentNap(p,t,panda){
  // Face the window for a beat, then tuck the tail and roll onto one cheek.
  // The pose follows the simulation clock so a pause can't skip the turn.
  const age=p.napTime??1,breath=sin(2.7*t);
  const u=p.on?.kind==='bed'?Math.min(1,Math.max(0,(age-.46)/.55)):1;
  const turn=u*u*(3-2*u);
  space(-10-15*turn,-26+17*turn,1,-1.41*turn+.052*sin(t*6));
  const tail='M0 0 Q-6 -21 '+(2+3*sin(t*5))+' '+(-50+19*turn);
  line(tail,'#8a8fb0',13);line(tail,'#10101e',10);end();
  const back='M-35 -5 C-46 -49 32 -56 34 -7 Q34 0 22 0 H-25 Q-34 0 -35 -5Z';
  function haunch(x,scale,h=1){
    space(x,-1,scale,0,h*(1.34-.34*turn+.03*breath));
    fill(back,grad(0,-40,0,0,'#262a3d','#0e0e19','#090911'),ink,2);
    line('M-34 -19 Q-26 -40 -2 -38 Q15 -38 24 -27','#6a7291',1.5);
    line('M-31 -7 Q-28 -24 -17 -22 M29 -9 Q25 -20 20 -20','#232434',1.4);
    end()
  }
  haunch(-10*turn,1);
  const fur=panda?'#fff8ea':'#1b1c2b';
  oval(12+24*turn,-4,10,4,fur);
  const peek=panda?Math.pow(Math.max(0,cos(t*1.59)),16):0;
  const lids=panda?.71*peek:(.43+.055*breath)*Math.min(1,Math.abs((t+.45)%4.8-2.4)*3);
  space(3+15*turn+7*sin(PI*turn),-22.5-13*sin(PI*turn)-2*peek+.33*breath,.156,.94*turn-.12*peek,.147);
  head(t,lids,.12,false,false,panda,'doze');end();
  // Let the head emerge from behind the hind leg at full size.
  haunch(-26*turn,1-.58*turn,1-.57*turn);
  if(turn>.6){
    c.save();c.globalAlpha*=2.5*(turn-.6);
    oval(-19,-5,10,4.6,fur);line('M-13 -2 L-14 -5 M-17 -1 L-18 -5',panda?'#afaac5':'#48475c',1.1);
    c.restore()
  }
}
function bundle(p,t,panda){
  const hug=p.pose==='hug',wr=p.wriggle||0;
  const b=sin(t*(panda?3.8:2.65)),swing=sin(t*(panda?6:4.4));
  const blink=Math.min(1,Math.abs((t+.2)%3.2-1.6)*9);
  // Tail curls around the outside of the bundle, away from the human's face.
  const tail='M-20 -24 C-44 -35 -54 -8 -33 -9 Q-20 -9 -26 '+(-21+swing*5);
  line(tail,'#4d4e66',10);line(tail,'#131424',7);
  if(p.level===1&&!panda){
    // Chin on the crook of the arm, with one heavy paw over the elbow.
    const tug=Math.abs(wr),sway=hug?wr:swing*.32;
    space(-3*wr,-1,1,.075*wr);
    if(!hug)limb(false,-13,-24,-15,-12,-18+2*swing,-7,true,true,-.36);
    torso(-9,hug?-21-b:-27,33,19,false);
    limb(false,-8,-24,-14,-19,-16-4*sway,-13+2*b,true);
    limb(false,19,-28,36,-21,34+6*sway,-7-9*tug+2*sway,false,false,.28-.18*sway);
    space(5+4*wr,(hug?-33:-42)+b-7*tug,.186,-.065+.12*sway,.166);
    head(t,(.53+.04*b+.32*tug)*blink,-.23+.16*sway,false,false,false,'resigned');
    end();end();return
  }
  if(hug){
    space(-3*wr,-1,1,.085*wr);
    torso(-9,-20-.9*b,33,19,panda);
    // Resting chin. The face lifts and eyes open with each wriggle.
    const eyes=Math.max(Math.min(1,Math.abs(wr)*2),panda&&sin(t*2)>.75?.42:0);
    space(8+4*wr,-40+1.1*b-6*Math.abs(wr),.172,-.12+.19*wr,.16);
    head(t,eyes,.05*wr,false,false,panda,'hug');end();
    limb(panda,-4,-18,2,-8,6-5*wr,-11+wr*4,false,false,.1);
    limb(panda,20,-19,24,-13,26+5*wr,-13-6*Math.abs(wr),false,false,-.2);
    end()
  }else{
    limb(panda,-12,-25,-12,-16,-19+3*swing,-7,false,true,-.36);
    limb(panda,5,-23,9,-15,12-4*swing,-8,true);
    torso(-6,-28,26,18,panda);
    if(panda)fill('M-10 -37 Q-12 -20 3 -16 L3 -19 Q12 -19 14 -35Z','#fffaef');
    // Gently twisting head with ears pricked and one pleading paw.
    space(8,-48+.8*b,.171,(panda?.15:-.1)+.052*swing,.161);
    head(t,blink,-.35+.14*b,false,false,panda,'held');end();
    limb(panda,-7,-30,-10,-22,-14+2*b,-21+1.9*swing);
    limb(panda,18,-29,29,-21,34+1.4*b,-26+4*swing,false,true,.28*swing)
  }
}
function tumble(p,t,panda){
  const wet=p.pose==='soaked',k=sin(t*(wet?19:11)),b=cos(t*(wet?19:11));
  space(0,-31,1,wet?.16*k:-.19+.07*k);
  // The startled cat splays all four paws. The freed cat stretches into a leap.
  let tail=wet?'M-17 -1 Q-38 -4 -39 -30 T-56 '+(-54+5*b):
    'M-17 1 C-56 -2 -49 -31 -79 '+(-20+b*7);
  line(tail,'#4c5169',10);line(tail,'#0e0e1c',7.5);
  limb(panda,-11,0,-16,13,wet?-19-6*k:-43,wet?22+3*b:18+3*k,true);
  limb(panda,14,-4,33,-2,wet?40+4*b:59,wet?12+7*k:-2+6*b,true);
  torso(0,-3,wet?29:35,20,panda);
  limb(panda,-16,-1,-35,5,wet?-41-5*b:-47,wet?11-10*k:7-5*k,false,wet,-.55);
  space(wet?7:23,wet?-23:-16,.17,wet?.09*b:-.03);
  head(t,1,wet?.01:.65,false,false,panda,p.pose);end();
  limb(panda,10,1,25,9,wet?25+6*k:49,wet?18-6*b:5-5*b,false,wet,.33);
  end()
}
function stalk(p,t,panda){
  const attack=p.pose==='lunge',freeze=p.pose==='alert';
  const step=Math.min(1,Math.abs(p.vx)/130),s=step*sin(p.phase),f=step*cos(p.phase);
  const pulse=attack?Math.max(0,sin(PI*(p.lunge?p.lunge/.26:p.paw))):0,b=sin(t*3.2);
  if(attack&&!p.on){
    space(0,-30,1,.4*pulse);c.translate(0,30);tumble(p,t,panda);end();return
  }
  const y=(freeze?-27:-18)+1.3*b-2*Math.abs(s);
  // A running swat drives through the shoulders before the paw uncoils.
  c.translate(22*pulse,-5*pulse);
  const tail=freeze?'M-25 -20 Q-60 -38 -42 -60 Q-32 -73 -47 -81':
    'M-24 -20 Q-53 -'+(attack?45:9)+' -68 -13 Q-84 -17 -92 '+(-9+4*sin(t*4));
  line(tail,'#494c61',10);line(tail,'#10111d',7.5);
  limb(panda,-20,y,-19,-15,-26+13*s,-6+9*Math.min(f,0),true);
  limb(panda,20,y,36,-14,30-14*s+9*pulse,-6-10*pulse-9*Math.max(f,0),true);
  torso(-1,y,36+pulse*4,freeze?21:16,panda);
  limb(panda,-24,y,-12,-14,-19-14*s,-6-8*Math.max(f,0));
  const blink=Math.min(1,Math.abs((t+.9)%4.6-2.3)*10);
  if(freeze){
    // Stop mid-step and look straight at the human.
    limb(panda,20,y,23,-17,30,-12+1.5*b,false,false,.5);
    space(16,-49+.65*b,.174,-.07);
    head(t,1,-.08,false,false,panda,'alert');end()
  }else{
    space(28+9*pulse,-31+1.2*b-3*step-6*pulse,.16,.08*s+.11*pulse,.145);
    head(t,attack?1:.78*blink,.72,false,true,panda,p.pose);end();
    limb(panda,18,y+6,24+34*pulse,-6-7*pulse,30+11*s*(1-pulse)+51*pulse,-6-21*pulse+7*Math.min(f,0),false,false,-.28*pulse)
  }
}
function cat(ctx,p,t){
  init(ctx);space(p.x,p.y,p.dir,0,1);
  const panda=p.cat==='Panda';
  if(p.pose==='held'||p.pose==='hug'){bundle(p,t,panda);end();return}
  if(p.pose==='soaked'||p.pose==='free'){tumble(p,t,panda);end();return}
  if(p.pose==='alert'||p.pose==='lunge'||p.pose==='prowl'){stalk(p,t,panda);end();return}
  let run=Math.min(1,Math.abs(p.vx)/200),r=p.phase, swing=sin(r),air=!p.on,sl=p.nap,b=sin(3*t),paw=sin(PI*p.paw);
  if(sl){
    const inBox=p.level===1&&p.on?.kind==='floor'&&Apartment.room(p.x)===1;
    if(p.level===1&&!inBox){apartmentNap(p,t,panda);end();return}
    const z=sin(2.8*t);
    // Long low loaf with Kirby's chin resting between his front paws.
    space(-7,-2,1,0,1+.048*z);
    fill('M-36 -2 C-48 -9 -29 -33 -9 -33 Q17 -35 31 -15 L35 0Z',grad(0,-33,0,-4,'#242635','#090911'),ink,2);
    line('M-33 -17 Q-21 -34 4 -32','#484a61',1.3);
    end();
    if(inBox){carton(t,p.dir,panda);end();return}
    line('M-32 -11 Q-55 -1 -21 -3 L1 -4','#1b1b2a',6.6);
    oval(-2,-5,12,4.8,panda?'#e6e2ed':'#1e1f30');
    oval(35,-4,10,4,panda?'#fffbef':'#171925');
    // In a fake nap, Panda sneaks an occasional peek.
    const peek=panda?Math.pow(Math.max(0,cos(1.59*t)),16):0;
    space(16,-15+.48*z-2*peek,.136,-.045,.119);head(t,.44*peek,.4,false,false,panda);end();
    end();return
  }
  const idle=air?0:(1-run)*(1-paw);
  const twitch=idle*Math.pow(Math.max(0,sin(t*(panda?2.9:1.66))),6);
  space(0,0,1,0,1-(p.squish||0)*.17);
  let lift=air?-7:run*Math.abs(swing)*(panda?-5:-3.5);
  space(-24,-23+lift,1,run*-.75+(air?-.75:(panda?.19:.13)*sin(t*(panda?2.9:1.8))));
  let tail='M5 8 C-24 5 -33 -16 -25 -30 Q-15 -49 '+(-34+6*sin(4*t)+(panda?10:-7)*twitch)+' -47';
  line(tail,'#36374a',10.5);line(tail,'#10111a',8);end();
  space(0,lift);
  for(let i=0;i<4;i++){
    const d=i%2?1:-1,v=i<2?-1:1;
    let x=d*21,y=-22,foot=x+run*swing*v*d*13+(air?d*8:0),h=-6-lift+Math.min(0,cos(r)*v*d)*11*run-(air?10:0);
    if(i===2){
      oval(-2,-25,37,22,ink);oval(-3,-26,35,19,grad(0,-48,0,-14,'#303140','#0a0b14'));
      if(panda)fill('M-21 -13 Q-3 -12 6 -33 L30 -34 Q34 -21 22 -14 Q6 -3 -12 -9Z',grad(3,-32,10,-8,'#999cbf','#fff9ed','#ded8e6'))
    }
    if(i===3){
      const poised=panda?twitch:0;
      foot+=paw*(panda?53:45)+6*poised;h-=26*paw+10*poised
    }
    let path='M'+x+' '+y+' Q'+(x-6)+' -13 '+foot+' '+h+' l6 0';
    line(path,ink,13);line(path,i<2?'#090913':'#161723',10);
    if(panda){
      // Keep the white toes on the end of the paw throughout a swat.
      const sock='M'+(foot-(i===3?paw*6:0))+' '+(h-3+paw*(i===3?4:0))+' L'+foot+' '+h+' l6 0';
      line(sock,i<2?'#afb8d1':'#fff9ed',8);
      if(i===3)fill('M4 -32 L32 -39 Q31 -23 21 -18 L23 -21 Q16 -14 9 -19Z',grad(0,-32,0,-17,'#9c9ebe','#fffcef'))
    }
  }

  space(22+paw*4,-47+1.1*b+run*3+(panda?-2:1)*twitch,.166,.08*run+sin(t*3)*.035+paw*.13+(panda?-.14:.09)*twitch);
  const look=panda?.62+.15*twitch:.62-1.4*twitch;
  head(t,Math.min(1,Math.abs((t+.8)%3.9-1.95)*13),look,false,run>.88||paw>.2,panda);end();end();end();end()
}
// Lettering was drawn for this title. Coordinates are relative to the wordmark.
function logo(x,y,s){
  space(x,y,s,-.076);
  const letters=[
    [-234,-123,-.085,.97,'M0 8 Q0 2 7 2 H28 Q34 1 34 9 L33 43 L65 2 Q70 -4 76 1 L92 16 Q97 21 91 26 L59 60 L94 105 Q98 112 91 117 L71 129 Q65 132 60 124 L33 84 L34 119 Q34 126 27 126 H6 Q0 126 0 118Z'],
    [-124,-122,.043,.94,'M0 7 Q0 0 7 0 H31 Q38 0 38 7 L37 119 Q37 126 31 126 H7 Q1 126 1 119Z'],
    [-74,-116,-.043,.933,'M0 7 Q0 0 7 0 L42 0 C112 0 106 68 72 80 L98 115 Q102 121 95 124 L72 131 Q66 132 62 126 L37 87 L35 87 L35 120 Q35 126 29 126 H6 Q0 126 0 120 Z M35 30 V60 Q61 61 61 44 Q61 28 35 30Z'],
    [28,-126,.034,.98,'M0 7 Q0 0 7 0 L51 0 C99 0 105 43 76 59 C111 68 106 126 52 126 H6 Q0 126 0 119Z M35 26 V50 C63 53 64 23 35 26 Z M35 74 V99 C71 103 70 70 35 74Z'],
    [128,-123,.075,.98,'M0 13 Q-3 6 5 4 L29 -2 Q35 -3 38 4 L54 46 L76 5 Q80 -3 86 0 L106 9 Q113 12 108 21 L71 83 V121 Q71 127 64 127 H40 Q34 127 34 120 L34 82 Z'],
    [207,-22,.05,1,'M2 9 C12 -9 41 -1 38 20 Q35 36 15 46 Q4 48 8 40 L14 30 Q-5 25 2 9Z'],
    [-146,18,.04,1.18,'M0 6 Q0 0 6 0 H29 Q34 0 37 6 L77 68 L73 6 Q73 0 79 0 H102 Q108 0 108 6 L108 128 Q108 134 102 134 H80 Q74 134 70 127 L31 65 L35 128 Q35 134 29 134 H5 Q0 134 0 128 Z'],
    [-7,26,-.06,1.17,'M1 67 C1 -25 120 -26 120 66 C120 157 1 159 1 67Z M38 66 C38 115 81 114 81 66 C81 20 38 20 38 66Z'],
    [151,133,0,1,'M0 19 C-2 -9 44 -11 43 19 C44 49 0 49 0 19Z']
  ];
  for(let layer=0;layer<4;layer++)letters.forEach(([xx,yy,a,f,d],i)=>{
    let hot=i>=6; space(xx,yy+(layer===0?12:layer===2?6:0),f,a);
    fill(d,layer<2?ink:layer===2?(hot?'#b63552':'#cf9355'):grad(0,0,0,128,...(hot?['#ff8056','#ff564c']:['#ffffeb','#ffedbb'])),layer<2?ink:null,16);end()
  });
  fill('M-178 199 Q-61 177 107 198 Q117 204 97 204 Q-24 199 -167 212 Q-190 214 -178 199Z','#ff644b')
  fill('M-188 73 Q-258 45 -238 36 Q-224 29 -188 73 M-191 98 Q-261 110 -245 87 Q-237 82 -191 98 M-183 120 Q-220 159 -228 147 Q-232 133 -183 120',gold);
  spark(191,77,25,gold,.18);spark(214,100,11,butter);spark(-162,-155,17,gold);end()
}
function glass(t){
  const r=(.5+.5*sin(t*2.6))**6;
  space(-318,-1,1,-.16-.15*r);
  let shape='M-65 -163 Q-57 -184 0 -184 Q61 -184 65 -163 L50 -12 Q45 3 0 4 Q-44 3 -50 -13 Z';
  fill(shape,grad(-65,0,65,0,'#97d9f1b3','#95a5de66','#67a2d4bd'),'#132038',9);
  line(shape,'#c2efff',5);
  fill('M-54 -106 Q-46 -99 -15 -91 Q23 -86 52 -92 L44 -22 Q10 -4 -45 -21Z',grad(0,-110,0,-21,'#71eef3','#3396d5','#2560bd'));
  fill('M-54 -106 Q-36 -118 5 -109 Q38 -104 52 -92 Q9 -78 -54 -106','#acffff');
  line('M-52 -104 Q4 -83 50 -91 M-43 -24 Q0 -10 42 -23','#cffffd',4);
  for(let i=0;i<8;i++)oval(-30+(i*39)%65,-68+(i*13)%38,2+i%3,2+i%3,'#b3f4ff');
  line('M-64 -164 C-72 -139 72 -139 64 -164 M-42 -132 L-38 -80 M-37 -66 l1 9 M42 -40 L46 -89','#edffff',6);
  line('M-42 -13 Q-21 -6 13 -8','#cdfcff',4);
  spark(50,-149,17,'#fffbd6',.18);spark(-47,-85,9);end();
  space(-384,-162-r*18,1,-.5);
  fill('M-20 -12 C-32 -59 -4 -52 -8 -15 Q-14 1 -20 -12 M-39 -8 C-64 -35 -41 -43 -34 -12 Q-31 -3 -39 -8','#91f3ff','#d4ffff',3);end();
  space(-261,-193-r*9);line('M-20 -20 l-11 -23 M0 -15 l7 -39 M17 -10 l22 -21',gold,7);end()
}
function layout(w,h){
  const tall=w/h<.91, s=tall?Math.min(w/858,h/1240):Math.min(w/1320,h/766),x=tall?w*.5+30*s:w*.5+320*s,y=tall?h*.711:h*.5+192*s;
  const tx=tall?w*.5:w*.5-348*s, ty=tall?h*.220:h*.5-130*s;
  return {w,h,tall,x,y,s,tx,ty,ls:tall?Math.min(w/715,h/1640):s*.992}
}
function backdrop(ctx,l){
  init(ctx);let {w,h,x,y,s,tall,tx,ty,ls}=l,seed=9130;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  rect(0,0,w,h,grad(0,0,0,h,'#151433','#302650','#181331'));
  glow(tx,ty,ls*570,'#69408a63');
  space(x,y,s);
  const skyTop=tall?-660:-718;
  rect(-480,skyTop,1040,-skyTop,grad(0,skyTop,0,0,'#151838','#35377a','#8881ca','#da8fa6'));
  glow(-105,-319,390,'#72b4eb8c');
  for(let i=0;i<136;i++){let u=random()*1020-480,v=-random()*-skyTop;if(i%11===0)spark(u,v,5+random()*7,'#fdffdf');else oval(u,v,1.6,1.6,'#d6e2ffab')}
  let mx=tall? -306:-310,my=tall?-462:-465;glow(mx,my,156,'#fee48d40');space(mx,my,1,-.35);
  fill('M12 -56 A58 58 0 1 0 56 13 A51 51 0 0 1 12 -56','#fff2bc');end();
  spark(mx+40,my-38,12,gold);spark(mx+62,my-18,6,butter);
  // Distant roofs from the kitchen window.
  for(let j=0;j<3;j++){
    let u=-488;while(u<540){
      const bw=28+Math.floor(random()*71),bh=72+random()*110+(2-j)*60,co=['#5e5597','#3b3871','#252447'][j];
      rect(u,-bh,bw,bh,co);rect(u-2,-bh,bw+4,5,co);
      if(random()>.35){rect(u+12,-bh-17,15,19,co);rect(u+18,-bh-43,2,39,co);oval(u+19,-bh-43,1.8,1.8,'#ffc9b6')}
      for(let v=14;v<bh-5;v+=18)for(let a=7;a<bw-8;a+=13)if(random()>.49)rect(u+a,-bh+v,6,9,random()>.64?'#ffd280bf':'#ccd7fa42');u+=bw-1
    }
  }
  fill('M-97 -660 L-455 -73 L-455 0 L-335 0 L67 -660 M100 -660 L-303 0 L-275 0 L134 -660','#abdeff0a');
  for(let u of [-498,23,461]){rect(u,-764,28,800,'#191631');rect(u+27,-764,5,800,'#73659f');rect(u+6,-764,16,800,'#312b59')}
  rect(-485,-347,1005,23,'#211e46');rect(-485,-348,1005,5,'#76659e');rect(-485,-340,1005,6,'#3f3a6a');
  for(let d of [-1,1]){
    space(d*485,0,-d,0,1);
    fill('M-130 -792 H235 C176 -510 122 -403 41 -274 Q103 -142 119 92 H-153Z',grad(0,0,173,5,'#201934','#3e2758','#764578'),'#131126',8);
    fill('M-2 -275 Q77 -486 64 -762 H115 Q89 -426 -2 -275 M24 -276 Q117 -460 172 -762 L192 -762 Q131 -437 24 -276 M17 -236 Q47 -143 53 42 L81 42 Q65 -204 17 -236','#21173697');
    line('M40 -286 Q109 -365 174 -585 M41 -252 Q92 -133 106 -30','#9a5785',5);
    fill('M-42 -281 L50 -300 L46 -261 L-42 -242Z','#e5a25b','#251833',5);end()
  }
  if(tall)rect(-1800,-3600,3600,3165,grad(0,-760,0,-435,'#171532','#171532ce','#17153200'));
  else rect(-1350,-960,1010,1550,grad(-820,0,-340,0,'#221c42','#251d45fa','#251d4500'));
  rect(-680,-70,345,180,grad(0,-70,0,41,'#211b3c00','#211b3c'));
  // Oak counter and rounded lip.
  space(-354,0);rect(5,-10,1550,1200,grad(0,0,0,325,'#693544','#4e2a42','#18132d'));
  for(let i=28;i<1500;i+=280){rect(i,64,265,322,'#351e38');rect(i+6,69,254,311,'#744054');rect(i+10,72,247,308,'#502c43');rect(i+35,109,196,257,'#3b223b');rect(i+39,113,190,250,'#60334a');oval(i+227,89,10,10,'#291d35');oval(i+227,87,8,8,'#cb7856')}
  fill('M-2 6 L1550 6 V50 H0 Q-12 50 -12 38 V16Z',grad(0,6,0,54,'#bc5d46','#823849'),'#21142e',7);
  fill('M-8 13 L38 -46 H1550 V22 H0 Q-15 22 -8 13Z',grad(0,-50,0,24,'#b76961','#e8946b','#ffbe75'),'#251930',6);
  line('M0 16 H1550','#ffdb98',6);line('M6 38 H1550','#9e484c',4);
  for(let i=0;i<46;i++){let u=55+random()*885,v=-40+random()*46;oval(u,v,6+random()*48,1.2,i%2?'#fff2a96a':'#8c45414d')}
  end();end();
  if(tall)rect(0,y+22*s,w,h,grad(0,y+22*s,0,h,'#18132c00','#18132cda','#13122d'));
  for(let i=0;i<55;i++){let u=random()*(tall?w:w*.39),v=random()*(tall?h*.365:h);oval(u,v,1.5,1.5,'#e6c5ff56')}
  if(!tall){for(let i of [-1,1]){space(w*(i>0?1:0),h,-i*s,0,s);for(let j=0;j<7;j++){space(0,5,1,.03+j*.24);let k=100+random()*208;fill('M0 0 Q-58 -122 0 -'+k+' Q55 -108 0 0',j%2?'#14132f':'#100e26');end()}end()}}
  logo(tx,ty,ls);
  let tile=document.createElement('canvas');tile.width=tile.height=180;
  const tc=tile.getContext('2d'),noise=tc.createImageData(180,180);
  for(let i=0;i<noise.data.length;i+=4){noise.data[i]=noise.data[i+1]=noise.data[i+2]=random()<.5?255:0; noise.data[i+3]=random()*10}
  tc.putImageData(noise,0,0);rect(0,0,w,h,c.createPattern(tile,'repeat'));
}
// A 128 × 124 portrait. Both cats share the same facial drawing as on the cover.
function portrait(ctx,name,t=0){
  const panda=name==='Panda';
  c=ctx;space(64,65,.284);init(ctx);
  fill('M-92 74 Q-134 122 -113 164 Q-15 233 113 164 Q130 123 90 76Z',grad(0,77,0,201,'#070914','#27293b','#10111f'),ink,7);
  if(panda){
    fill('M-76 82 Q-82 118 -47 140 L-56 138 Q-45 160 -24 166 L-30 168 L4 188 Q43 165 58 148 L47 148 Q79 126 80 82Z',grad(0,118,0,174,'#999bb7','#e8e5ed','#fff9ea'));
  }else{
    fill('M-83 96 Q-79 129 -48 143 L-55 144 Q-19 171 13 162 L8 169 Q42 156 63 134 L51 137 Q68 121 76 95Z',grad(0,109,0,167,'#070814','#303145'))
  }
  space(0,0,1,(panda?.043:-.038)+.02*sin(t*1.5));
  head(t,Math.min(1,Math.abs((t+(panda?.6:1.4))%5-2.5)*13),.12*sin(t*.78),true,false,panda);
  end();end()
}
function cover(ctx,l,t,name='Kirby'){
  init(ctx);let {x,y,s,tx,ty,ls,tall}=l;
  space(x,y,s);hero(t,name==='Panda');glass(t);end();
  space(tx,ty,ls);[[238,-182,10],[272,-164,5],[-213,176,9],[-250,-167,7],[219,198,8]].forEach(([u,v,r],i)=>spark(u,v,r*(1+.32*sin(i+t*2.7)),i%2?butter:gold));end()
}
return {cat,layout,backdrop,cover,portrait}
})();
