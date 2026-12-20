// Keep the CPU rasterizer and its canvases on the same side of the GPU upload boundary.
// Canvas compatibility renderer. Project a ribbon cut from the same road
// survey as the WebGL course. All positions remain in metres until projection.
import {brakeStrip,opening,road} from './physics.js';
import {rideLens} from './pass.js';
import {Rider} from './rider.js';
const {max, min, abs, sin, cos, floor, ceil, PI} = Math;
const clamp=(n,a,b)=>max(a,min(b,n));
const noise=n=>{const t=sin(n*71.231+72.91)*12394.268; return t-floor(t)};
const themes={
  plunge:{sky:['#635987','#f09a93','#ffdc9c'],ranges:['#daa0a2','#947899','#59648b','#354c69'],water:'#5fa8c1',grass:'#dde8f5',verge:'#a4b3c4',rock:'#56637b',road:'#505769',line:'#ffbd67',leaf:['#172d3a','#274254','#3f5d73']},
  alpine:{sky:['#2782ba','#81d6e7','#ffeec1'],ranges:['#aacfd4','#6c9eb2','#3b7a8e','#205965'],water:'#38b7be',grass:'#a4b746',verge:'#d3cc95',rock:'#8a9586',road:'#606875',line:'#fff8df',leaf:['#113f39','#1b634e','#42864c']},
  coast:{sky:['#588dc7','#fbb891','#ffeabc'],ranges:['#e8a282','#ac7a76','#825f6c','#594960'],water:'#568da6',grass:'#d5a651',verge:'#ffcf8e',rock:'#ad6a4e',road:'#766774',line:'#ffbd48',leaf:['#293d3a','#3b6451','#718549']},
  forest:{sky:['#3d8cbb','#b2cdd3','#ffe6a9'],ranges:['#d9a875','#b47951','#845244','#633938'],grass:'#c98f35',verge:'#edb55a',rock:'#8c694c',road:'#686470',line:'#ffcf57',leaf:['#962a2b','#e54822','#ff8737']},
  desert:{sky:['#1d83b4','#78c6d5','#fce09a'],ranges:['#e8a373','#cb6743','#aa4a35','#7b3941'],grass:'#dc7e43',verge:'#eeb571',rock:'#ab4626',road:'#6f5f61',line:'#ffd044',leaf:['#405542','#548267','#87a95d']},
  night:{sky:['#141741','#5f609b','#f59784'],ranges:['#946e8d','#5d517d','#393e6f','#23274b'],grass:'#334353',verge:'#635571',rock:'#2b2f48',road:'#343d5a',line:'#ffd88e',leaf:['#191d35','#222940','#343f5b']}
};
const white='#fff8dc', dark='#182c39';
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
function sheet(w,h){
  const el=document.createElement('canvas');el.width=ceil(w);el.height=ceil(h);return el;
}

// Cache the painted horizon at overscan width. Shift it as heading changes,
// leaving detailed silhouettes, clouds and lake glints out of the frame loop.
function horizon(id,w,h,sea,ratio){
  const t=themes[id], pad=w*.42, fjord=id==='plunge';
  const bg=sheet((w+2*pad)*ratio,h*ratio),c=bg.getContext('2d',{willReadFrequently:true});
  c.scale(ratio,ratio); c.translate(pad,0);
  const L=-pad,R=w+pad;
  rect(c,gradient(c,0,sea,...t.sky),L-1,0,R-L+2,h);
  const sunX=w*(fjord?.71:.77),sunY=sea*(fjord?.59:.47);
  if(id==='night')for(let i=0;i<120;i++){
    ellipse(c,'#fffa',L+noise(i)*(R-L),noise(i+17)*sea*.65,noise(317+i)*1.15);
  }
  const halo=c.createRadialGradient(sunX,sunY,0,sunX,sunY,sea*.55);
  halo.addColorStop(0,'#fff5b1a0');halo.addColorStop(1,'#fff0b000');
  rect(c,halo,L,0,R-L,sea);
  ellipse(c,'#fff9d3',sunX,sunY,sea*(id==='coast'?.18:fjord?.125:.089));
  for(let i=0;i<19;i++){
    const x=L+noise(i)*(R-L), y=(.09+.62*noise(i+71))*sea, u=sea*(.01+.04*noise(i-2));
    polygon(c,id==='night'?'#eeb4c148':'#fff9eeca',x-8*u,y,x-3*u,y-u*.45,x-u,y-u*1.45,x+u,y-u*1.59,x+u*2,y-u*.81,x+4*u,y-u*.5,x+6*u,y);
    rect(c,'#fff6e461',x-3*u,y+u*.22,u*11,u*.1);
  }
  rect(c,t.water?gradient(c,sea,h*.74,t.water,'#26718b'):t.ranges[3],L-1,sea,R-L+2,h-sea);
  for(let layer=0;layer<4;layer++){
    const span=sea*(1.17-layer*.16),y=sea+layer*sea*.017,col=t.ranges[layer];
    const ox=w*.59-(layer*span*.23);
    for(let i=floor((L-ox)/span)-1;i<(R-ox)/span+2;i++){
      const n=31*layer+i;
      const x=ox+i*span;
      let a=sea*(.29+.27*noise(n+4))*(1-layer*.23);
      if(id==='alpine'&&i===0&&layer===1)a=.58*sea;
      if(fjord)a*=.41+1.06*clamp(abs(x-sunX)/(.58*sea),0,1);
      if(id==='forest')a*=.68;
      if(id==='coast')a*=.55*clamp((w*.68-x)/w+.18,.06,1);
      const top=y-a, left=x-span*.94, right=x+span*.93;
      if(id==='desert'){
        polygon(c,col,left,y,x-span*.36,y-a*.43,x-span*.31,top+a*.07,x+span*.23,top,x+span*.25,top+a*.13,x+span*.29,top+a*.15,x+span*.38,y-a*.38,right,y);
        polygon(c,'#57153338',x-span*.31,top+a*.07,x-span*.19,top+a*.05,x-span*.14,y-a*.38,x+span*.12,y,left,y,x-span*.36,y-a*.43);
        rect(c,'#ffe88e4f',x-span*.31,top+a*.17,span*.57,a*.025);
      } else {
        const dx=span*(.26+noise(n)*.12);
        polygon(c,col,left,y,x-dx*1.5,top+a*.61,x-dx*1.13,top+a*.32,x-dx*.87,top+a*.36,x,top,x+dx*.76,top+a*.31,x+dx*.88,top+a*.22,x+dx*1.5,top+a*.46,right,y);
        polygon(c,'#16294735',left,y,x-dx*1.5,top+a*.61,x-dx*1.13,top+a*.32,x-dx*.87,top+a*.36,x,top,x-.36*dx,top+.4*a,x-.03*dx,top+.32*a,x-dx*.33,top+.74*a,x+dx*.15,y);
        polygon(c,'#fff3ba25',x,top,x+dx*.65,top+a*.29,x+dx*.38,top+a*.3,x+dx*.92,top+a*.68);
        if((id==='alpine'&&layer<2)||(id==='night'&&layer===0)||(fjord&&layer<3)){
          polygon(c,id==='night'?'#dec2df':fjord?'#ffe7cb':'#fcfbef',x-dx*.86,top+a*.36,x,top,x+dx*.76,top+a*.31,x+dx*.88,top+a*.22,x+dx*1.43,top+a*.44,x+dx*.91,top+a*.32,x+dx*.72,top+a*.44,x+dx*.17,top+a*.18,x+dx*.3,top+a*.39,x-.08*dx,top+a*.26,x-dx*.59,top+a*.52,x-dx*.37,top+a*.26);
          polygon(c,fjord?'#c9c4de':'#94c3d7',x-dx*.86,top+a*.36,x,top,x-dx*.32,top+a*.36,x-dx*.59,top+a*.52,x-dx*.37,top+a*.26);
        }
      }
    }
  }
  if(t.water){
    for(let i=0;i<300;i++){
      const x=L+noise(i)*(R-L), d=noise(-i)*sea*.43;
      rect(c,abs(x-sunX)<sea*.1+d*.5?'#fff4acb8':'#dff8ed54',x,sea*1.055+d,noise(i+1)*(3+.52*d),.6+noise(i+2)*1.8);
    }
    if(fjord){
      polygon(c,'#536487',L,sea*.78,w*.23,sea*.92,w*.31,sea*.84,w*.47,sea*1.06,
        w*.59,sea*1.13,w*.43,sea*1.14,w*.27,sea*1.24,L,sea*1.28);
      polygon(c,'#3a5270',L,sea*.92,w*.23,sea*1.06,w*.37,sea*1.21,w*.46,sea*1.23,L,sea*1.4);
      polygon(c,'#849bbe',L,sea*.71,w*.12,sea*.89,w*.18,sea*.87,w*.33,sea*1.03,
        w*.39,sea*1.22,w*.47,sea*1.47,w*.19,sea*1.55,L,sea*1.58);
      polygon(c,'#d4def0',L,sea*.71,w*.12,sea*.89,w*.18,sea*.87,w*.33,sea*1.03,
        w*.17,sea*.96,w*.23,sea*1.16,w*.07,sea*.99,L,sea*1.3);
      const x=w*.78,y=sea*1.29,u=sea*.016;
      polygon(c,'#ecddd68c',x,y,x+u*11,y+u*1.5,x+u*6,y+u*1.3,x,y+.2*u);
      rect(c,'#ebddcf',x-u*4,y-u*2.5,7*u,1.7*u);
      rect(c,'#d85843',x+u*1.2,y-u*3.6,u,u*1.2);
      for(let j=0;j<6;j++)rect(c,dark,x-u*3.75+j*u,y-u*2.18,u*.66,u*.6);
      polygon(c,dark,x-5*u,y-u,x+3*u,y-u,x+3*u,y,x-4*u,y);
      rect(c,'#e75c33',x-4*u,y-u*.26,u*7,u*.26);
    }else for(let i=0;i<8;i++){
      const x=L+noise(i+7)*(R-L),y=sea*(1.13+noise(i+5)*.15),s=sea*(.018+noise(i)*.03);
      polygon(c,white,x,y,x-.14*s,y-s,x-.65*s,y);
      polygon(c,dark,x-.82*s,y,x+.28*s,y,x+.07*s,y+s*.13,x-.68*s,y+s*.13);
      rect(c,'#fff9',x-.82*s,y+s*.18,s*1.7,1);
    }
  }
  return bg;
}

// Landmarks use local coordinates in metres, always outside the shoulders.
function tree(c,id,t,n){
  const leaf=t.leaf;
  if(id==='forest'){
    const hue=n<.4?['#a73e16','#ef7620','#ffc139']:leaf;
    rect(c,'#51332f',-.18,-4,.36,4);
    for(let i=0;i<6;i++){
      const x=(noise(i+n)-.5)*3.2,y=-3.6-i*.53;
      polygon(c,hue[min(2,floor(i/2))],x-2,y,x-1.8,y-1.4,x-.55,y-2.1,x+1.18,y-1.85,x+2,y-.36,x+.96,y+1.12,x-1.3,y+.9);
    }
  }else if(id==='desert'){
    polygon(c,leaf[0],-.25,0,-.22,-3.8,0,-4.07,.29,-3.84,.25,0);
    rect(c,leaf[1],.03,-3.8,.19,3.8);
    for(const d of [-1,1]){
      const y=d===1?-1.5:-.75;
      polygon(c,leaf[d===1?2:1],0,y,.91*d,y-.24,1.06*d,y-.58,1.06*d,y-1.55,.78*d,y-1.65,.68*d,y-.67,0,y-.4);
    }
  }else if(id==='coast'){
    polygon(c,'#634035',-.22,0,.16,0,.35,-4,.95,-7,.73,-7,.02,-4);
    for(let i=0;i<9;i++){
      const a=cos(i*2.7)*3.15,b=sin(i*2.7)*1.7;
      polygon(c,leaf[i%3],.8,-7,.8+a*.39,-7.88+b*.65,.8+a*.8,-7.53+b,.8+a,-6.1+b,.8+a*.62,-7+b*.79,.8+a*.53,-6.6+b*.79,.8+a*.46,-7.21+b*.64);
    }
  }else{
    rect(c,'#46352e',-.18,-5,.36,5);
    for(let k=0;k<4;k++){
      const y=-.8-1.57*k, r=2.15-k*.37;
      polygon(c,leaf[0],-r,y,.08,y-3.9,r,y-.37,.42,y-.56,.66,y-.12,-.6,y-.46,-.46,y);
      polygon(c,leaf[k===3?2:1],.08,y-3.9,r,y-.37,.44,y-.66,.58,y-.37,.1,y-.7,.37,y-1.1);
      if(id==='plunge')polygon(c,'#dee6f2',-r*.73,y-1,.08,y-3.96,r*.78,y-1.14,r*.29,y-1.5,0,y-1.02,-r*.14,y-1.52);
    }
  }
}
function norway(c,d){
  rect(c,dark,-.045,-5.2,.09,5.2);
  c.scale(d,1);
  rect(c,'#ba283b',0,-5.16,2.2,1.6);
  rect(c,'#fff',.6,-5.16,.4,1.6);rect(c,'#fff',0,-4.56,2.2,.4);
  rect(c,'#182746',.7,-5.16,.2,1.6);rect(c,'#182746',0,-4.46,2.2,.2);
}
function chalet(c,id){
  if(id==='night'){
    for(const x of [-3,3])rect(c,'#bd4b36',x-.2,-6,.42,6);
    rect(c,'#b83630',-4,-5,8,.35); rect(c,'#db6f53',-4.7,-6,9.4,.4);
    polygon(c,dark,-5,-6.61,-3,-6.3,3,-6.3,5,-6.61,4.9,-6,-4.9,-6);
    ellipse(c,'#ffbd63',-2.3,-4.1,.38,.52); ellipse(c,'#ffbd63',2.3,-4.1,.38,.52);
    return;
  }
  const fjord=id==='plunge';
  rect(c,id==='forest'||fjord?'#a63030':'#ffeed3',-5,-5,10,5);
  rect(c,fjord?'#b53a36':'#88604a',-5,-5,10,2.65);
  polygon(c,fjord?'#892333':'#986146',-5,-5,0,-7.66,5,-5);
  polygon(c,fjord?'#f7f3ff':'#653738',-5.75,-4.8,0,-8.23,5.75,-4.8,5.62,-4.5,0,-7.66,-5.62,-4.5);
  for(let x=-4;x<5;x+=2){
    rect(c,dark,x-.6,-4.44,1.17,1.44);
    rect(c,'#ffd67a',x-.48,-4.36,.38,1.27);
    rect(c,dark,x-.47,-1.91,.94,x===0?1.91:1.1);
  }
  rect(c,'#593d34',-5.3,-3,10.6,.64);
  rect(c,'#ffaa60',-5,-2.54,10,.08);
  if(id==='alpine'){
    rect(c,dark,0,-11,.08,3);
    rect(c,'#ed3930',0,-11,2.35,1.81);
    rect(c,white,1,-10.74,.4,1.25);rect(c,white,.56,-10.31,1.27,.4);
  }
}
function bend(c,d,first){
  rect(c,dark,-.045,-1.6,.09,1.6);
  rect(c,first?'#ff691d':'#ffb52a',-.4,-1.9,.8,.96);
  polygon(c,dark,-d*.35,-1.84,0,-1.84,d*.36,-1.42,0,-1,-d*.35,-1,0,-1.42);
}

function survey(course){
  const samples=[];
  let x=0,y=0,a=0;
  for(let s=-24;s<=course.length+300;s+=2){
    const f=road(course,s), g=road(course,s+1);
    samples.push({s,x,y,a,...f});
    x+=2*(a+g.curve); y+=2*g.grade; a+=2*g.curve;
  }
  return samples;
}

function landscape(c,view,r,menu){
  const {course:{id,width,length},samples,w,h,sea}=view;
  const fjord=id==='plunge';
  const t=themes[id], half=width/2, s=r.s, index=floor(s/2)+12, pivot=samples[index];
  const offset=s-pivot.s, heading=pivot.a+pivot.curve*offset;
  const start=pivot.x+offset*(pivot.a+offset*pivot.curve*.5);
  const grade=fjord?pivot.grade+(samples[index+1].grade-pivot.grade)*offset*.5:pivot.grade;
  const angle=heading+(!menu?r.heading*.19:0);
  const zoom=view.zoom;
  const lens=min(h*.97,w*1.12)*zoom*view.focal, feet=view.feet;
  const eye=(menu?2.45:2.66)*max(1,.79*h/w)*view.height;
  const behind=eye*lens/(feet-sea);
  const riderX=menu?-.55:r.x;
  const shift=menu?.493:(.5+clamp(r.heading*.22,-.09,.09));
  const px=clamp(angle*.29,-.41,.41);
  // Pitch the backdrop with the road. A steep downhill should reveal the
  // fjord below the peaks, while the road stays below the far shoreline.
  const rise=fjord?clamp((grade-.08)*lens*.81,0,.57*sea):0;
  c.drawImage(view.bg,w*(-.42-px),-rise,w*1.84+.75,h+1);
  if(rise)rect(c,'#26718b',0,h-rise,w,rise);
  let far=null;
  // Draw from the horizon back to the camera. Increase spacing only where
  // several stations share a screen pixel. Preserve the actual rail positions.
  const distance=fjord?clamp(182-index+12,124,182):124;
  for(let i=index+distance;i>=0;i--){
    // Keep the coarse samples anchored to the road so distant signs, trees
    // and painted lines cannot flicker as the camera crosses a station.
    if(i-index>66&&i%4!==0||i-index>34&&i%2!==0)continue;
    const n=samples[i], z=n.s-s;
    const k=lens/max(.26,z+behind), bank=n.bank;
    const x=w*shift+(n.x-start-angle*z-riderX)*k;
    const drop=n.y-pivot.y-grade*(z+offset)-riderX*pivot.bank;
    const y=fjord?max(sea-rise*.88,sea+k*(eye+drop)):sea+k*(eye+drop);
    const near={x,y,k,bank};
    if(!far){far=near;continue}
    const {x:fx,y:fy,k:fk,bank:fb}=far;
    // Tiny overlap avoids subpixel cracks between adjoining strips.
    function band(a,b,color,up=0){
      polygon(c,color,x+k*a,y+(a*bank-up)*k+.6,x+k*b,y+(b*bank-up)*k+.6,
        fx+fk*b,fy+(b*fb-up)*fk-.5,fx+fk*a,fy+(a*fb-up)*fk-.5);
    }
    if(z<=120&&((i%3===0)||z>65)&&abs(n.s-30)>8&&abs(n.s%164)>4){
      const l=half+2.3+noise(i)*4;
      const d=1+noise(i+1)*2.1;
      const X=x-l*k, Y=y-l*k*bank;
      polygon(c,t.rock,X-5*k,Y,X-4.5*k,Y-k*d,X-2*k,Y-k*(d+.7),X-.6*k,Y-k*d,X+k,Y);
      polygon(c,'#ffedc44a',X-2*k,Y-k*(d+.7),X-.6*k,Y-k*d,X+k,Y,X-.5*k,Y);
    }
    if(z<(fjord?214:156)&&z>-.23*behind){
      function prop(side,gap,scale,draw){
        const u=side*(half+gap), X=x+u*k;
        if(X<-6*k*scale||X>w+6*k*scale)return;
        c.save();c.translate(X,y+bank*k*u);c.scale(k*scale,k*scale);draw();c.restore();
      }
      if((n.s===30||n.s%164===0)&&id!=='desert')prop(-1,7.8,.97,()=>chalet(c,id));
      else if(i%3===0&&n.s!==24&&n.s!==36){
        prop(-1,3.1+noise(i+4)*3,.59+noise(i)*.67,()=>tree(c,id,t,noise(i+24)));
      }
      const stride=t.water?24:id==='forest'?3:6;
      if(i%stride===0&&n.s>12)prop(1,t.water?2.73:3.2+noise(i+71)*4,.58+noise(i+12)*.57,()=>tree(c,id,t,noise(i)));
      if(fjord){
        if(n.s===12)prop(-1,1.3,1,()=>norway(c,-1));
        if(n.s===(menu&&w>h?8:12))prop(1,menu&&w>h?clamp((.79*w-x)/k-half,1,3.8):1.3,1,()=>norway(c,1));
      }
      const first=fjord&&n.s<opening.exit;
      if(abs(n.curve)>.008&&n.s%(first?10:16)===0)prop(-Math.sign(n.curve),1.27,first?1.45:1,()=>bend(c,Math.sign(n.curve),first));
      if(id==='night'&&i%12===0)prop(-1,1.2,1,()=>{
        rect(c,dark,-.06,-4.8,.12,4.8);rect(c,dark,0,-4.8,1.3,.12);
        ellipse(c,'#f9a26925',1.2,-4.4,1.2);ellipse(c,'#ffc477',1.2,-4.4,.19,.34);
      });
    }
    band(-half-16,-half+.1,t.grass);
    band(half-.1,half+(t.water?4:16),t.grass);
    if(i%3!==1&&z<95){
      const edge=half+1;
      polygon(c,'#253e3228',x-k*edge,y-k*edge*bank,fx-fk*(edge+2),fy-fk*(edge+2)*fb,x-k*(edge+6),y-k*(edge+6)*bank);
    }
    band(-half-.61,-half+.04,t.verge);
    band(half-.04,half+.61,t.verge);
    band(-half,half,t.road);
    if(z<96){
      if(i%7===0)band(-half,half,'#22283709');
      if(z<32){
        const scratch=(noise(i+126)*2-1)*(half-.15);
        band(scratch,scratch+.037,'#fff2dd10');
        for(let q=0;q<5;q++){
          const u=(noise(i*5+q)-.5)*width;
          const v=noise(i+q+417);
          const size=k*.016;
          const X=x+(fx-x)*v+(k+(fk-k)*v)*u;
          const Y=y+(fy-y)*v+(bank*k+(fb*fk-bank*k)*v)*u;
          rect(c,q%2?'#fffbdf24':'#24333c33',X,Y,size*3,size);
        }
      }
      if(id==='alpine'||id==='night'||fjord){
        if(i%4<2)band(-.084,.084,t.line);
      }else{
        band(-.21,-.07,t.line);band(.07,.21,t.line);
      }
      for(const side of [-1,1]){
        const edge=side*half;
        band(edge-side*.34,edge-side*.21,white);
        if(fjord&&brakeStrip(n.s))band(edge-side*(n.s+1===opening.poles?2.5:1.55),edge-side*.42,'#ff6526');
      }
      if(z<52){
        const stud=(u,color)=>{
          // Project just inside the strip so the next overlapping
          // shoulder segment cannot cut off the near half of a stud.
          const X=.86*(x+u*k)+.14*(fx+u*fk),Y=.86*(y+u*bank*k)+.14*(fy+u*fb*fk);
          rect(c,'#222734a6',X-.135*k,Y-.045*k,.27*k,.086*k);
          rect(c,color,X-.103*k,Y-.032*k,.206*k,.049*k);
        };
        if(i%2===0){
          stud(.64-half,white);stud(half-.64,white);
        }
        if(i%4===3)stud(0,t.line);
      }
      // Roll through the moving shadows cast by the downhill-side rail.
      band(half-1.14,half-1.45,'#1e1d352b');
      if(i%2===0){
        const u=half-1.46,v=half+.6;
        polygon(c,'#1e1d352b',x+v*k,y+v*k*bank,x+u*k,y+(u*bank+.27)*k,
          x+u*k,y+(u*bank+.31)*k,x+v*k,y+(v*bank+.04)*k);
      }
    }
    for(const side of [-1,1]){
      const u=side*(half+.6), X=x+u*k, Y=y+bank*k*u, A=fx+u*fk, B=fy+u*fk*fb;
      if((X<-k&&A<-fk)||(X>w+k&&A>w+fk)) continue;
      if(i%2===0&&z<92)rect(c,'#49515a',X-k*.05,Y-k*.75,k*.1,k*.75);
      polygon(c,id==='night'?'#666a89':'#9da7ac',X,Y-k*.79-.6,A,B-fk*.79-.6,A,B-fk*.49+.6,X,Y-k*.49+.6);
      if(z<86){
        if(fjord&&brakeStrip(n.s)){
          const sx=(X+A)*.5,sy=(Y+B)*.5,sz=(k+fk)*.5;
          rect(c,'#ff4c16',sx-.075*sz,sy-3.24*sz,.15*sz,3.24*sz);
          for(const stripe of [1.65,2.52,3])rect(c,'#fff9e4',sx-.075*sz,sy-(stripe+.18)*sz,.15*sz,.18*sz);
        }
        polygon(c,id==='night'?'#b4b6d8':'#fff4d8',X,Y-k*.79,A,B-fk*.79,A,B-fk*.71,X,Y-k*.71);
        polygon(c,'#3444579a',X,Y-k*.59,A,B-fk*.59,A,B-fk*.52,X,Y-k*.52);
        if(i%4===0)rect(c,'#ff6b2b',X-k*.08,Y-k*.71,k*.16,k*.17);
      }
    }
    if(n.s===length){
      for(const d of [-1,1])rect(c,'#ff522b',x+d*k*half-k*.18,y-k*5,k*.36,k*(5+bank*d*half));
      for(let j=0;j<24;j++)for(let q=0;q<3;q++)
        rect(c,(q+j)%2?white:dark,x+(j-12)*k*width/24,y+k*(-5+q*.4),k*width/24+.5,k*.4+.5);
      band(-half,half,white);
    }
    if(fjord&&z>92){
      c.globalAlpha=min(.94,(z-92)*.005);
      band(-half-16,half+4,'#c7c6d3');
      c.globalAlpha=1;
    }
    far=near;
    if(z+behind<=.26||y>h+2*k&&z<0)break;
  }
}

// Rasterize only the small rider layer. Each triangle belongs to a single
// rigid bone in the shared kit. This retains real articulated crashes and a
// separately moving board on browsers where WebGL2 is unavailable.
class Sprite{
  constructor(){
    this.rider=new Rider();
    const {position,color,skinIndex}=this.rider.mesh.geometry.attributes;
    this.xyz=position.array;
    this.colors=new Float32Array(this.xyz.length);
    this.rgb=color;
    this.bones=skinIndex.array;
    this.transformed=new Float32Array(this.xyz.length);
    this.version=-1;
  }
  size(n){
    if(n===this.n)return;
    this.n=n;
    this.layer=sheet(n,n);
    this.ctx=this.layer.getContext('2d',{willReadFrequently:true});
    this.pixels=this.ctx.createImageData(n,n);
    this.depth=new Float32Array(n*n);
  }
  render(c,baseX,baseY,scale,yaw,pitch,center,falling,menu,dpr){
    const {rider,xyz,colors,rgb,bones,transformed:out}=this;
    const span=falling?4.7:2.58;
    const size=span*scale;
    this.size(clamp(ceil(size*dpr/32)*32,128,menu?704:448));
    const {n,pixels,depth}=this;
    const bytes=pixels.data;
    bytes.fill(0);
    depth.fill(-1e5);
    if(this.version!==rgb.version){
      for(let i=0;i<colors.length;i++)colors[i]=255*Math.pow(rgb.array[i],.455);
      this.version=rgb.version;
    }
    const cy=cos(yaw),sy=sin(yaw),cp=cos(pitch),sp=sin(pitch);
    const unit=n/span, midY=falling?.5:.79;
    const dx=center?.x||0,dz=center?.z||0;
    rider.mesh.updateMatrixWorld(true);
    const skeleton=rider.mesh.skeleton.bones;
    for(let i=0,b=0;i<xyz.length;i+=3,b+=4){
      const m=skeleton[bones[b]].matrixWorld.elements;
      const u=xyz[i],v=xyz[i+1],w=xyz[i+2];
      const x=m[0]*u+m[4]*v+m[8]*w+m[12]-dx;
      const y=m[1]*u+m[5]*v+m[9]*w+m[13];
      const z=m[2]*u+m[6]*v+m[10]*w+m[14]-dz;
      const f=sy*x+cy*z;
      out[i]=n*.5+unit*(cy*x-sy*z);
      out[i+1]=n*midY+unit*(sp*f-cp*y);
      out[i+2]=unit*(sp*y+cp*f);
    }
    // A tiny depth buffer keeps the number, boot laces and board hardware
    // legible without sorting intersecting body parts.
    for(let i=0;i<out.length;i+=9){
      const x=out[i],y=out[i+1],z=out[i+2];
      const bx=out[i+3],by=out[i+4],bz=out[i+5],cx=out[i+6],cy=out[i+7],cz=out[i+8];
      const u=bx-x,v=by-y,w=bz-z,l=cx-x,m=cy-y,o=cz-z;
      const area=u*m-v*l;
      if(area>=-.01)continue;
      const x0=max(0,ceil(min(x,bx,cx))),x1=min(n-1,floor(max(x,bx,cx)));
      const y0=max(0,ceil(min(y,by,cy))),y1=min(n-1,floor(max(y,by,cy)));
      if(x0>x1||y0>y1)continue;
      const sx=(m*w-v*o)/area,sy=(u*o-l*w)/area;
      const light=.78+.38*max(-.49,(.54-.57*sx+.7*sy)/Math.sqrt(1+sx*sx+sy*sy));
      const rr=colors[i]*light,gg=colors[i+1]*light,bb=colors[i+2]*light;
      for(let Y=y0;Y<=y1;Y++){
        const j=Y-y;
        let a=u*j-v*(x0-x),b=(x0-x)*m-j*l,d=z+j*sy+(x0-x)*sx;
        for(let X=x0,p=Y*n+x0;X<=x1;X++,p++,a-=v,b+=m,d+=sx){
          if(a>.0001||b>.0001||a+b<area-.0001||d<=depth[p])continue;
          depth[p]=d;
          const k=p*4;
          bytes[k]=rr;bytes[k+1]=gg;bytes[k+2]=bb;bytes[k+3]=255;
        }
      }
    }
    this.ctx.putImageData(pixels,0,0);
    ellipse(c,'#161b2866',baseX-scale*.08,baseY,scale*(falling?.79:.56),scale*.109);
    if(!falling)ellipse(c,'#10172196',baseX,baseY,scale*(.19+.29*abs(sin(yaw))),scale*.056);
    c.drawImage(this.layer,baseX-.5*size,baseY-midY*size,size,size);
  }
}

export class Compat{
  constructor(canvas,course){
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
    this.backend='Canvas 2D';
    this.sprite=new Sprite();
    this.budget=900000;
    this.load(course);
  }
  load(course){
    this.course=course;
    this.samples=survey(course);
    this.pan=0;this.bg=null;this.lastS=0;this.lastMode=null;
    this.sprite.rider.reset();this.falling=false;
  }
  resize(w,h,dpr){
    this.w=w;this.h=h;this.dpr=dpr;this.frames=0;this.time=0;this.scale();
  }
  scale(){
    const budget=this.quality==='high'?1700000:this.quality==='low'?450000:this.budget;
    const ratio=min(this.dpr,Math.sqrt(budget/(this.w*this.h)));
    this.canvas.width=max(1,floor(this.w*ratio));
    this.canvas.height=max(1,floor(this.h*ratio));
    this.ratio=ratio;this.bg=null;
  }
  adapt(dt,mode,q){
    if(q!==this.quality){this.quality=q;this.scale()}
    if(mode!=='play'||q!=='auto'||dt<=0||dt>1.5||this.lastMode!==mode){
      this.frames=this.time=0;return;
    }
    // A software GPU may stall repeatedly on high resolution displays.
    // Count those frames without letting one hitch dominate the sample.
    this.frames++;this.time+=min(dt,.25);
    if(this.time>2.4){
      const avg=this.time/this.frames;
      const budget=clamp(this.budget*(avg>.029?.73:avg<.018?1.1:1),300000,1200000);
      if(this.budget!==budget){
        this.budget=budget;
        if(this.ratio<this.dpr||budget<this.w*this.h*this.dpr*this.dpr)this.scale();
      }
      this.time=this.frames=0;
    }
  }
  draw(state,settings,dt,mode){
    this.adapt(dt,mode,settings.quality);
    dt=min(.1,dt);
    const {w,h,ctx:c,ratio,sprite}=this;
    const menu=mode==='menu',portrait=w/h<.94;
    const r=menu?{s:3,x:0,heading:0}:state;
    const low=settings.camera==='low',wide=settings.camera==='wide';
    const motion=settings.motion??1;
    const lens=rideLens(menu?0:r.v,motion);
    this.focal=lens.focal;
    this.zoom=menu?1:settings.zoom||1;
    this.height=menu?1:(low?.69:wide?1.29:1)*lens.height/Math.sqrt(this.zoom);
    this.feet=h*(menu?(portrait?.605:.797):portrait?.731:.797);
    const sea=h*(menu?(portrait?.365:.464):low?.45:wide?.313:.385);
    if(!this.bg||sea!==this.sea){
      this.sea=sea;
      this.bg=horizon(this.course.id,w,h,sea,ratio);
    }
    c.setTransform(ratio,0,0,ratio,0,0);
    const rider=sprite.rider;
    let focus=null;
    if(menu||!r.crashed){
      if(this.falling||this.lastS>r.s+1)rider.reset();
      this.falling=false;
      if(menu)this.pan+=dt*motion;
      rider.update(dt,menu?{...settings,time:this.pan,speed:10,lean:.22+.03*sin(this.pan*1.8),tuck:.225+.032*cos(this.pan*1.5)}:{...settings,...state,speed:r.v});
    }else{
      if(!this.falling){
        const hit=abs(r.x)>this.course.width/2;
        rider.crash({vx:hit?-Math.sign(r.x)*(1.65+abs(r.vx)*.45):r.vx,vy:min(4,1+.14*r.v),vz:-r.v*.88});
        this.falling=true;
      }
      focus=rider.tumble(mode==='play'?dt:0);
    }
    landscape(c,this,focus?{s:r.s-clamp(focus.z,-9,0),x:r.x+focus.x,heading:0}:r,menu);
    const size=menu?min(h*(portrait?.225:.346),w*(portrait?.36:.28)):
      min(w*.204,h*(low?.229:wide?.146:.183))*Math.sqrt(this.zoom);
    const X=menu?w*(portrait?.638:.687):this.falling?w*.5:w*(.5+clamp(r.heading*.22,-.09,.09));
    const yaw=menu?(settings.stance==='goofy'?1:-1)*(.99+.055*sin(this.pan*.45)):r.heading*.68+(settings.stance==='goofy'?.19:-.19);
    const pitch=menu?.169:this.falling?.56:low?.107:wide?.42:.31;
    if(!menu&&!this.falling&&abs(r.slide)>.2){
      for(const k of [-1,1]){
        const a=X+size*k*.34*r.slide,b=a-h*r.heading*.57;
        polygon(c,'#20202d8a',a-size*.034,this.feet,a+size*.034,this.feet,b+size*.061,h,b-size*.061,h);
      }
      for(let i=0;i<15;i++){
        const p=(r.time*2+noise(i))%1;
        ellipse(c,'#fff8e130',X+size*(noise(i+75)-.5+p*.35),this.feet+size*p*.28,(.035+.1*p)*size);
      }
    }
    sprite.render(c,X,this.feet,size*(this.falling?.71:1),yaw,pitch,focus,this.falling,menu,ratio);
    this.lastMode=mode;this.lastS=r.s;
  }
  dispose(){
    const {rider}=this.sprite;
    rider.mesh.skeleton.dispose();
    rider.group.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()});
    this.bg=null;
  }
}
