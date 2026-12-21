import {beyondColors,roadside,crossing,pavement} from './canvas-beyond.js';
import {beyondSky} from './canvas-horizons.js';

// Static panoramas and projected road sections for the branching routes.
// Paint the distant skyline once at viewport resolution, then pan it with yaw.
const {abs,cos,sin,min,max,floor,PI}=Math;
const noise=n=>{const t=sin(n*71.231+72.91)*12394.268;return t-floor(t)};
const white='#fff8dc',ink='#171737',cut='#5bffae',wide='#8adeff';
export const routeColors={
  ...beyondColors,
  prism:{ribbon:true,sky:['#080c2c','#301e74','#954cbb'],water:'#130e36',fog:'#4c2589',road:'#20163d',rail:'#69eaff'},
  cable:{ribbon:true,sky:['#2e377c','#f37680','#ffdc87'],water:'#544275',fog:'#eb9d85',road:'#63586a',rail:'#f4cda2'},
  tide:{ribbon:true,sky:['#0366bb','#36d5ef','#e1fffb'],water:'#087484',fog:'#a4f5e0',road:'#cb956d',rail:'#14acb6'}
};
function polygon(c,color,...xy){
  c.fillStyle=color; c.beginPath(); c.moveTo(xy[0],xy[1]);
  for(let j=2;j<xy.length;j+=2)c.lineTo(xy[j],xy[j+1]);
  c.fill();
}
function ellipse(c,color,x,y,w,h=w){
  c.fillStyle=color; c.beginPath(); c.ellipse(x,y,w,h,0,0,2*PI); c.fill();
}
function rect(c,color,x,y,w,h){c.fillStyle=color;c.fillRect(x,y,w,h)}
function gradient(c,y0,y1,...colors){
  const g=c.createLinearGradient(0,y0,0,y1);
  colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g;
}
function glow(c,x,y,r,col){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');
  rect(c,g,x-r,y-r,r*2,r*2);
}
function star(c,x,y,u,tint){
  polygon(c,tint,x,y-u,x+.18*u,y-.19*u,x+.76*u,y,x+.18*u,y+.16*u,x,y+u,
    x-.19*u,y+.16*u,x-.76*u,y,x-.19*u,y-.19*u);
}
const spectrum=['#ed335f','#ff8a27','#ffce35','#29dc90','#199ed5','#534dde','#c541e5'];
const paint=['#a32556','#ce5336','#e69f31','#18a281','#178db8','#4b3cc0','#952ec1'];
function orbital(c,w,S,h,L,R){
  const span=R-L;
  rect(c,gradient(c,.7*S,h,'#7041ac','#3f2080','#130e36'),L,.7*S,span,h);
  glow(c,w*.62,S*.78,S*.55,'#dd66ff');
  for(let i=0;i<125;i++){
    const t=noise(i+11),x=L+t*span,y=S*(.3+.2*sin(t*11)+.73*noise(i+30));
    glow(c,x,y,S*(.1+.48*noise(i+1)),['#5e29fb3d','#11bcfc49','#ec50cf36'][i%3]);
  }
  // A luminous refraction curtain runs above the planet's curved limb.
  for(let i=0;i<310;i++){
    const u=i/310,x=L+span*u,b=S*(.53+.21*cos(u*14)+.035*sin(u*61));
    const dy=S*(.23+.11*cos(u*27)+noise(i)*.12);
    rect(c,gradient(c,b-dy,b,'#20ffff00','#2065da12','#49ffe968'),x,b-dy,span/310+1,dy);
  }
  for(let i=0;i<1000;i++){
    const x=L+span*noise(i+5),y=noise(i+252)*h;
    if(i%24)ellipse(c,i%7?'#c5d8fdaf':'#62e4f8',x,y,.25+1.12*noise(i+513));
    else star(c,x,y,(.003+.018*noise(i-13))*S,'#fffde9');
  }
  for(let i=0;i<5;i++){
    const x=L+span*(i+.35)/5,y=S*(.94+.27*noise(i));
    const r=S*(.044+.084*noise(i+9));
    ellipse(c,gradient(c,y-r,y+r,'#bcffff','#7b58c4','#29174c'),x,y,r);
    ellipse(c,'#351c7970',x-r*.14,y+r*.08,r*.87);
  }
  // Ringed worlds have a day side, low cloud belts and intersecting rings.
  for (const [x,y,r] of [[w*.73,S*.56,.21*S],[w*.14,S*.81,.114*S],[w*1.24,S*.44,.23*S]]){
    c.save();c.translate(x,y);c.rotate(-.34);c.scale(r,r);
    glow(c,0,0,1.79,'#fea9af');
    for(let k=0;k<4;k++){
      c.beginPath();c.ellipse(0,0,1.44+k*.19,.29+k*.039,0,PI,2*PI);
      c.lineWidth=k===2?.11:.034;c.strokeStyle='#ffc279';c.stroke();
    }
    c.save();c.beginPath();c.arc(0,0,1,0,2*PI);c.clip();
    const ball=c.createRadialGradient(.56,-.68,0,.48,-.68,1.65);
    ['#fffcca','#ff9c53','#c84394','#42165f'].forEach((v,i)=>ball.addColorStop(i/3,v));
    rect(c,ball,-1,-1,2,2);
    for(let j=1;j<13;j++)rect(c,j%3?'#ffa0bd44':'#ff6e6755',-1,j*.15-.95,2,noise(j+33)*.106);
    c.restore();
    for(let k=0;k<4;k++){
      c.beginPath();c.ellipse(0,0,1.44+k*.19,.29+k*.039,0,0,PI);
      c.lineWidth=k===2?.11:.034;c.strokeStyle=k===2?'#ffca76':'#fffbe3';c.stroke();
    }
    c.restore();
  }
  const y=1.95*S,r=1.17*S;
  c.save();c.translate(.48*w,y);c.scale(max(w*1.45/r,2.1),1);
  ellipse(c,'#77f4ff23',0,0,r*1.045);
  ellipse(c,'#adfcff',0,0,r*1.014);
  ellipse(c,gradient(c,-r,r*.57,'#3fb1ff','#35378b','#0b0c33'),0,0,r);
  c.restore();
  for(let i=0;i<150;i++){
    const x=L+span*noise(i+32),y=S*(1.15+noise(i+1)*1.7),u=S*noise(i+13)*.054;
    polygon(c,'#9ce9fd44',x-u*4,y+u,x,y,x+6*u,y+u*.5,x+u*2,y+u*.31,x-u,y+u*.75);
  }
}
function bridge(c,w,S,h,L,R){
  const span=R-L;
  rect(c,gradient(c,S*.93,h,'#ffb287','#82557c','#544275'),L,S*.93,span,h);
  // A receding suspension bridge crossing the bay.
  const u=min(w*.49,S*1.02),x=w*.7,y=.96*S;
  for(let i=-1;i<=1;i++){
    c.save();c.translate(x+u*i,y);c.scale(u,u);
    c.lineWidth=.008;c.strokeStyle='#892640';
    c.beginPath();c.moveTo(-.5,-.37);c.quadraticCurveTo(0,.07,.5,-.37);c.stroke();
    for(let j=0;j<25;j++){
      const t=j/25,a=-.37+.88*t*(1-t);
      rect(c,'#ad4056',t-.5,a,.002,-.091-a);
    }
    rect(c,'#822541',-.51,-.119,1.02,.036);
    rect(c,'#e5774d',-.51,-.119,1.02,.006);
    for(let j=-1;j<=1;j+=2){
      const p=j*.5;
      rect(c,'#a9323b',p-.034,-.413,.018,.414);
      rect(c,'#ba4239',p+.014,-.413,.018,.414);
      for(let k=0;k<5;k++)rect(c,'#a9323b',p-.022,-.395+k*.071,.044,.018);
      rect(c,'#63314b',p-.046,-.035,.094,.041);
      ellipse(c,'#ffea71',p+.021,-.413,.005);
    }
    c.restore();
  }
  for(let i=0;i<200;i++){
    const x=L+span*noise(i+12),y=S*(.96+.52*noise(i+45));
    rect(c,'#ffe0af6e',x,y,S*.091*noise(i),1.3);
  }
  for(let layer=0;layer<4;layer++){
    for(let i=0;i<100;i++){
      const x=L+span*noise(i+811*layer),y=S*(.996+layer*.124);
      const d=abs(x/w-.7);
      if(d<.27-.046*layer)continue;
      const top=y-S*(.09+min(1,d*2)*.34*noise(i+8)),a=S*(.018+.068*noise(i+214));
      const color=['#8e5480','#684473','#533668','#302b55'][layer];
      rect(c,color,x,top,a,S*.6);rect(c,'#ff927849',x,top,a*.19,y-top);
      for(let k=0;k<5;k++)if(noise(i+k)>.43)rect(c,'#ffbd76',x+a*.33,top+k*.027*S+.012*S,a*.46,S*.005);
    }
  }
  const X=w*.271,Y=.93*S;
  polygon(c,'#572f67',X-S*.071,Y,X,Y-S*.56,X+S*.06,Y);
  polygon(c,'#d57774',X,Y-S*.56,X+S*.06,Y,X+.016*S,Y);
  for(let i=0;i<25;i++){
    const y=.43*S+i*S*.019,r=i*.00165*S;
    rect(c,'#ffc88899',X-r,y,r*1.25,.0026*S);
  }
  // The foreground hills below the towers.
  for(let layer=0;layer<5;layer++){
    for(let i=0;i<65;i++){
      const u=S*(.043+.08*noise(i+17)),x=L+span*i/64,y=S*(1.23+.16*layer-.27*abs(cos(i*.079+layer)));
      const t=y-u*(1.2+noise(i));
      rect(c,['#af5b73','#904465','#643f6a','#53385b','#41304b'][layer],x,t,u*2,h-t);
      rect(c,'#ffbb80',x,t,u,.019*S);
      for(let k=0;k<7;k++)rect(c,k%3?'#ffd9a5':'#48204d',x+u*(k%4)*.23,t+u*(.35+floor(k/4)*.27),u*.118,u*.12);
    }
  }
}
function island(c,w,S,h,L,R){
  const span=R-L;
  rect(c,gradient(c,.86*S,h,'#1e99c0','#44e3d6','#079ba5','#087484'),L,.86*S,span,h);
  for(let i=0;i<700;i++){
    const x=L+span*noise(i+6),y=S*(.9+1.6*noise(i+98)),u=S*(.02+.1*noise(i+13));
    polygon(c,i%4?'#b9ffef59':'#007dac4d',x,y,x+u*.4,y-u*.042,x+u,y,x+u*.68,y+u*.047);
  }
  for(let i=-1;i<14;i++){
    const x=L+span*i/13,y=S*(.892+.06*noise(i)),u=S*(.06+.22*noise(i+3));
    polygon(c,'#25a4b3',x-u,y,x-u*.52,y-u*.9,x+u*.012,y-u,x+u,y);
  }
  for(const [x,y,u] of [[w*.76,1.05*S,S*.39],[w*.215,S*1.14,.28*S],[w*1.18,1.27*S,S*.57],[-.13*w,1.3*S,.61*S]]){
    c.save();c.translate(x,y);c.scale(u,u);
    ellipse(c,'#cfffd6',0,0,.84,.065);
    ellipse(c,'#ffdb91',0,0,.68,.054);
    polygon(c,'#124a67',-.63,0,-.48,-.24,-.39,-.87,-.16,-.83,-.01,-1.22,.21,-1.19,.26,-.61,.36,-.77,.51,-.67,.55,-.21,.72,0);
    polygon(c,'#1a7990',-.57,0,-.48,-.24,-.39,-.87,-.28,-.57,-.04,-.87,-.11,-.39,-.21,-.27,-.17,-.07);
    polygon(c,'#46927c',-.39,-.87,-.16,-.83,-.03,-1.23,.23,-1.21,.1,-.78,.01,-.58,.03,-.92,-.22,-.64);
    polygon(c,'#218675',.18,-1.19,.28,-.62,.38,-.78,.51,-.67,.55,-.21,.24,-.36);
    for(let k=0;k<25;k++){
      const a=noise(k+2)*.95-.46,b=a<-.17?-.78:a>.28?-.69:-1.19;
      ellipse(c,k%4?'#139467':'#71c449',a,b+noise(k)*.06,.052+noise(k+12)*.07);
    }
    polygon(c,'#86fdff',-.21,-.82,-.08,-.81,.04,0,-.24,0);
    for(let k=0;k<7;k++)rect(c,'#e8ffffbf',-.22+k*.022,-.77+.19*noise(k),.009,.55);
    for(let k=0;k<18;k++)ellipse(c,k%3?'#d5fffd':'#69eae9',-.21+.3*noise(k+31),-.037*noise(k+89),.035+noise(k+49)*.05);
    for(let k=0;k<5;k++)rect(c,'#ecffffbf',-.3-k*.09,k*.04,.42+k*.11,.008);
    c.restore();
  }
  for(let i=0;i<13;i++){
    const x=L+span*noise(i+1),y=S*(.99+.39*noise(i+13)),u=S*(.028+.053*noise(i+2));
    polygon(c,i%2?white:'#ff7a42',x,y,x-.04*u,y-u,x-.58*u,y);
    polygon(c,'#20204a',x-.72*u,y,x+.33*u,y,x+.16*u,y+.15*u,x-.61*u,y+.15*u);
    rect(c,white,x-u,y+.18*u,2*u,1);
  }
}
export function skyline(c,id,w,h,S,L,R){
  if(beyondColors[id])return beyondSky(c,id,w,h,S,L,R);
  if(id==='prism')return orbital(c,w,S,h,L,R);
  const city=id==='cable',sx=(city?.65:.31)*w,sy=S*(city?.57:.44);
  glow(c,sx,sy,.41*S,'#fffbcacc');
  ellipse(c,'#fff5cb',sx,sy,(city?.14:.103)*S);
  for(let i=0;i<22;i++){
    const x=L+(R-L)*noise(i+8),y=S*(.28+.47*noise(i+71)),u=S*(.009+.04*noise(i+6));
    for(let k=-2;k<=2;k++)ellipse(c,city?'#ffd6a763':'#ffffffe0',x+k*u*1.7,y,u*2.1,u*(1.5-.48*abs(k)));
    rect(c,city?'#ffbb9880':'#ebfdffba',x-u*5.4,y+.71*u,u*11,.32*u);
  }
  if(city)bridge(c,w,S,h,L,R);
  else island(c,w,S,h,L,R);
}

// Scenery below is in local metres, drawn in strip order for occlusion.
function house(c,d,seed){
  c.scale(d,1);
  const hue=['#da7b92','#96a8d2','#ed9450','#7fc4b5','#b485b7','#f5bb61'][seed%6];
  const h=seed%3===0?9.1:6.45;
  rect(c,'#693454',-3,-h,7,h);
  rect(c,hue,-3,-h,5.9,h);
  polygon(c,hue,-3,-h,-.37,-h-2.18,2.9,-h);
  polygon(c,'#63354c',-3.41,-h,-.37,-h-2.6,3.25,-h,2.84,-h,-.37,-h-2.14,-3,-h+.4);
  ellipse(c,'#fef2d1',-.37,-h-.67,.52);
  ellipse(c,'#703e61',-.37,-h-.67,.37);
  rect(c,'#71324d',-2.51,-2.6,1.46,2.6);
  rect(c,'#2f2344',-2.29,-2.4,1.05,2.4);
  rect(c,'#ffc579',-2.14,-2.17,.75,.81);
  for(let j=0;j<h-1;j+=2.8){
    rect(c,'#ffeed6',-3,-h+j,6,.19);
    for(let i=0;i<4;i++){
      if(!i&&j>h-4)continue;
      const u=-2.32+i*1.28;
      rect(c,'#fff1c9',u,-h+j+.42,1,1.78);
      rect(c,'#44345d',u+.09,-h+j+.54,.82,1.55);
      rect(c,(seed+i+j)%2>1?'#ffde95':'#927293',u+.16,-h+j+.65,.69,1.26);
      rect(c,'#5a3a50',u+.1,-h+j+1.11,.79,.09);
    }
  }
  rect(c,'#f6cb92',-3.1,-h,6.28,.21);
  polygon(c,'#ffddb5',-3,-2.92,.12,-3.11,.12,-2.81,-3.19,-2.61);
}
function streetcar(c,d){
  c.scale(d,1);
  rect(c,'#281b42',-1.3,-.47,2.6,.45);
  rect(c,'#902039',-1.52,-3.41,3.04,2.98);
  rect(c,'#ed4749',-1.48,-2.99,2.76,2.37);
  rect(c,'#fbbb60',-1.48,-3.02,2.76,1.47);
  rect(c,'#632a3a',-1.74,-3.6,3.53,.27);
  for(let i=-1;i<2;i++)rect(c,'#32284a',i*.86-.44,-2.93,.72,1.23);
  rect(c,'#fec97e',-1.49,-.96,2.92,.08);
  rect(c,'#ffd787',-1.02,-3.28,1.92,.15);
  ellipse(c,'#672530',0,-1.1,.33);ellipse(c,'#fff5b2',0,-1.1,.22);
  rect(c,'#452044',-.081,-5.2,.18,1.73);
}
function beachPalm(c,d){
  c.scale(d,1);
  polygon(c,'#854832',-.26,0,.21,-2.57,.14,-5.4,.51,-5.54,.65,-2.48,.25,0);
  polygon(c,'#cb8651',.05,0,.43,-2.38,.32,-5.4,.52,-5.43,.68,-2.51,.25,0);
  c.translate(.34,-5.49);
  for(let i=0;i<9;i++){
    const u=cos(i*2.1+.31*i)*3,v=sin(i*2.1+.31*i)*1.84+.19;
    polygon(c,i%3===0?'#62bc49':i%3===1?'#058863':'#136359',0,0,u*.34,v*.6-.84,
      u*.77,v-.61,u,v+.56,u*.87,v+.04,u*.84,v+.19,u*.64,v-.11,u*.6,v+.08,u*.42,v*.7-.15);
  }
  ellipse(c,'#693920',-.16,.21,.21);ellipse(c,'#ac572b',.19,.14,.17);
}
function hut(c){
  for(let i=-1;i<=1;i+=2)rect(c,'#996047',i*1.78-.11,-3,.22,4);
  rect(c,'#875137',-1.86,-2.46,3.71,2.04);
  rect(c,'#663828',-.71,-2.36,1.42,1.87);
  rect(c,'#e9915e',-2.15,-.5,4.3,.26);
  rect(c,'#371b1f',-.36,-2.34,.72,1.68);
  polygon(c,'#b76642',-2.48,-2.24,0,-4.28,2.48,-2.24);
  polygon(c,'#e9a752',-2.56,-2.36,0,-4.39,1.7,-2.36);
  for(let i=0;i<12;i++)polygon(c,'#ffcc6f',i*.32-2.19,-2.36,i*.32-1.88,-2.36,i*.32-2.31,-2.02);
}
function halo(c,a){
  c.beginPath();c.ellipse(0,-a*.41,a*1.14,a*1.02,-.21,0,PI*2);
  c.lineWidth=.78;c.strokeStyle='#211769';c.stroke();
  c.lineWidth=.42;c.strokeStyle='#fd6bd2';c.stroke();
  c.lineWidth=.17;c.strokeStyle='#fff8fe';c.stroke();
  for(let i=-1;i<=1;i+=2)star(c,i*.86*a,-a*.97,.51,'#78ffff');
  star(c,0,-a*1.41,1.21,'#ffb327');star(c,0,-a*1.41,.89,white);
}
function sign(c,side,short){
  const accent=short?cut:wide;
  rect(c,ink,-.061,-2.16,.122,2.16);
  rect(c,ink,-.78,-2.79,1.56,1.52);
  rect(c,accent,-.77,-2.8,1.54,.099);
  c.scale(side,1);
  polygon(c,accent,-.58,-1.74,.015,-2.3,-.27,-2.59,.62,-2.59,.62,-1.72,.31,-2.01,-.28,-1.44);
}
export function routeStrip(c,id,lane,next,near,far,z,i,marker,fork,w,exposed=0,time=0){
  const t=routeColors[id],sky=id==='prism',city=id==='cable';
  const {k,bank:b}=near,{k:g,bank:a}=far;
  const x=near.x+lane.center*k,y=near.y+lane.center*b*k;
  const X=far.x+next.center*g,Y=far.y+next.center*a*g;
  const u=lane.width*.5,v=next.width*.5,s=near.s;
  const shade=lane.side?(lane.cut?cut:wide):t.rail;
  const extra=beyondColors[id],wind=near.wind||0;
  const margin=extra?26:sky?2:city?22:12;
  if((x+(u+margin)*k<0&&X+(v+margin)*g<0)||(x-(u+margin)*k>w&&X-(v+margin)*g>w))return;
  const band=(p,q,color)=>polygon(c,color,
    x+p*k,y+p*b*k+.6,x+q*k,y+q*b*k+.6,
    X+q*v*g/u,Y+q*v*g*a/u-.53,X+p*v*g/u,Y+p*v*g*a/u-.53);
  // Place landmarks outside the travelling lanes. The median is open air.
  for(const d of [-1,1]){
    if(d===exposed||lane.side&&d!==lane.side)continue;
    if(city)band((u+.11)*d,(u+13)*d,'#a17a75');
    if(z>135||z<-2)continue;
    function prop(dist,scale,fn){
      const base=d*(u+dist),cx=x+base*k;
      if(cx<-5*scale*k||cx>w+5*scale*k)return;
      c.save();c.translate(cx,y+base*b*k);c.scale(k*scale,k*scale);fn();c.restore();
    }
    if(extra)roadside(c,id,s,d,i,z,u,prop,band,wind,time);
    else if(city){
      const tram=s%216===34;
      if(tram&&d===1)prop(3.2,1,()=>streetcar(c,d));
      else if(s%10===(d>0?2:4)&&(!lane.side||s%20>0))prop(6.54+.48*noise(i+31),.88,()=>house(c,d,i+16));
      if(s%28===10)prop(1.86,1,()=>{
        rect(c,'#402d43',-.1,-6.73,.2,6.73);rect(c,'#542b44',-.35,-6.1,.7,.19);
        ellipse(c,'#ffd48370',0,-6.42,.58);ellipse(c,'#fff9c1',0,-6.42,.37);
      });
      // Catenary lines above the pavement.
      const p=(u+1.86)*d,q=(v+1.86)*d;
      const A=y+(b*p-6.69+.44*abs(sin((s-10)*PI/28)))*k;
      const B=Y+(a*q-6.69+.44*abs(sin((far.s-10)*PI/28)))*g;
      polygon(c,'#512d50',x+p*k,A,X+q*g,B,X+q*g,B+.049*g,x+p*k,A+.049*k);
    }else if(!sky){
      if(s%116===(d===-1?28:74))prop(3.56,1,()=>hut(c));
      if(s%32===(d>0?10:22)){
        const gap=2.7+noise(i)*.83;
        prop(gap,1,()=>{
          ellipse(c,'#fbe8a1',0,.18,3.47,.54);
          beachPalm(c,d);
        });
      }
      if(s%24===4)prop(1.17,1,()=>{
        rect(c,'#99553a',-.08,-3.29,.16,3.29);
        polygon(c,d>0?'#fd643b':'#faba38',0,-3.26,1.58*d,-2.97,0,-2.65);
      });
    }
    if(fork)prop(.96,1.36,()=>sign(c,d,d===fork.cut));
    else if(d*near.curve<-.008&&s%10===0)prop(1.08,1.23,()=>{
      c.scale(-d,1);
      rect(c,ink,-.06,-1.9,.12,1.9);
      rect(c,ink,-.61,-2.02,1.22,1.12);
      polygon(c,'#ffce51',-.41,-1.92,.06,-1.92,.48,-1.46,.06,-1,-.41,-1,-.02,-1.46);
    });
  }
  if(extra&&!lane.side&&!exposed&&z<111&&z>0){
    c.save();c.translate(x,y);c.scale(k,k);crossing(c,id,s,z,u);c.restore();
  }
  if(sky&&s%84===30&&z<130&&z>-2){
    c.save();c.translate(x,y);c.scale(k,k);halo(c,u+.92);c.restore();
  }
  band(-u-.63,u+.63,extra?t.post:sky?'#332571':city?'#c89288':'#815747');
  if(extra)pavement(c,id,t,s,i,z,u,v,band,x,y,X,Y,k,g,b,a,wind);
  else if(sky){
    for(let j=0;j<7;j++)band((j/3.5-1)*u,((j+1)/3.5-1)*u,paint[j]);
    if(z<90){
      if(i%3===0)band(-u,u,'#c6e7ff21');
      for(let j=0;j<7;j++){
        const p=(j/3.5-1)*u;
        band(p,p+.055,spectrum[j]);
      }
      if(i%2===1)band(-.049,.049,'#fffada');
    }
  }else if(city){
    band(-u,u,t.road);
    if(z<112){
      if(i%3===1)band(-.075,.075,'#faca63');
      for(const d of [-1,1])for(const offset of (lane.side?[.64]:[1.34,2.67])){
        const p=offset*d;
        band(p-.119,p+.119,'#382b43');
        band(p-.04,p+.04,'#d7cccc');
      }
      if(s%82===12&&!lane.side)for(let j=-5;j<=5;j++)band(j*.91-.26,j*.91+.26,'#e9dccc');
    }
  }else{
    band(-u,u,i%4===1?'#c69370':'#d2a178');
    if(z<101){
      const M=y*.5+Y*.5,N=x*.5+X*.5,F=(u*k+v*g)*.5,B=(b+a)*.5;
      polygon(c,'#88523d88',N-F,M-F*B,N+F,M+F*B,N+F,M+F*B+.056*k,N-F,M-F*B+.056*k);
      band(-u*.92,-u*.883,'#f1cfa0');band(u*.92,u*.883,'#f1cfa0');
      if(i%2===1)band(-.062,.062,'#ffefce');
    }
  }
  for(const d of [-1,1]){
    const p=(u+.52)*d,q=(v+.52)*d;
    const cx=x+p*k,cy=y+b*p*k,fx=X+q*g,fy=Y+a*q*g;
    const paint=id==='dam'&&!lane.side&&i%4<2?white:shade;
    band(d*(u-.25),d*(u-.11),white);
    band(d*(u+.03),d*(u+.39),paint);
    if(marker){
      band(d*(u-.46),d*(u-1.88),'#fb5712');
      if(z<80){
        rect(c,'#ff480c',cx-.08*k,cy-3.2*k,.15*k,3.2*k);
        for(let j=0;j<3;j++)rect(c,white,cx-.08*k,cy-(1.9+j*.54)*k,.15*k,.22*k);
      }
    }
    if(fork){
      const l=d*u*.56;
      const tint=d===fork.cut?cut:wide;
      const A=x+l*k,B=y+l*b*k,D=X+l*g,E=Y+l*a*g;
      polygon(c,ink,A-k*.88,B,A,B-.47*(B-E),A+k*.88,B,D,E);
      polygon(c,tint,A-k*.63,B,A,B-.29*(B-E),A+k*.63,B,D,E);
    }
    if((cx<-k&&fx<-g)||(cx>w+k&&fx>w+g))continue;
    if(i%2===0&&z<90)rect(c,extra?t.post:sky?'#342069':city?'#64435e':'#845438',cx-.075*k,cy-.93*k,.15*k,.93*k);
    polygon(c,extra?t.bar:sky?'#212263':city?'#735060':'#2c756e',cx,cy-.42*k,fx,fy-.42*g,fx,fy-.77*g-.5,cx,cy-.77*k-.5);
    polygon(c,paint,cx,cy-.66*k,fx,fy-.66*g,fx,fy-.82*g-.5,cx,cy-.82*k-.5);
    if(z<92){
      polygon(c,white,cx,cy-.78*k,fx,fy-.78*g,fx,fy-.82*g,cx,cy-.82*k);
      if(i%4===1)rect(c,sky?'#f788ff':'#ff7250',cx-.104*k,cy-.65*k,.21*k,.21*k);
    }
  }
}
