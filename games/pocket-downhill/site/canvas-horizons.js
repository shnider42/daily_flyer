// Lightweight panoramas. Only paint during horizon cache creation. The top
// 500 units hold the sky. The lower part is visible from steep pitches.
const {sin,cos,PI,min,max,abs}=Math;
export function beyondSky(c,id,w,h,S,L,R){
  const k=S/500;
  c.save();
  c.scale(k,k);
  try{
    const scene={dam,bazaar,glow:abyss,orchard,storm}[id];
    scene(createBrush(c,w/k,h/k,L/k-2,R/k+2));
  }finally{c.restore()}
}

function createBrush(c,W,H,L,R){
  let seed=872362;
  const r=(a=0,b=1)=>a+(b-a)*((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pick=list=>list[Math.floor(r(0,list.length))];
  const grad=(y,b,...colors)=>{
    const g=c.createLinearGradient(0,y,0,b);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
    return g;
  };
  const rect=(color,x,y,w,h)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
  const wash=(top,bottom,...colors)=>rect(grad(top,bottom,...colors),L,top,R-L,bottom-top);
  function oval(color,x,y,a,b=a,rot=0){
    c.beginPath(); c.ellipse(x,y,a,b,rot,0,2*PI);
    c.fillStyle=color;c.fill();
  }
  function path(color,d){
    c.fillStyle=color;c.fill(new Path2D(d));
  }
  function halo(x,y,rad,color){
    const g=c.createRadialGradient(x,y,0,x,y,rad);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
    rect(g,x-rad,y-rad,rad*2,rad*2);
  }
  function line(color,width,...xy){
    outline(xy);
    c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  function poly(color,...xy){
    outline(xy);c.closePath();
    c.fillStyle=color;c.fill();
  }
  function outline(xy){
    c.beginPath();c.moveTo(xy[0],xy[1]);
    for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);
  }
  function local(x,y,scale,f,rot=0){
    c.save();c.translate(x,y);if(rot)c.rotate(rot);
    c.scale(scale,scale);f();c.restore();
  }
  function stars(n,color,b){
    for(let i=0;i<n;i++){
      const x=r(L,R),y=r(0,b);
      if(i%19)oval(color,x,y,r(.38,1.65));
      else local(x,y,r(.6,1.15),()=>poly(color,-6,0,-1,-1,0,-9,1,-1,6,0,1,1,0,9,-1,1));
    }
  }
  function clouds(n,color,top,bottom){
    for(let i=0;i<n;i++){
      const x=r(L,R),y=r(top,bottom),scale=r(.33,1.3);
      local(x,y,scale,()=>{
        poly(color,-144,0,-77,-5,-36,-19,-18,-13,8,-29,31,-23,50,-10,140,0);
        rect(color,-65,4,r(40,144),3);
      });
    }
  }
  function hills(y,depth,swing,color){
    const heights=[];
    for(let x=L;x<R+29;x+=28)heights.push(x,y+swing*sin(x*.009+y)+r(-depth,depth));
    poly(color,...heights,R+29,H,L,H);
  }
  return {c,W,H,L,R,r,pick,grad,rect,wash,oval,path,halo,line,poly,local,stars,clouds,hills};
}

// The dam's parapet and gates share one bowed crest. Narrower buttresses
// at the centre and a spray pool just below give a sense of the wall's scale.
function dam(b){
  const {W,H,L,R,r,grad,rect,wash,oval,halo,line,poly,local,clouds,hills}=b;
  halo(.68*W,275,258,'#b0fcffb2');
  clouds(32,'#dbf5ff90',65,220);
  for(let j=0;j<3;j++){
    const bright=['#c4eefb','#89cbed','#5b98ca'][j];
    const dark=['#90c6e2','#659ed6','#375a94'][j];
    for(let x=L-150;x<R+230;x+=r(130,278)){
      const y=r(74,226)+j*66,base=505+j*42;
      const w=r(130,328);
      poly(bright,x-w,base,x-.61*w,y+120,x-.49*w,y+138,x-.15*w,y+40,x,y,x+.43*w,y+94,x+.56*w,y+79,x+w,base);
      poly(dark,x,y,x-.03*w,y+103,x+.1*w,y+102,x-.35*w,base,x+w,base,x+.56*w,y+79,x+.43*w,y+94);
      poly('#f0fcff',x-.44*w,y+117,x-.16*w,y+41,x,y,x+.43*w,y+94,x+.23*w,y+74,x+.35*w,y+120,x+.07*w,y+61,x-.22*w,y+139,x-.15*w,y+75);
      poly('#bdeaff',x,y,x+.43*w,y+94,x+.22*w,y+68,x+.35*w,y+120,x+.07*w,y+61,x-.08*w,y+72);
      for(let i=0;i<5;i++){
        const u=r(0,.43)*w,dy=r(120,178);
        poly('#345b8d45',x+u,y+dy,x+u+9,y+dy+25,x+u+w*.13,base,x+u-28,base);
      }
    }
  }
  hills(392,31,38,'#4573a2');
  // Turquoise alpine reservoir, then a second lake below the spillway.
  wash(407,H,'#71e2e2','#298db3','#21719c','#21719c');
  for(let i=0;i<240;i++)rect('#efffff85',r(L,R),r(409,467),r(12,101),1.7);
  const cx=.51*W,width=min(W*.65,965),u=min(1,width/715);
  for(const d of [-1,1]){
    const end=cx+(width-27)*d;
    for(let j=0;j<4;j++){
      const x=end+d*(r(-105,30)+j*53),y=r(223,342)+j*55;
      const face=['#497899','#385e88','#243e65','#203d55'][j];
      const light=['#7aa8c6','#547daa','#39638a','#2b5872'][j];
      const outer=d>0?R:L;
      poly(face,x,y+214,x+d*82,y+33,x+d*121,y+41,x+d*141,y,outer,y+20,outer,H,x-d*54,H);
      poly(light,x-d*54,H,x,y+214,x+d*82,y+33,x+d*35,y+225,x+d*67,y+202,x+d*83,H);
      for(let i=0;i<22;i++){
        const a=r(90,332),t=y+24-a*.09,h=r(13,48);
        poly(face,x+d*(a-8),t+13,x+d*a,t-h,x+d*(a+9),t+14);
      }
    }
  }
  const crest=x=>437-105*(x/width)**2;
  const count=Math.ceil(width/73),span=2*width/count;
  const face=grad(360,714,'#d4e5eb','#9eb4cc','#4f7b99');
  for(let i=0;i<count;i++){
    const a=-width+span*i,B=a+span,y=crest(a),z=crest(B);
    poly(face,cx+a-1,y,cx+B+1,z,cx+B*.82+1,713,cx+a*.82-1,713);
    poly('#42577870',cx+a,y,cx+a+6,y,cx+a*.82+8,713,cx+a*.82,713);
    line('#314461',15,cx+a-1,y-6,cx+B+1,z-6);
    line('#e9f3eb',5,cx+a-1,y-13,cx+B+1,z-13);
    line('#d94934',3,cx+a-1,y-20,cx+B+1,z-20);
    for(let j=0;j<5;j++)rect('#293753',cx+a+span*j/5,crest(a+span*j/5)-22,2,13);
    if(i%3===1||count<7&&i%2===0){
      const x=cx+(a+B)/2,top=crest(x-cx)-1;
      rect('#1a3654',x-span*.43,top,span*.86,46);
      rect('#d8442c',x-span*.46,top-48,span*.92,37);
      rect('#862c34',x-span*.41,top-43,span*.82,21);
      for(let j=0;j<6;j++)rect('#f48c37',x-span*.39+j*.14*span,top-42,span*.034,21);
      const foot=x-(x-cx)*.18;
      poly(grad(top,706,'#d1ffff','#76c7fb','#c4fcff'),x-span*.34,top+17,x+span*.34,top+17,foot+span*.61,710,foot-span*.61,710);
      for(let j=0;j<24;j++){
        const off=r(-.32,.32)*span,dy=r(35,225);
        line('#f5ffffa8',r(1,6),x+off,top+18,x+off+(foot-x)*dy/(714-top),top+dy);
        oval(j%2?'#fbffffba':'#b9fdffb0',foot+r(-.79,.79)*span,r(665,722),r(10,40),r(8,37));
      }
      halo(foot,670,139,'#e6ffffa8');
    }
  }
  for(const d of [-1,1]){
    const dx=width*(d===1?.58:.78)*d;
    local(cx+dx,crest(dx)-12,u,()=>{
      const red='#d5231a',rust='#952833';
      for(let i=0;i<8;i++){
        const y=-i*21;
        line(red,3,-9,y,10,y-21,-10,y-21,9,y);
      }
      for(const x of [-12,10])rect(rust,x,-168,5,168);
      rect(rust,-71,-155,232,11);
      rect('#ff5f2a',-71,-161,232,6);
      for(let i=0;i<14;i++)line(red,3,-70+i*16,-145,-62+i*16,-161,-54+i*16,-145);
      line('#263857',2,-59,-163,1,-199,143,-163);
      line(red,6,-10,-160,0,-199,9,-160);
      rect('#e33916',-60,-144,34,20);
      rect('#ffae4d',8,-148,27,28);
      rect('#164774',15,-145,20,14);
      rect('#334762',134,-146,2,88);rect('#f6401b',128,-61,14,9);
    });
  }
  for(let i=0;i<450;i++){
    const y=r(703,H),x=r(L,R);
    rect('#a2efff66',x,y,r(6,95),r(1,3));
  }
}

function bazaar(b){
  const {c,W,H,L,R,r,pick,grad,rect,wash,oval,path,halo,line,poly,local,stars,clouds,hills}=b;
  wash(0,540,'#261748','#832576','#ef5480','#ffd379');
  wash(530,H,'#ffca65','#862e54','#6c2747');
  stars(200,'#ffd98fb5',292);
  clouds(32,'#ff895b48',260,390);
  const moonX=W*.62,moonY=201;
  halo(moonX,moonY,194,'#ff852990');
  local(moonX,moonY,1,()=>{
    path('#ffdb75','M23 -65 A69 69 0 1 0 67 16 A58 58 0 0 1 23 -65');
    path('#fff5ad','M27 -65 A68 68 0 1 0 67 18 A63 63 0 0 1 27 -65');
    poly('#fffacd',27,-29,30,-15,39,-13,30,-10,27,1,24,-10,14,-13,24,-15);
  },-.13);
  for(let i=0;i<8;i++){
    local(moonX+r(-217,118),r(250,329),r(.42,1),()=>{
      path('#4a214c','M-20 -6 Q-8 -7 0 -1 Q9 -10 20 -7 Q7 -5 0 4 Q-9 -3 -20 -6');
    },r(-.4,.4));
  }
  hills(345,25,22,'#c2556c');
  hills(384,19,25,'#a44165');
  function crown(y){
    line('#673045',3,0,y,0,y-55);
    for(let j=0;j<3;j++){
      oval('#ffc44b',0,y-j*12-9,7-1.5*j);
      oval('#fffbc0',-2,y-j*12-11,2);
    }
  }
  function dome(color){
    rect('#86304b',-83,0,166,275);
    rect('#f4a254',-81,0,161,14);
    path(grad(-90,0,color[0],color[1]),'M-76 1 C-93 -51 -39 -70 0 -103 C34 -77 93 -55 76 1Z');
    path(color[2],'M-69 0 C-86 -52 -22 -73 0 -103 C-28 -69 -57 -55 -55 0Z');
    path('#48194962','M25 0 Q62 -42 0 -103 C34 -77 93 -55 76 0Z');
    rect('#faca71',-84,-7,168,7);
    for(let i=-3;i<=3;i++){
      oval('#ffe96e',i*21,30,6.8,10);
      rect('#ffe96e',i*21-6.8,30,13.6,14);
    }
    crown(-99);
  }
  const emerald=['#70e5d9','#164269','#71fff5'],gold=['#ffcc53','#bd4855','#ffe684'];
  function minaret(){
    const main=grad(-180,95,'#ffac54','#c75850','#73345b');
    rect('#693154',-39,-182,83,389);
    rect(main,-40,-182,64,382);
    rect('#943457',-35,-175,54,94);
    for(let i=0;i<5;i++){
      for(let j=0;j<3;j++){
        const x=j*15-22,y=-162+i*17;
        poly(i%2?'#f2904f':'#f4b45a',x-6,y,x,y-8,x+6,y,x,y+8);
      }
    }
    for(let i=0;i<2;i++){
      const x=i*26-20;
      oval('#602051',x,-52,9,14);rect('#602051',x-9,-52,18,45);
      oval('#ffdd6c',x,-49,6,12);rect('#ffdd6c',x-6,-49,12,35);
      halo(x,-39,43,'#ffb836a6');
    }
    for(const y of [-188,-183,-81,5])rect(y===-183?'#315065':'#fecc74',-44,y,91,6);
    for(let i=0;i<6;i++)rect('#ffd282',-41+i*14,-200,9,14);
    rect('#8d4250',-22,-254,45,56);
    rect('#d56243',-22,-254,32,56);
    rect('#ffe786',-9,-243,14,26);
    poly('#228980',-28,-253,0,-289,28,-253);
    poly('#154d61',0,-289,28,-253,7,-253);
    crown(-282);
  }
  for(let i=0;i<3;i++){
    const base=411+i*51;
    for(let x=L-85;x<R;x+=r(25,65)){
      const y=base+r(-55,3),w=r(44,86);
      rect(['#a74462','#93335d','#77315c'][i],x,y,w,H-y);
      if(r()<.27)oval('#963e68',x+w/2,y,w*.4,w*.48);
      if(r()<.22){
        rect('#86345a',x+10,y-53,12,57);
        poly('#853653',x+6,y-51,x+15,y-76,x+27,y-51);
      }
      for(let j=1;j<5;j++)rect(r()<.5?'#ffbc76':'#d38675',x+j*.17*w,y+14,3,6);
    }
  }
  for(const [x,y,u] of [[-.18,365,.72],[.14,445,.99],[.33,401,.52],[.8,438,.89],[1.03,408,.54],[1.24,446,.87]]){
    local(x*W,y,u,minaret);
  }
  for(const [x,y,u] of [[-.29,468,.8],[.235,445,.89],[.52,395,.49],[.68,431,.82],[.96,396,.46],[1.12,456,1.06]]){
    local(x*W,y,u,()=>dome(x>.6?emerald:gold));
  }
  for(let layer=0;layer<4;layer++){
    const t=layer*.1;
    for(let x=L-180;x<R;x+=r(42,130)){
      const y=512+layer*116-r(0,88)-abs(sin(x*.016))*22;
      const w=r(92,164),h=max(120,H-y);
      const base=pick([['#cf5351','#df7150','#ee9654'],['#b23e54','#c55545','#b7445a'],['#86335a','#9b344d'],['#6c2747','#672c51']][layer]);
      rect(base,x,y,w,h);
      rect('#3e164b64',x+w*.7,y,w*.3,h);
      rect('#f49a54',x-4,y-6,w+8,8);
      if(r()<.64){
        for(let j=x;j<x+w-10;j+=19)rect(base,j,y-13,13,9);
      }
      for(let j=0;j<4;j++){
        for(let a=0;a<2;a++){
          const lit=r()>.3,Y=y+23+a*37,X=x+w*.14+j*w*.205;
          const color=lit?'#ffd56b':'#451845';
          oval(color,X,Y,4.5,7);rect(color,X-4.5,Y,9,12);
          if(lit&&j===2)halo(X,Y+4,23+t*42,'#ff9d3eca');
        }
      }
    }
  }
}

function abyss(b){
  const {c,W,H,L,R,r,grad,rect,wash,oval,path,halo,line,poly,local,stars,hills}=b;
  wash(0,882,'#3beacc','#087fb2','#063572','#051c4d','#040f32');
  if(H>880)rect('#040f32',L,879,R-L,H);
  // Light shafts underneath the broken surface.
  const source=.78*W;
  for(let i=0;i<54;i++){
    const x=r(L,R),width=r(3,80),end=x+(x-source)*.91-188;
    poly(grad(0,756,'#b9ffff4c','#d1ffff11','#79ffff00'),x,0,x+width,0,end+width*2.7,781,end,781);
  }
  halo(.63*W,62,251,'#82fffac4');
  for(let i=0;i<280;i++){
    const x=r(L,R),y=r(0,175),s=r(15,122)*(1-y/200);
    poly(i%2?'#84fbf84f':'#e6ffff48',x-s,y,x-s*.43,y-s*.06,x+s*.21,y+s*.03,x+s,y,x+s*.5,y+s*.076);
  }
  stars(272,'#adffffad',624);
  function whale(){
    // The bright edge on the tail leads into the dark back and pleated belly.
    path('#03305e','M165 -28 Q217 -25 261 -70 Q243 -91 227 -99 Q261 -105 273 -78 Q301 -83 327 -73 Q297 -69 269 -58 Q232 -8 171 -4Z');
    path('#368fb6','M210 -21 Q252 -35 267 -72 Q295 -79 327 -73 Q297 -69 269 -58 Q232 -8 199 -9Z');
    path('#0a3766','M-227 -12 C-155 -91 -70 -87 36 -62 L61 -85 L79 -54 Q136 -35 207 -31 Q223 -18 206 -12 C111 3 46 77 -93 65 C-172 56 -205 34 -232 9 Z');
    path(grad(-88,43,'#10b5bd','#125884','#0e2e63'),'M-227 -12 C-170 -79 -80 -93 36 -62 L61 -85 L78 -55 Q131 -40 178 -33 Q77 -42 1 -6 Q-148 -45 -227 -12Z');
    path('#2f7f9b','M-223 2 C-96 34 -11 37 122 13 Q62 61 -60 66 C-166 59 -209 34 -228 12Z');
    path('#5fa7bb','M-230 2 Q-101 40 -24 33 Q-100 58 -174 39 Q-216 27 -230 2');
    for(let i=0;i<6;i++){
      c.strokeStyle='#092b5b96';c.lineWidth=2.1;c.beginPath();
      c.moveTo(-220+6*i,7+i*4);
      c.quadraticCurveTo(-142,46+i*6,39-i*20,25+i*8);
      c.stroke();
    }
    path('#051c41','M-227 -8 Q-184 -20 -116 4 Q-170 -1 -227 6Z');
    path('#166396','M-30 -8 C30 -12 36 106 145 110 Q106 146 26 87 C-12 53 -49 29 -30 -8Z');
    path('#071d48','M-41 7 C-15 28 71 136 145 110 Q111 145 26 87 Q-31 44 -41 7Z');
    path('#58f2ee','M-227 -12 Q-169 -94 -48 -77 Q-170 -83 -227 -12 M-30 -8 C30 -12 36 106 145 110 Q80 116 37 54 Q-2 -6 -30 -8');
    for(let j=0;j<58;j++){
      const x=r(-164,129),y=-29+sin(x*.034)*10+r(-11,10);
      oval(j%3?'#25b7cd':'#83faff',x,y,r(1.2,3.5),1.4);
    }
    oval('#073560',-116,1,12,7);oval('#87ffff',-115,1,5,4);halo(-115,0,23,'#18ffff89');
  }
  function jelly(){
    halo(0,-20,202,'#dd59ff69');
    for(let j=0;j<9;j++){
      const x=r(-57,46),len=r(156,319);
      c.beginPath();c.moveTo(x,0);
      c.bezierCurveTo(x-44,len*.4,x+52,len*.41,x,len*.72);
      c.quadraticCurveTo(x-21,len*.94,x+3,len);
      c.strokeStyle=j%2?'#fa94ffc2':'#aca1ffad';c.lineWidth=r(2,8);c.stroke();
    }
    path(grad(-88,9,'#fff1ff','#ef83ff','#9a38e592'),'M-96 0 C-96 -119 95 -119 96 0 Q68 33 49 12 Q17 39 -2 19 Q-32 39 -53 13 Q-78 29 -96 0Z');
    for(let i=-2;i<=2;i++){
      c.beginPath();c.moveTo(0,-87);
      c.quadraticCurveTo(i*41,-63,i*37,13);c.lineWidth=4;c.strokeStyle='#fff6fa83';c.stroke();
    }
    oval('#ffffffbd',-38,-57,22,9,-.5);
    for(let j=0;j<22;j++)oval('#fff2ff',r(-80,77),r(-17,9),r(1,4));
  }
  for(const [x,y,size] of [[-.19,350,.32],[.17,225,.43],[.31,369,.22],[.87,146,.21],[.91,454,.51],[1.21,245,.48]])local(W*x,y,size,jelly,.19);
  local(.622*W,302,min(1.21,W*.00119),whale,-.116);
  for(let i=0;i<13;i++){
    const x=r(L,R),y=r(339,662);
    for(let j=0;j<18;j++){
      local(x+r(-110,110),y+r(-40,40),r(.18,.85),()=>{
        poly('#031545b9',-12,0,0,-5,9,-.5,15,-5,15,5,10,1,0,5);
      },-.22);
    }
  }
  hills(619,41,62,'#07316a');hills(684,41,53,'#07295a');
  function ruin(){
    const col=grad(-214,98,'#135580','#041939');
    poly(col,-134,-185,0,-241,134,-185,134,-169,-134,-169);
    poly('#063259',-111,-191,0,-232,111,-191);
    for(let j=-3;j<=3;j++){
      const x=j*38;
      rect(col,x-12,-180,24,196);
      rect('#38a5b193',x-12,-180,4,196);
      rect('#106689',x-15,-164,30,8);
    }
    rect('#031d4f',-142,-4,284,28);
  }
  for(const [x,y,size] of [[.12,701,.88],[.71,655,.65],[1.21,641,1.08],[-.25,622,.64]])local(W*x,y,size,ruin,x>.6?-.06:.12);
  hills(713,65,51,grad(645,963,'#031a3f','#02183a'));
  for(let i=0;i<66;i++){
    const x=r(L,R),y=r(675,933),len=r(25,128);
    for(let j=0;j<5;j++)poly('#095a72',x-4,y,x+r(-.64,.64)*len,y-len*r(.31,1.42),x+8,y);
    halo(x,y,50,'#00ffe958');oval('#6afff7',x,y,3);
  }
}
function orchard(b){
  const {c,W,H,L,R,r,pick,grad,rect,wash,oval,path,halo,line,poly,local,clouds,hills}=b;
  wash(0,533,'#8872ce','#f38286','#ffbf88','#fff1b2');
  halo(W*.42,302,292,'#ffdc63');oval('#fff5c0',W*.42,302,92);
  clouds(23,'#fff1ca7a',133,388);
  hills(387,17,49,'#ed9c83');hills(444,26,24,'#ce7283');
  const colors=[
    ['#db223d','#ff8735','#ffe479','#781849'],
    ['#007291','#41cec1','#ffe398','#113555'],
    ['#553789','#fe5798','#ffcb37','#3e1b59'],
    ['#d54824','#ffdd70','#ffeade','#852531']
  ];
  function balloon(palette){
    // Painted gores around the envelope, interrupted by a patterned band.
    const [base,alt,trim,shadow]=palette;
    for(let j=-1;j<=1;j+=2)line('#573031',2,j*22,110,j*11,149);
    rect('#612c3c',-11,143,22,19);
    rect('#feab49',-13,141,26,6);
    const shape=new Path2D('M-21 112 C-25 80 -94 43 -95 -26 C-95 -133 94 -141 95 -25 C96 30 23 84 21 112Z');
    c.save();c.clip(shape);rect(base,-111,-126,223,244);
    for(let i=-4;i<4;i+=2){
      const a=i*25,b=a+25;
      c.beginPath();c.moveTo(a*.32,-125);
      c.bezierCurveTo(a*1.42,-88,a*1.29,9,a*.16,120);
      c.lineTo(b*.16,120);c.bezierCurveTo(b*1.29,9,b*1.42,-88,b*.32,-125);
      c.fillStyle=alt;c.fill();
    }
    for(let i=-3;i<=3;i++){
      const x=i*32,y=-27-x*x*.0016;
      poly(trim,x-16,y-4,x,y+1,x+16,y-4,x+16,y+27,x,y+42,x-16,y+27);
      poly(base,x-13,y+10,x,y+6,x+13,y+10,x,y+32);
      poly(trim,x-5,y+13,x,y+9,x+5,y+13,x,y+22);
    }
    line(trim,7,-73,39,0,56,73,39);
    line(shadow,9,-41,84,0,89,41,84);
    const tint=c.createLinearGradient(-99,0,99,0);
    tint.addColorStop(0,'#ffc457be');tint.addColorStop(.27,'#ffefa144');
    tint.addColorStop(.49,'#ffd5d000');tint.addColorStop(1,shadow+'db');
    rect(tint,-120,-130,240,244);
    c.restore();
    rect(shadow,-22,108,44,7);halo(0,123,34,'#ffab2f99');
    poly('#ffdf58',-5,131,0,115,5,131);
  }
  for(let i=0;i<31;i++){
    const x=r(L,R),y=r(137,392),s=r(.042,.19);
    if(y<341&&abs(x/W-.68)<.17)continue;
    local(x,y,s,()=>balloon(pick(colors)));
  }
  for(const [x,y,u,i] of [[-.23,231,.83,1],[.11,235,.37,3],[.255,311,.32,1],[.545,337,.195,2],[.687,224,.853,0],[.929,330,.284,2],[1.19,199,.685,3]]){
    local(W*x,y,u,()=>balloon(colors[i]),(x-.7)*.09);
  }
  function chimney(highlight,body,shade){
    poly(body,-53,4,-17,-97,-13,-149,16,-150,24,-92,31,-52,67,10);
    poly(highlight,-55,4,-22,-105,-14,-150,3,-151,-3,-94,-23,-15);
    poly(shade,8,-132,17,-148,25,-93,32,-52,68,10,11,10,18,-42);
    poly(shade,-26,-137,-27,-147,-9,-172,11,-171,27,-143,25,-133,-5,-127);
    poly(body,-26,-137,-27,-147,-9,-172,11,-171,-2,-151,-6,-135);
    for(let j=1;j<=3;j++){
      const x=j*7-14,y=-96+j*16;
      oval('#532948',x,y,3.6,5.6);rect('#532948',x-3.6,y,7.2,8.3);
    }
  }
  for(let j=0;j<3;j++){
    for(let x=L-78;x<R+130;x+=r(33,107)){
      const side=min(1,abs(x/W-.51)*4.3);
      local(x,551+j*53+r(-12,30),r(.28,.71)+side*r(.05,.55),()=>chimney(...[
        ['#ffc47f','#ef966b','#c17072'],['#ffba79','#e2825c','#a95269'],['#f6a967','#c65e50','#843e55']][j]));
    }
    hills(536+j*59,24,14,['#d37665','#ad5e59','#965345'][j]);
  }
  // Alternating rows of ochre field, sage leaves and long morning shadows.
  for(let j=0;j<8;j++){
    const stripe=(dy)=>{
      const xy=[];
      for(let x=L;x<R+32;x+=26)xy.push(x,597+dy+j*71+63*cos(x*.005+j*.6)+19*sin(x*.013+j*.2));
      return xy;
    };
    const fill=(dy,tint)=>poly(tint,...stripe(dy),R+32,H,L,H);
    fill(0,j%2?'#aab358':'#ffd275');fill(9,j%2?'#6d863e':'#dfa649');
    fill(24,'#8c5940');fill(46,grad(692,1072,'#854255','#9c6c4e'));
    for(let x=L;x<R;x+=r(39,93)){
      const y=602+j*71+63*cos(x*.005+j*.6)+19*sin(x*.013+j*.2);
      rect('#733a38',x-2,y-12,5,14);oval('#4a6042',x,y-26,8,23);oval('#829439',x-4,y-27,5,20);
    }
  }
}

function storm(b){
  const {c,W,H,L,R,r,grad,rect,wash,oval,halo,line,poly,local,hills}=b;
  wash(0,555,'#251b59','#523970','#97528e','#ffad76','#cda3be');
  halo(W*.5,414,286,'#ffdaa281');
  // Shelf clouds with light leaking around the bottom edge.
  for(let j=0;j<3;j++){
    const y=244-j*68;
    const tones=[
      ['#e89091','#9b6692','#774b8a'],['#a4639c','#573878','#422664'],['#784490','#3c2564','#211947']
    ][j];
    for(let x=L-204;x<R+237;x+=r(67,147)){
      const u=r(113,221),h=r(47,112),t=y+r(-37,23)+48*cos(x*.007);
      oval(tones[0],x-10,t+6,u,h);oval(tones[1],x,t,u,h);oval(tones[2],x+19,t-22,u,h);
    }
    rect(tones[2],L,0,R-L,max(0,y-66));
  }
  const shaft=grad(160,506,'#64427a8f','#6b498c36','#78489c00');
  for(let i=0;i<39;i++){
    const x=r(L,R),w=r(25,180);
    poly(shaft,x,140,x+w,140,x+w-170,553,x-170,553);
  }
  function lightning(){
    halo(-2,0,235,'#7a6affc7');halo(-37,114,167,'#b06eff75');
    const main=[0,-7,-24,51,-12,58,-55,117,-13,101,-49,181,-30,175,-96,310,-65,258,-81,300,-99,323];
    line('#b399ff34',19,...main);line('#dcc2ff94',9,...main);line('#fffcff',3.9,...main);
    for(const fork of [[-12,58,27,79,42,106,76,121,95,151],[-55,117,-112,156,-121,183,-146,195],[-49,181,-63,197,-99,202,-131,246]]){
      line('#f3dbff6d',5,...fork);line('#f9f4ff',1.6,...fork);
    }
    halo(-13,59,94,'#dccaff69');
  }
  for(const [x,y,scale] of [[-.21,167,.91],[.217,138,.71],[.687,118,1.21],[1.12,174,.86]])local(x*W,y,scale,lightning);
  for(let j=0;j<3;j++){
    const a=['#af8cc0','#6d6198','#433e71'][j],b=['#7a5d99','#554273','#2b294e'][j],f=['#fff2ea','#fad9e9','#cec4e0'][j];
    for(let x=L-237;x<R+311;x+=r(83,201)){
      const y=334+j*41+r(-94,65),w=r(114,198),B=543+j*51;
      poly(a,x-w,B,x-.52*w,y+77,x-.38*w,y+85,x-7,y+12,x,y,x+29,y+52,x+.43*w,y+106,x+w,B);
      poly(b,x-w,B,x-.52*w,y+77,x-.38*w,y+85,x,y,x+9,y+118,x-29,y+87,x-7,y+139,x+.1*w,B);
      poly(f,x-8,y+11,x,y,x+34,y+51,x+77,y+122,x+33,y+82,x+29,y+96,x+8,y+58,x+9,y+101,x-15,y+38,x-57,y+110);
      poly('#ffc48c',x-.52*w,y+77,x-w,B,x-.38*w,y+105);
      line('#d3cdfb8f',3,x+28,y+98,x+39,y+143,x+58,y+178);
    }
    hills(497+j*60,21,29,['#736eaa','#535484','#3a3e73'][j]);
  }
  function turbine(){
    // Cover the deepest dip in the ridge, even at the smallest scale.
    poly('#444469',-15,440,-5,0,6,0,15,440);
    poly('#c8bfcf',-15,440,-5,0,-2,0,-4,440);
    for(let i=0;i<3;i++){
      local(0,0,1,()=>{
        poly('#ddd5ea',-5,0,-13,-58,0,-178,3,-66,4,0);
        poly('#969aca',-5,0,-13,-58,0,-178,-3,-43);
        poly('#dd3956',-3,-154,0,-178,.8,-154);
      },i*PI*2/3+1.7);
    }
    oval('#d7dee6',0,0,11);oval('#7f7495',0,0,6);
    halo(3,-12,29,'#ff334387');oval('#ff4c24',3,-12,3);
  }
  for(const [x,y,k] of [[-.192,326,.92],[.087,324,1.15],[.289,456,.44],[.422,451,.46],[.776,376,.81],[.94,427,.68],[1.183,369,.99]]){
    local(W*x,y,k,turbine);
  }
  hills(560,25,55,'#373261');hills(602,32,39,'#262445');hills(721,41,45,'#251c40');
  for(let j=0;j<575;j++){
    const x=r(L,R),y=r(219,761);
    line('#d3eaff37',1,x,y,x-7,y+13);
  }
}
