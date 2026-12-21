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
function head(t,blink,look,large,upset=false){
  const fur=grad(-25,-194,40,113,'#2d2f59','#15152c','#090b1d','#100e23');
  const edge='M-142 -36 Q-166 -158 -154 -209 Q-149 -226 -132 -213 Q-90 -187 -45 -132 Q-21 -139 9 -134 L2 -147 Q23 -145 40 -131 L37 -143 Q56 -137 70 -121 Q122 -177 158 -181 Q171 -180 169 -155 Q166 -87 152 -28 Q167 4 162 29 L177 23 Q169 45 152 54 L164 53 Q147 78 113 90 C62 124 -66 122 -122 89 Q-154 78 -169 57 L-155 57 Q-175 46 -179 28 L-162 33 Q-167 -9 -142 -36 Z';
  fill(edge,fur,ink,7);
  line('M-149 -68 Q-161 -178 -152 -206 Q-148 -218 -139 -211 Q-99 -188 -51 -135 M-43 -129 Q-19 -136 17 -128 M46 -132 Q63 -122 66 -114 M73 -118 Q105 -155 149 -174 Q163 -180 163 -166 M162 -148 L157 -113','#5b6599',6);
  fill('M-138 -176 Q-131 -192 -76 -119 Q-111 -108 -130 -79 Z',grad(-136,-177,-107,-77,'#fe9391','#bc536e','#682e58'));
  fill('M97 -106 Q153 -165 150 -145 L140 -66 Q127 -88 97 -106',grad(145,-148,116,-77,'#ff9e8f','#d35e77','#743358'));
  fill('M-136 -94 l-2 -30 17 22 -4 -15 20 12 -20 32 Z M127 -85 l15 -24 -4 18 12 -9 -9 35Z', '#25213c');
  fill('M-159 4 Q-153 -60 -109 -86 L-124 -66 L-107 -72 Q-143 -40 -159 4M126 -55 Q149 -42 159 7 L142 -19 L149 -11 Z','#343353');
  // Curved cheek tufts and whiskers.
  for(let d of [-1,1]){
    space(0,0,d,0,1);
    if(large){for(let i=0;i<3;i++)fill('M'+(91+i*12)+' '+(39+10*i)+' q10 1 17 -3 q-4 11 -16 10Z','#26233d')}
    line('M112 43 Q158 30 207 34 M119 55 Q174 55 200 67 M109 68 Q147 74 170 91',large?'#b0a6c4':'#d2ccec',large?3:6);
    end()
  }
  for(let d of [-1,1]){
    let x=d*67+look*6-3;
    if(blink<=.07){line('M'+(x-33)+' 14 q31 27 65 -2','#ffd679',9);continue}
    space(x,5,1,.095*d,blink);
    if(upset){c.beginPath();c.moveTo(-64,-35+d*30);c.lineTo(64,-35-d*30);c.lineTo(64,80);c.lineTo(-64,80);c.clip()}
    oval(0,0,52,59,'#060619');oval(0,0,47,53,grad(0,-54,0,53,'#9bc960','#e4f58c','#ffdf59'));
    oval(look*10,2,large?29:25,46,'#0a0918');
    oval(-11+look*11,-21,12,15,'#fffdea',.35);oval(10+look*10,17,5,6,'#fff9e0');
    if(large)line('M-36 19 Q-32 33 -21 39','#fffab3',5);
    end()
  }
  space(-4+look*13,0);fill('M-13 42 Q0 37 13 42 Q16 46 2 55 Q-1 57 -5 54 Q-17 45 -13 42','#ff9599');
  line('M0 54 Q-4 72 -24 62 M0 54 Q10 73 30 57','#b2a1bc',large?4:6);
  if(large)fill('M17 65 L25 62 L22 74Z',butter);end()
}
function collar(x,y,s,a){
  space(x,y,s,a);fill('M-115 -25 Q-35 0 101 -22 L104 9 Q-32 35 -110 6Z','#e84649',ink,5);line('M-104 -18 Q-40 -1 86 -14','#ff8970',5);
  oval(-30,27,25,26,ink);oval(-30,27,21,22,'#d3832b');oval(-31,24,20,20,gold);oval(-39,15,6,4, '#fff6c1',-.68);line('M-51 28 q19 5 39 -3 M-29 29 l1 11','#8d412f',4);oval(-30,30,5,5,'#633243');end()
}
function hero(t){
  let breathe=sin(t*2.2),wave=sin(1.9*t),p= Math.pow(.5+.5*sin(t*2.6),6);
  oval(40,0,268,26,'#211126a6');oval(97,6,216,14,'#21112679');
  space(208,-47,1,.07*wave);
  let tail='M-24 5 C119 22 155 -88 131 -174 C117 -227 72 -222 81 -284 Q85 -308 '+(118+14*wave)+' -320';
  line(tail,ink,56);line(tail,'#393659',45);line(tail,'#131327',38);line('M137 -132 Q148 -99 128 -63','#555583',5);end();
  space(0,0,1,0,1+breathe*.012);
  fill('M-69 -40 C-110 -150 -73 -239 25 -259 C174 -283 248 -168 249 -69 L262 -83 L258 -53 Q304 11 222 10 L25 1Z',grad(195,-258,253,-24,'#41416d','#1a1a32','#0a0c21'),ink,8);
  line('M111 -246 Q225 -224 245 -82','#626499',5);
  fill('M159 -107 Q224 -172 251 -71 L255 -34 Q257 8 208 8 L131 8 Q115 -32 173 -42', '#17162e',ink,6);
  fill('M-16 -117 Q-38 -40 -5 -11 L92 0 Q81 -107 103 -172', '#0b0c1d');
  fill('M67 -122 C61 -95 65 -61 62 -47 Q8 -42 17 -7 Q20 12 63 11 L119 10 C151 10 141 -16 143 -79',grad(20,-53,115,-42,'#272444','#101126'),ink,7);
  line('M23 -21 Q37 -41 59 -35 M40 4 q-1 -14 7 -19 M65 6 Q63 -8 71 -13 M156 2 Q155 -13 166 -19 M184 3 Q181 -15 194 -20','#484062',5);
  collar(-25,-111,.83,-.13);
  space(-17,-113,1.19,-.045*wave,1);
  space(-21*p,0);
  fill('M-19 -46 C-39 -59 -93 -19 -151 -37 Q-191 -56 -204 -25 C-227 13 -188 38 -150 37 Q-63 52 -26 8',grad(-164,-46,-185,29,'#292844','#15142b','#111123'),ink,7);
  line('M-203 -20 Q-192 -43 -162 -34 M-207 5 q9 2 15 11 M-192 24 q8 1 12 9','#504862',5);end();end();
  space(-59-4*p,-235+4*breathe+5*p,1,-.10-.045*wave);
  head(t,Math.min(1,Math.abs((t+2.7)%4.3-2.15)*12),-1,true);end();end()
}
function cat(ctx,p,t){
  init(ctx);space(p.x,p.y,p.dir,0,1);
  let run=Math.min(1,Math.abs(p.vx)/200),r=p.phase, swing=sin(r),air=!p.on,sl=p.nap,b=sin(3*t),paw=sin(PI*p.paw);
  if(sl){
    let z=sin(3*t);oval(-6,-13,39,18+z,'#111127');line('M-29 -11 Q-58 -2 -21 -2 L12 -2','#2a2543',9);
    space(15,-15+z,.135,-.12);head(t,0,.4,false);end();oval(31,-3,10,4,'#17172d');end();return
  }
  space(0,0,1,0,1-(p.squish||0)*.17);
  let lift=air?-7:run*Math.abs(swing)*-4;
  space(-24,-23+lift,1,run*-.75+(air?-.75:.15*sin(t*2)));
  let tail='M5 8 C-24 5 -33 -16 -25 -30 Q-15 -49 '+(-34+6*sin(4*t))+' -47';
  line(tail,'#38324d',12);line(tail,'#101024',9);end();
  space(0,lift);
  for(let i=0;i<4;i++){
    const d=i%2?1:-1,v=i<2?-1:1;
    let x=d*21,y=-22,foot=x+run*swing*v*d*13+(air?d*8:0),h=-6-lift+Math.min(0,cos(r)*v*d)*11*run-(air?10:0);
    if(i===2){oval(0,-23,35,20,ink);oval(-1,-24,33,17,grad(0,-48,0,-14,'#323050','#101022'))}
    if(i===3){foot+=paw*45;h-=26*paw}
    let path='M'+x+' '+y+' Q'+(x-6)+' -13 '+foot+' '+h+' l6 0';
    line(path,ink,13);line(path,i<2?'#0e0920':'#1a1931',10)
  }
  collar(19,-27,.175,.16);
  space(22+paw*4,-47+1.1*b+run*3,.166,.08*run+sin(t*3)*.035+paw*.13);
  head(t,Math.min(1,Math.abs((t+.8)%3.9-1.95)*13),.62,false,run>.88||paw>.2);end();end();end();end()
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
function cover(ctx,l,t){
  init(ctx);let {x,y,s,tx,ty,ls,tall}=l;
  space(x,y,s);hero(t);glass(t);end();
  space(tx,ty,ls);[[238,-182,10],[272,-164,5],[-213,176,9],[-250,-167,7],[219,198,8]].forEach(([u,v,r],i)=>spark(u,v,r*(1+.32*sin(i+t*2.7)),i%2?butter:gold));end()
}
return {cat,layout,backdrop,cover}
})();
