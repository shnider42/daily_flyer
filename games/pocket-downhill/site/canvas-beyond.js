// All distances are metres measured along or across the route. Strip spacing
// increases with distance, so align major landmarks to multiples of eight.
const {cos,sin,PI,floor,abs,min,max}=Math;
const noise=n=>{const f=sin(736.3*n+41.8)*23727;return f-floor(f)};
const frac=n=>n-floor(n),white='#fff5da';
export const beyondColors={
  dam:{ribbon:true,sky:['#315ab1','#71b8e1','#dbffff'],water:'#21719c',fog:'#c7f4fa',road:'#899aa8',rail:'#fc523b',post:'#1f3544',bar:'#738190',grass:'#a9c4c9',rock:'#3c576b'},
  bazaar:{ribbon:true,sky:['#312352','#de5391','#ffc277'],water:'#6c2747',fog:'#ffa178',road:'#956269',rail:'#ebba58',post:'#492947',bar:'#60344a',grass:'#ffa85d',rock:'#9d4b43'},
  glow:{ribbon:true,sky:['#1384b5','#0b4381','#041c54'],water:'#02183a',fog:'#175c96',road:'#094865',rail:'#06fff5',post:'#183175',bar:'#206ea2',grass:'#6ef8ff',rock:'#10527a'},
  orchard:{ribbon:true,sky:['#997fd8','#ffa382','#fff8b1'],water:'#9c6c4e',fog:'#ffdfb3',road:'#756666',rail:'#fee3a8',post:'#563742',bar:'#925446',grass:'#8a973f',rock:'#df995d'},
  storm:{ribbon:true,sky:['#302560','#603d88','#a491d7'],water:'#251c40',fog:'#9d90bd',road:'#37394e',rail:'#ffde36',post:'#222437',bar:'#555e81',grass:'#5a7481',rock:'#3a3456'}
};
function poly(c,col,...xy){
  c.fillStyle=col;c.beginPath();c.moveTo(xy[0],xy[1]);
  for(let j=2;j<xy.length;j+=2)c.lineTo(xy[j],xy[j+1]);
  c.fill();
}
function ray(c,col,size,x,y,X,Y){
  c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=col;c.lineWidth=size;c.stroke();
}
function dot(c,col,x,y,r,h=r){
  c.beginPath();c.ellipse(x,y,r,h,0,0,2*PI);c.fillStyle=col;c.fill();
}
function box(c,col,x,y,w,h){c.fillStyle=col;c.fillRect(x,y,w,h)}
function luminous(c,x,y,r,col){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');
  box(c,g,x-r,y-r,2*r,2*r);
}

// A spill gate sits beyond the concrete apron. Water drops past the moving
// lip. The lifting cable, chain and counterweight belong to the same tower.
function spill(c,d,t){
  c.scale(d,1);
  box(c,'#45586b',-.36,-2.5,7,2.84);
  box(c,'#91a9be',-.42,-2.14,6.5,2.59);
  box(c,'#254b64',.22,-1.84,5.26,1.8);
  box(c,'#5ac7df',.25,-1.17,5.22,4.25);
  for(let i=0;i<10;i++){
    const x=.25+.52*i;
    const y=frac(t*1.18+noise(i))*1.7;
    box(c,i%3?'#b3efff':'#308fc8',x,-1.2,.48,3.7);
    box(c,'#ffffffea',x,-1.2+y,.38,.69+y/2);
    dot(c,'#defcffcc',x,2.43+cos(i+t*3)*.22,.75,.58);
  }
  box(c,'#effcff',-.05,-1.32,5.61,.18);
  box(c,'#f3422c',-.29,-2.65,6.88,.23);
  for(const x of [-.44,5.36]){
    box(c,'#ec3c23',x,-6.98,.68,5.27);
    box(c,'#a5222d',x+.38,-6.98,.3,5.27);
    box(c,'#fcb541',x,-6.86,.68,.28);
  }
  box(c,'#af2937',-1.28,-7.34,8.93,.89);
  box(c,'#fc4c29',-1.31,-7.34,8.93,.53);
  box(c,'#ffd578',-1.31,-7.44,8.93,.12);
  for(let j=0;j<9;j++)ray(c,'#762736',.1,-.9+j,-6.56,-.47+j,-7.15);
  box(c,'#ffa526',.16,-6.8,1.62,1.83);
  box(c,'#223554',.28,-6.67,1.36,.94);
  ray(c,'#2f2432',.065,3.74,-6.45,3.74,-4.7);
  box(c,'#202c39',3.49,-4.7,.52,.78);
  box(c,'#ffcd35',3.49,-4.64,.52,.32);
}
function girder(c,u){
  const edge=u+.85;
  for(const d of [-1,1]){
    box(c,'#813239',edge*d-.38,-6,.73,6);
    box(c,'#e5442e',edge*d-.22,-6,.34,6);
    ray(c,'#a6352b',.3,edge*d,-3.8,(edge-1.8)*d,-5.71);
    box(c,'#fff4a6',edge*d-.25,-2.82,.5,.32);
  }
  box(c,'#922636',-edge-.56,-6.94,edge*2+1.12,1.16);
  for(let i=0;i<12;i++){
    const x=edge*(i-6)/6;
    poly(c,'#61283a',x+.1,-6.71,x+edge/6-.08,-6.71,x+edge/12,-5.84);
  }
  box(c,'#ff4d2b',-edge-.56,-6.98,edge*2+1.12,.25);
  box(c,'#ffbf36',-edge-.6,-5.94,edge*2+1.2,.27);
  for(let i=0;i<12;i++)ray(c,'#282236',.32,edge*(i-6)/6,-5.91,edge*(i-6)/6+.14,-5.74);
  for(const d of [-1,1])box(c,'#fff5c7',u*.64*d-.57,-5.63,1.14,.18);
  box(c,'#112a40',-1.48,-7.08,2.96,1.56);
  c.fillStyle=white;c.font='900 1.47px Arial,sans-serif';c.textAlign='center';c.fillText('09',0,-5.82);
}

function lamp(c,x,y,scale,lit=true){
  c.save();c.translate(x,y);c.scale(scale,scale);
  if(lit)luminous(c,0,.43,1.31,'#ff6a32bf');
  const trim='#4b1940';
  poly(c,trim,-.27,.22,0,-.12,.27,.22,.19,.71,0,.86,-.19,.71);
  poly(c,'#fb8416',-.24,.23,.24,.23,.16,.68,-.16,.68);
  poly(c,'#fff493',-.15,.23,.15,.23,.084,.68,-.084,.68);
  box(c,white,-.055,.26,.11,.37);dot(c,'#ffc14a',0,.91,.056);
  c.restore();
}
function medina(c,d,i,z){
  c.scale(d,1);
  const wall=['#d5615d','#e47b54','#fd945c','#c34d6f'][i%4],h=4.48+noise(i+4)*4.13;
  const silk=['#f55b58','#00bdba','#b9558d','#fc7a39'][i%4];
  box(c,'#612749',-3.4,-h,7.66,h);
  box(c,wall,-2.61,-h,6.75,h);
  box(c,'#ffc078',-3.42,-h,7.75,.16);
  for(let j=0;j<6;j++){
    box(c,wall,-3.13+j*1.29,-h-.51,.7,.52);
    box(c,'#882b49',-3.16+j*1.29,-h-.51,.2,.52);
  }
  for(let j=0;j<3;j++){
    const x=-1.69+j*2.37;
    const y=-h+.91;
    poly(c,'#602044',x-.44,y+.24,x,y-.33,x+.44,y+.24,x+.44,y+1.24,x-.44,y+1.24);
    poly(c,j===1?'#ffbc43':'#f89233',x-.31,y+.25,x,y-.14,x+.31,y+.25,x+.31,y+1.15,x-.31,y+1.15);
    box(c,'#87384b',x-.059,y-.05,.119,1.24);
    if(z<65)box(c,'#70213b',x-.44,y+.6,.9,.08);
  }
  box(c,'#401a42',-2.57,-2.48,5.51,2.48);
  for(let j=0;j<9;j++){
    const x=j*.71-3.39;
    poly(c,j%2?silk:'#ffe4ac',x+.43,-3.17,x+1,-3.17,x+.73,-2.21,x,-2.21);
    dot(c,j%2?silk:'#ffe4ac',x+.36,-2.22,.355,.23);
  }
  box(c,'#885149',-2.24,-.65,4.13,.65);
  if(z<70){
    for(let j=0;j<11;j++){
      const x=j*.38-2.07;
      poly(c,j%2?'#f9bd38':'#f26036',x-.21,-.66,x,-.66-.38*noise(j+1),x+.21,-.66);
    }
    lamp(c,-3.09,-2.15,1.12);
  }
}
function arch(c,u){
  const e=u+1.08;
  for(const d of [-1,1]){
    const X=d*e;
    box(c,'#8c3247',X-.63,-6,1.26,6);
    box(c,'#ed8360',X-.29,-6,.64,6);
    box(c,'#39bdb5',X-.64,-4.26,1.28,.37);
  }
  for(const [col,w] of [['#65254a',1.36],['#dc654e',.97],['#ffc865',.56],['#00b8bb',.33]]){
    c.beginPath();c.moveTo(-e,-4.14);
    c.quadraticCurveTo(-e,-6.64,0,-8.2);c.quadraticCurveTo(e,-6.64,e,-4.14);
    c.strokeStyle=col;c.lineWidth=w;c.stroke();
  }
  ray(c,'#691b3c',.047,0,-8.27,0,-6.86);
  lamp(c,0,-6.78,1.39);
}
function festoon(c,u,z){
  const half=u+.79;
  c.beginPath();c.moveTo(-half,-6.42);
  c.quadraticCurveTo(0,-3.83,half,-6.42);
  c.strokeStyle='#4a2042';c.lineWidth=.053;c.stroke();
  for(let j=-3;j<=3;j++){
    const k=j/3.6;
    lamp(c,k*half,-5.14-1.29*k*k,j%2?.77:1.16,z<48);
  }
}

// Reef life drifts in the current. Stations and dimensions stay anchored
// in metres, and only the movement of tentacles and rays uses the clock.
function jelly(c,t){
  c.translate(0,sin(t)*.51-3.24);
  for(let j=-2;j<=2;j++){
    c.beginPath();c.moveTo(.31*j,0);
    c.bezierCurveTo(j*.19+sin(t+j)*.35,1,j*.36-.45,2,j*.53+.38*sin(t+j),2.61+cos(j+t)*.61);
    c.lineWidth=.039;c.strokeStyle=j%2?'#56eafb':'#fcb9ff';c.stroke();
  }
  luminous(c,0,-.35,2.23,'#ff5fff83');
  c.beginPath();c.ellipse(0,0,1.11,1.17,0,PI,2*PI);c.fillStyle='#f17bfcaa';c.fill();
  c.lineWidth=.06;c.strokeStyle='#a4faff';c.stroke();
  dot(c,'#ffa9fd',0,0,1.1,.22);
  dot(c,'#fff0ff',-.34,-.83,.23,.087);
  for(let j=-2;j<=2;j++)dot(c,'#e7ebff',j*.412,.03,.11,.089);
}
function reef(c,d,i){
  c.scale(d,1);
  poly(c,'#082243',-3,2,-2.6,-1,-.24,-1.55,1.64,-1.39,4.4,1.3);
  poly(c,'#155a6f',-2.6,-1,-.24,-1.55,1.19,.48,-1.86,-.64);
  for(let j=0;j<10;j++){
    const a=-1.48+.39*j,b=a*.43-1.15;
    const X=a+sin(j*2.3),Y=b-1.6*noise(j+i);
    const col=j%3?'#ff5da7':'#4cf7e4';
    ray(c,col,.105,a,b,X,Y);
    ray(c,col,.084,(a+X)*.5,(b+Y)*.5,X-.58,Y-.12);
    dot(c,'#fdccff',X,Y,.12);
  }
}
function portal(c,u){
  const r=u+1.3;
  for(const [col,w] of [['#0c2453',.65],['#146fa1',.44],['#6ffff5',.16],['#d7ffff',.041]]){
    c.beginPath();c.ellipse(0,-1.46,r,r*.91,0,PI,PI*2);
    c.strokeStyle=col;c.lineWidth=w;c.stroke();
  }
  for(const d of [-1,1]){
    const X=r*d;
    box(c,'#10365f',X-.34,-1.85,.68,2.01);
    box(c,'#fff5ac',X-.3,-1.52,.6,.22);
    box(c,'#3feedd',X-.15,-.86,.3,.88);
    dot(c,'#fcaa31',d*r*.7,-r*.644-1.46,.31);
    dot(c,white,d*r*.7,-r*.644-1.46,.14);
  }
}

function fairy(c,d,i){
  c.scale(d,1);
  const h=7.88+5*noise(i-2);
  poly(c,'#b46858',-3.75,0,-1.04,-h,1.27,-h,4.55,0);
  poly(c,'#f5b57c',-2.77,0,-1,-h,-.42,-h,.38,-h*.44,2.85,0);
  poly(c,'#ffdc9d',-.74,-h,1.22,-h,3.15,-h*.31,.39,-h*.61);
  poly(c,'#8b554b',-1.69,-h+.45,-.65,-h-1.07,1.24,-h-1.26,1.94,-h+.28,.2,-h+.99);
  poly(c,'#d4855c',-1.69,-h+.45,-.65,-h-1.07,.52,-h-.58,1.94,-h+.28,.2,-h+.99);
  box(c,'#5a3541',-.69,-h*.33,.45,.79);
  box(c,'#865047',.52,-h*.51,.37,.61);
}
function blossom(c,d,i){
  const h=3+noise(i)*1.66;
  ray(c,'#592842',.35,0,0,.27*d,-h);
  ray(c,'#814144',.19,.12*d,-h*.51,-1.21*d,-h);
  for(let j=0;j<13;j++){
    const dx=(j%4-1.5)*.86+.38*sin(j),dy=-h+.82*(floor(j/4)-1)+cos(i+13*j)*.39;
    const hue=(i%3?['#ae485c','#fc8294','#ffb2a7','#ffdcc0']:['#596c35','#85a035','#cbd74d','#e4eb87']);
    dot(c,hue[0],dx,dy,.96,.78);
    dot(c,hue[1+(j%3)],dx+.24,dy-.28,.89,.71);
  }
}
function vine(c,d){
  ray(c,'#72333f',.14,0,.11,0,-1.82);
  for(let j=0;j<6;j++){
    dot(c,j%2?'#729239':'#baca43',d*j*.39,-1.34+cos(j)*.21,.57,.4);
    if(j%2)dot(c,'#7d416e',d*j*.39,-.99+cos(j)*.21,.14,.19);
  }
}

function turbine(c,t){
  poly(c,'#94a7bd',-.73,0,-.24,-14,.24,-14,.74,0);
  poly(c,'#faf8f5',-.66,0,-.24,-14,-.07,-14,.11,0);
  box(c,'#e86a37',-.36,-10,.72,.51);
  c.translate(0,-14);
  c.rotate(t*.84);
  for(let j=0;j<3;j++){
    c.rotate(PI*2/3);
    poly(c,'#f9fffe',-.11,0,-.47,-1.56,-.25,-5.9,.07,-7.37,.21,-3.7,.14,.08);
    poly(c,'#a5a7d2',-.42,-1.56,-.19,-5.85,.17,-4,.22,-.17);
    poly(c,'#ed5d34',-.23,-6.13,.07,-7.37,.12,-6.13);
  }
  dot(c,'#4f526e',0,0,.58);dot(c,white,-.08,-.08,.51);
}
function sock(c,t,force){
  box(c,'#151a38',-.05,-3.23,.1,3.23);
  box(c,'#fbb42d',-.069,-2.9,.14,2.5);
  c.translate(0,-3.09);c.scale(force<0?-1:1,1);
  c.rotate(.05*sin(t*5)+.19-.08*abs(force));
  for(let j=0;j<5;j++){
    const p=.36*j,a=.36-.041*j,y=.037*sin(j+t*6);
    poly(c,j%2?'#fff7e0':'#ffac00',p,y-a,p+.38,y-a+.032,p+.38,y+a-.032,p,y+a);
  }
}

// Project short strips independently of the camera. The outer side
// carries buildings and terrain while the inside faces the open fork.
export function roadside(c,id,s,d,i,z,u,prop,band,wind,time){
  if(id==='bazaar'){
    band((u+.35)*d,(u+14)*d,'#ae6254');
    if(s%10===(d>0?2:4))prop(4.23,.96,()=>medina(c,d,i,z));
    if(s%24===0&&z<74)prop(.94,1,()=>{
      box(c,'#49243c',-.081,-3.98,.16,3.98);
      lamp(c,0,-4.34,1.01);
    });
  }else if(id==='glow'){
    if(s%28===(d>0?12:24))prop(3.26,1.08,()=>reef(c,d,i));
    if(s%44===(d>0?24:12))prop(2.12+noise(i)*2,1.34,()=>jelly(c,time+i*d));
  }else if(id==='dam'){
    if(s%32===(d>0?24:8))prop(2.12,1,()=>spill(c,d,time));
    else if(s%16===0)prop(1.24,1,()=>{
      box(c,'#344b64',-.096,-4.68,.19,4.68);
      box(c,'#273d54',-.55,-5.11,1.11,.8);
      box(c,'#ffb935',-.43,-5.01,.86,.55);
      box(c,white,-.31,-4.98,.63,.41);
    });
  }else if(id==='orchard'){
    band((u+.47)*d,(u+18)*d,i%3?'#8f9e44':'#acb845');
    if(s%64===(d>0?40:8))prop(6,1.14,()=>fairy(c,d,i));
    if(s%20===(d>0?8:16))prop(3.87,1,()=>blossom(c,d,i));
    if(s%6===0&&z<59)prop(1.07,1,()=>vine(c,d));
  }else{
    band((u+.39)*d,(u+17)*d,i%5?'#374357':'#454562');
    if(s%64===(d>0?40:16))prop(7,.93,()=>turbine(c,time+i*.38));
    if(s%24===0&&wind)prop(1.15,1,()=>sock(c,time,wind));
    else if(s%12===4)prop(.82,1,()=>{
      box(c,'#182035',-.14,-1.55,.28,1.55);
      box(c,'#ffd038',-.15,-1.48,.3,.25);
    });
  }
}
export function crossing(c,id,s,z,u){
  if(id==='dam'&&s%116===24)girder(c,u);
  if(id==='bazaar'){
    if(s%140===40)arch(c,u);
    else if(s%26===12)festoon(c,u,z);
  }
  if(id==='glow'&&s%24===12)portal(c,u);
}

// Local UV coordinates follow each changing strip width through a fork.
// v=0 is its near end, v=1 is the next sampled cross section. Clip all
// intricate paint to the foreground to limit overdraw on small devices.
export function pavement(c,id,t,s,i,z,u,v,band,x,y,X,Y,k,g,b,a,wind){
  band(-u,u,t.road);
  if(z>110)return;
  const du=v*g/u-k,db=v*g*a/u-k*b;
  function mark(col,...uv){
    c.fillStyle=col;c.beginPath();
    for(let j=0;j<uv.length;j+=2){
      const p=uv[j],f=uv[j+1];
      c.lineTo(x+p*k+f*(X-x+p*du),y+p*k*b+f*(Y-y+p*db));
    }
    c.fill();
  }
  if(id==='dam'){
    if(i%4===1)band(-u,u,'#ecf6ff14');
    if(i%3)band(-.099,.099,'#ffda43');
    if(z>48)return;
    for(const d of [-1,1]){
      band(d*1.37,d*1.41,'#5a6a7c');
      band(d*2.03,d*2.63,'#11374b10');
      const edge=d*(u-.33);
      band(edge,edge-.33*d,'#253445');
      for(let j=0;j<2;j++){
        const f=.48*j;
        mark('#ffc328',edge,f+.17,edge-.33*d,f,edge-.33*d,f+.25,edge,f+.42);
      }
    }
    if(i%3===0){
      mark('#495667',-u,.06,u,.06,u,.14,-u,.14);
      mark('#bbcbd4',-u,.14,u,.14,u,.19,-u,.19);
    }
  }else if(id==='bazaar'){
    if(z>62)return;
    for(const d of [-1,1]){
      const p=(u-.53)*d,r=d*.215;
      band(p-r,p+r,'#0b676c');
      band(p+r*.81,p+r,'#ffbb5d');
      band(p-r*.81,p-r,'#ffbb5d');
      for(let j=0;j<2;j++){
        const f=.5*j;
        mark('#46efe0',p-r*.89,f+.25,p,f,p+r*.89,f+.25,p,f+.5);
        mark('#1f807c',p-r*.47,f+.25,p,f+.1,p+r*.47,f+.25,p,f+.4);
      }
    }
    const brick=u/4;
    if(z<41)for(let j=0;j<8;j++){
      const p=-u+j*brick;
      mark((i+j)%2?'#ffc28c18':'#763c4c29',p,.025,p+brick-.025,.025,p+brick-.025,.995,p,.995);
    }
    if(i%4===0){
      mark('#fdb45d',-.17,.5,0,.07,.17,.5,0,.93);
      mark('#94334e',-.09,.5,0,.29,.09,.5,0,.71);
    }
  }else if(id==='glow'){
    for(const d of [-1,1]){
      band(d*(u-.43),d*(u-.79),'#0c6f8b');
      band(d*(u-.32),d*(u-.52),'#00dbed');
    }
    if(z>48)return;
    const count=u<3.5?4:7,span=u*2/count;
    // Staggered glass tiles. The spine lines under the deck remain
    // visible through facets that catch the caustics from above.
    for(let j=0;j<count;j++){
      const p=-u+(j+.5)*span,r=span*.495;
      const f=(j+i)%2?.29:.71;
      mark('#258ea4',p-r,f,p-r*.43,f-.28,p+r*.43,f-.28,p+r,f,p+r*.43,f+.28,p-r*.43,f+.28);
      mark((j+2*i)%3?'#0c5675':'#0a405e',p-r*.93,f,p-r*.4,f-.26,p+r*.4,f-.26,p+r*.93,f,p+r*.4,f+.26,p-r*.4,f+.26);
    }
    if(i%3===1)band(-.049,.049,'#83fff2');
    if(s%24===12)mark('#75f1ff67',-u,0,u,0,u,.21,-u,.21);
  }else if(id==='orchard'){
    if(i%5===0)band(-u,u,'#f9dbc610');
    if(z<54)for(const d of [-1,1]){
      band(d*(u-.34),d*(u-.64),i%2?'#c68e6e':'#e2b889');
      band(d*(u*.36),d*(u*.53),'#4b283415');
      if(i%3!==0)band(d*.06,d*.148,'#fff6d5');
      if(z<25){
        const p=d*(u*.65+noise(i*d)*.58);
        mark('#f2cad0a6',p,.17,p+.14,.21,p+.18,.32,p+.056,.29);
      }
    }
  }else{
    if(z<55){
      for(const d of [-1,1]){
        band(d*(u-.37),d*(u-.49),'#ffc632');
        const w=d*(.64+noise(i*d)*1.8);
        mark('#939cea29',w,.22,w+.86,.31,w+.62,.43,w+.68,.51,w-.5,.58,w-.37,.41);
        if(i%3===1)mark('#c3a6f070',w-.62,.54,w+.25,.61,w-.23,.62);
      }
    }
    if(wind&&s%10===0){
      const d=Math.sign(wind);
      for(const p of [-1,0,1]){
        mark('#0b87cd',p-.31*d,0,p+.16*d,0,p+.87*d,.5,p+.16*d,1,p-.31*d,1,p+.31*d,.5);
        mark('#84faff',p-.25*d,.07,p+.12*d,.07,p+.72*d,.5,p+.12*d,.93,p-.25*d,.93,p+.39*d,.5);
      }
    }else if(i%3===0)band(-.076,.076,'#fce699');
  }
}

// A fixed number of motes independent of pixel density. Seeded phases
// keep the spray and rain moving consistently across refresh rates.
export function weather(c,view){
  const {course:{id},clock:t,w,h}=view;
  if(id==='storm'){
    const drift=view.wind*.24||.18;
    c.beginPath();
    for(let i=0;i<68;i++){
      const depth=.43+.55*noise(i+40);
      const x=frac(noise(i)+t*.07*depth)*w;
      const y=frac(noise(i+125)+t*depth*1.8)*h;
      c.moveTo(x,y);c.lineTo(x+drift*13*depth,y+depth*18);
    }
    c.strokeStyle='#dbecff5f';c.lineWidth=.95;c.stroke();
    return;
  }
  for(let i=0;i<25;i++){
    const value=noise(i+83),r=.65+2.66*value;
    const x=w*frac(noise(i)+.044*sin(t*1.4+i)+.028*t);
    const y=h*frac(noise(i+45)+t*(.078+.102*value)*(id==='orchard'?1:-1));
    if(id==='glow'){
      dot(c,'#95fffa42',x,y,r);
      dot(c,'#c7fff8bd',x-r*.33,y-r*.4,r*.32);
    }else if(id==='orchard'){
      dot(c,i%2?'#ffb9b4b3':'#ffe4c6a1',x,y,r*1.25,.5+abs(sin(t*3+i))*r*.5);
    }else if(id==='bazaar'){
      dot(c,'#fffb9f9b',x,y,r*.56);
    }else if(abs(x/w-.5)>.26){
      dot(c,'#d8fcff6e',x,.27*h+.74*y,r);
    }
  }
}
