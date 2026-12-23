import {wallDistance,venueEdges,furniture,setting,terrain,groundHeight,hillside,venuePlan} from './landmarks.js';
// Rasterize the panorama and trees once. Trackside positions and grandstand
// edges still use the same world projection as the cars and the banking.
const PI=Math.PI, TAU=2*PI, {abs,sin,cos,floor,min,max}=Math;
const palettes=[
  ['#367dc7','#daedf6','#a4bcc2','#739888','#53785b','#496d34','#769342','#a6a638','#cb7731'],
  ['#347bc7','#fff0d1','#b6ad99','#b69268','#a27f4d','#4b632f','#606e37','#778148','#899544'],
  ['#2083d9','#d3f0fc','#a5c4cf','#88b5b9','#568b76','#347540','#659937','#4e8127','#226548'],
  ['#4b659c','#ffd4aa','#beaea1','#927969','#796039','#8c391b','#d87428','#b4992f','#466335']
];
const inside=[1,-1,-1,1], trim=['#b93325','#236cb4','#16468c','#2980c7'];
let atlas=null;
function poly(c,color,...pts){
  c.fillStyle=color;c.beginPath();
  c.moveTo(pts[0][0],pts[0][1]);
  for(let j=1;j<pts.length;j++)c.lineTo(pts[j][0],pts[j][1]);
  c.closePath();c.fill();
}
function sheet(w,h){
  const a=typeof OffscreenCanvas==='function'?new OffscreenCanvas(w,h):document.createElement('canvas');
  a.width=w;a.height=h;return a;
}
function generate(id){
  const W=3072,H=460,sky=sheet(W,H),c=sky.getContext('2d'),p=palettes[id];
  // Small individual sprites avoid re-uploading the full set of trees
  // when rendering a cropped source on a software-backed canvas.
  const trees=[];
  let seed=794051+id*922;
  const r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  let gradient=c.createLinearGradient(0,0,0,H);
  gradient.addColorStop(0,p[0]);gradient.addColorStop(.48,p[0]);gradient.addColorStop(1,p[1]);
  c.fillStyle=gradient;c.fillRect(0,0,W,H);
  const xSun=W*.37,ySun=id===3?380:279;
  const glow=c.createRadialGradient(xSun,ySun,7,xSun,ySun,132);
  glow.addColorStop(0,'#fffbd7');glow.addColorStop(.22,'#ffedbd66');glow.addColorStop(1,'#fefcd100');
  c.fillStyle=glow;c.fillRect(xSun-132,ySun-132,264,264);
  for(let j=0;j<48;j++){
    const x=r()*W,y=220+r()*190,w=23+r()*99,h=3+r()*21;
    for(let k=-1;k<2;k++){
      const dx=x+W*k;if(dx<-w||dx>W+w)continue;
      c.fillStyle=id===3?'#ffdfbd86':'#ffffff91';c.beginPath();
      c.ellipse(dx,y,w,h*.37,0,0,TAU);
      for(let q=0;q<5;q++){
        let u=(q-2)*.30;
        c.moveTo(dx+u*w+w*.27,y);
        c.ellipse(dx+u*w,y-h*.1,w*.27,h*(.68+.54*cos(u*PI+j*.18)),0,PI,TAU);
      }
      c.fill();
    }
  }
  for(let layer=0;layer<3;layer++){
    let prev;
    const stride=[24,16,8][layer],amp=(id===2?9:id===1?82:61)*(1-layer*.28);
    for(let x=0;x<=W;x+=stride){
      const a=x*TAU/W;
      const v=.81+.19*sin(a*8+layer*2)+.12*cos(a*14+layer)+.08*sin(a*31)+.038*cos(a*79);
      const y=H-v*amp;
      if(prev){
        poly(c,p[layer+2],prev,[x,y],[x,H],[x-stride,H]);
        poly(c,y<prev[1]?'#ffffff0d':'#26342b12',prev,[x,y],[x-stride*3,H]);
      }
      prev=[x,y];
    }
  }
  if(id===2) {
    for(let j=0;j<98;j++){
      const x=r()*W,h=6+25*r(),w=6+17*r();
      c.fillStyle=j%2?'#8db2bf':'#afc1c6';c.fillRect(x,H-h,w,h);
      c.fillStyle='#67839a';for(let y=H-h+2;y<H-4;y+=4)c.fillRect(x+2,y,w-3,1.7);
    }
  }
  // A continuous tree line keeps near objects from appearing at the horizon.
  c.fillStyle=id===1?'#997f4e':id===3?'#625738':'#446948';
  for(let x=0;x<W;x+=3){
    const y=H-(id===1?3:10)*(1+.44*sin(x*TAU/128)+r()*.76);
    c.fillRect(x,y,4,H-y);
  }
  for(let k=0;k<8;k++){
    const tile=sheet(192,240),t=tile.getContext('2d');trees.push(tile);
    t.save();t.translate(96,235);
    const color=p[5+k%4],pine=(id===0||id===3)&&k>=6;
    t.fillStyle='#564434';t.fillRect(-5,-159,10,160);
    if(id===2){
      for(let j=0;j<12;j++){
        const s=j%2?1:-1,w=s*(27+59*r()),h=37*r();
        poly(t,p[j%4+5],[0,-180],[w*.42,-190-h],[w*.78,-182-h*.55],[w,-130-h],[w*.58,-166-h*.76]);
        poly(t,'#d9df7559',[0,-180],[w*.42,-190-h],[w*.78,-182-h*.55]);
      }
    } else if(pine){
      for(let b=0;b<3;b++){
        const h=-40-45*b,w=60-12*b;
        poly(t,'#225138',[-w,h],[0,h-101],[w,h],[0,h+8]);
        poly(t,'#3b7044',[-w,h],[0,h-101],[9,h-18]);
      }
    } else {
      for(let j=0;j<7;j++){
        const a=TAU*j/7+1.5,x=j===6?0:43*cos(a),y=(id===1?-145:-138)+(j===6?5:39*sin(a));
        const edge=[];
        for(let z=0;z<7;z++) {
          const theta=TAU*z/7+j,radius=32+16*r();
          edge.push([x+radius*cos(theta),y+radius*(id===1?.81:1.08)*sin(theta)]);
        }
        poly(t,color,...edge);
        for(let z=0;z<7;z++){
          const A=edge[z],B=edge[(z+1)%7],bright=A[1]+A[0]*.4-y;
          poly(t,bright<-13?'#fff0aa31':bright>12?'#172f2154':'#23321a1c',[x,y],A,B);
        }
      }
    }
    t.restore();
  }
  return {id,sky,trees};
}

export function backdrop(ctx,track,width,height,yaw,horizonY){
  const id=track.id===4?3:track.id;
  if(!atlas||atlas.id!==id)atlas=generate(id);
  const scale=max(height/518,width/1260);
  const w=atlas.sky.width*scale,h=atlas.sky.height*scale;
  ctx.fillStyle='#'+track.ground.toString(16).padStart(6,'0');ctx.fillRect(0,0,width,height);
  if(horizonY>h){ctx.fillStyle=palettes[id][0];ctx.fillRect(0,0,width,horizonY-h+1);}
  let x=width*.5-(yaw/TAU+.5)*w;
  x=((x%w)+w)%w-w;
  for(;x<width;x+=w)ctx.drawImage(atlas.sky,x,horizonY-h,w+.5,h+1);
}

function building(c,section,stand,id,key){
  const pt=(side,x,h)=>section[side](x,h);
  function strip(x,y,w,h,col){
    poly(c,col,pt(0,x,y),pt(1,x,y),pt(1,w,h),pt(0,w,h));
  }
  const high=id===2?16:7,depth=id===2?22:8;
  const far=pt(0,0,0)[2]>93;
  if(stand){
    for(let end=0;end<2;end++)
      poly(c,'#637386',pt(end,1,0),pt(end,depth,0),pt(end,depth,high),pt(end,1,1.3));
    strip(depth,high,depth,high+2.5,'#314558');
    strip(1,1,depth,high,'#40546b');
    for(let r=0;r<6;r+=far?2:1){
      const p=r/6,x=1+p*(depth-1),y=1+p*(high-1);
      strip(x,y,x,y+.22,'#8e9ba8');
      let a=pt(0,x,y+.4),b=pt(1,x,y+.4);
      if(a[2]<2||b[2]<2)continue;
      const size=max(.65,abs(pt(0,x,y+.98)[1]-a[1]));
      const fans=far?4:12;
      for(let j=0;j<fans;j++){
        const pos=(j+.53)/fans;
        c.fillStyle=['#efebd5','#d94d3a','#e6af44','#65a7ca','#263452'][(j*3+r+key+100)%5];
        c.fillRect(a[0]+(b[0]-a[0])*pos,a[1]+(b[1]-a[1])*pos,size*.71,size);
      }
    }
    if(id===2){
      strip(depth,high+2.5,depth+18,high+15,'#496781');
      for(let j=0;j<9;j+=far?3:1){
        const y=high+2.6+j*1.35;
        strip(depth+j*2,y,depth+j*2+1.2,y+.82,['#c39544','#c2cdd0','#284267','#973e38'][(j+key+800)%4]);
      }
      strip(depth+18,high+15,depth+18,high+16,'#d8dbdb');
      strip(depth,high+.2,depth,high+1.95,'#243b51');
      strip(1,0,1,1.2,trim[id]);
      return;
    }
    strip(1,0,1,1.2,trim[id]);
    strip(depth,high+2.3,.5,high+2.9,'#788793');
    strip(.5,high+2.1,.5,high+3.2,trim[id]);
    strip(.5,high+2.9,.5,high+3.2,'#f5f0df');
    strip(.5,high+2.02,.5,high+2.15,'#ececec');
    for(const end of [0,1])poly(c,'#c4ced4',pt(end,1,0),pt(end,1.16,0),pt(end,1.16,high+2.84),pt(end,1,high+2.84));
  }else{
    const h=abs(key)<=1?9:4.8;
    for(const end of [0,1])poly(c,'#afb3b7',pt(end,3,0),pt(end,11,0),pt(end,11,h),pt(end,3,h));
    strip(3,0,3,h,'#ede9dd');
    strip(3.01,0,3.01,3.6,'#293440');
    strip(3,2.9,3,3.42,'#616e73');
    strip(3,3.28,3,3.37,'#d2d7d6');
    if(h>5){
      strip(3,5.28,3,7.9,'#21394f');
      strip(3,6.86,3,7.78,'#4a657a');
      if(id===0){
        strip(11,h,7,h+3,'#93292a');
        strip(7,h+3,2,h,'#bf3730');
        for(const e of [0,1])poly(c,'#f3edd9',pt(e,2,h),pt(e,7,h+3),pt(e,11,h));
      }else strip(11,h,2,h+.2,'#a4adb0');
      strip(2,h-.32,2,h+.16,trim[id]);
    }
    if(!far)for(let j=0;j<=4;j++){
      const x0=pt(0,3,0),x1=pt(1,3,0),z=j*.25;
      const low=j%2?5:0,top=j%2?7.95:h;
      if(low>h)continue;
      const y0=pt(0,3,top),y1=pt(1,3,top);
      const x=x0[0]+(x1[0]-x0[0])*z,y=y0[1]+(y1[1]-y0[1])*z;
      const dy=(x0[1]+(x1[1]-x0[1])*z-y);
      c.fillStyle='#e7e7e0';c.fillRect(x,y,max(1,dy*.024),dy*(1-low/top));
    }
    strip(3,4.42,.6,4.52,'#afb9be');
    strip(.6,3.68,.6,4.51,trim[id]);
    strip(.6,4.36,.6,4.56,'#f7f1eb');
  }
}

export function roadside(ctx,track,project,s,d){
  const id=track.id===4?3:track.id,L=track.length,side=d>0?1:-1;
  const dist=s-L*Math.round(s/L),k=Math.round(dist/12),key=((k*313+side*67+21731)%613+613)%613;
  const custom=!!track.turns,zone=custom?setting(track,s,side):null;
  const at=a=>{
    const r=custom?side*(wallDistance(track,a,side)+2):d;
    const p=track.at(a),co=cos(p.heading),si=sin(p.heading),y=p.y+(p.bank||0)*(r-side*2);
    return (x,h,z=0)=>project(p.x+co*(r+side*x)+si*z,y+h,p.z+si*(r+side*x)-co*z);
  };
  const F=at(s),base=F(0,0);
  if(base[2]<=1||custom&&(base[0]<-ctx.canvas.width*.5||base[0]>ctx.canvas.width*1.5)) return;
  const stadium=custom?zone.pits||zone.terrace:abs(dist)<(id===2?148:62),near=base[2]<132;
  const fence=custom?zone.fence:stadium||id===2||abs(k%18)<4;
  if(id===2&&side>0&&k%7===0){
    const lamp=(x,y)=>F(.2,y,x);
    if(lamp(-3,0)[2]>1&&lamp(3,0)[2]>1){
      poly(ctx,'#586473',F(0,-.5),F(.25,-.5),F(.25,20),F(0,20));
      poly(ctx,'#263547',lamp(-3.2,17.8),lamp(3.2,17.8),lamp(3.2,20.1),lamp(-3.2,20.1));
      for(let i=-3;i<=2;i++)poly(ctx,'#fffbe4',lamp(i,18),lamp(i+.85,18),lamp(i+.85,19.8),lamp(i,19.8));
    }
  }
  if(zone?.picnic&&near){
    for(let row=0;row<2;row++){
      const d=6+row*7,y=groundHeight(terrain(track,s,side),d+2),a=F(d,y,row*4),b=F(d,y+1,row*4);
      const h=a[1]-b[1],x=a[0],v=a[1],col=['#b93028','#ecb733','#227f95','#295b38'][(key+row)%4];
      if(h<1||a[2]<2)continue;
      if((key+row)%3){
        ctx.fillStyle='#e8e2da';ctx.fillRect(x,v-2*h,h*.084,2*h);
        poly(ctx,col,[x-1.6*h,v-1.8*h],[x,v-2.5*h],[x+1.6*h,v-1.8*h]);
        poly(ctx,'#fffbe7',[x-.6*h,v-1.8*h],[x,v-2.5*h],[x+.6*h,v-1.8*h]);
      }
      for(let j=-1;j<=1;j++){
        ctx.fillStyle=j?col:'#dfdace';ctx.fillRect(x+(j*.7-.2)*h,v-h,h*.44,h);
        ctx.fillStyle='#ce9f7e';ctx.fillRect(x+(j*.7-.14)*h,v-1.26*h,h*.28,h*.29);
      }
    }
  }
  if(!stadium){
    if(!atlas||atlas.id!==id)atlas=generate(id);
    const tree=(away,h,variant,z=0)=>{
      const y=custom?groundHeight(terrain(track,s,side),away+2):0;
      const a=F(away,y-.26,z),b=F(away,y+h,z);
      if(a[2]<2||b[2]<1)return;
      const H=a[1]-b[1],W=H*(id===1?1.24:.83),x=a[0]-.5*W;
      if(H<1||x+W<0||x>ctx.canvas.width)return;
      ctx.drawImage(atlas.trees[variant],x,b[1],W,H);
    };
    if(custom){
      if(!near&&k%2&&!fence)return;
      const tight=track.at(s).curve*side>.012;
      // The isolated oak down the fall line marks the blind second apex.
      if(id===1&&side===-1&&abs((s%L+L)%L-venuePlan(track).stations['8A'])<6)tree(2.6,12.6,1);
      if(!tight&&!zone.camp&&!zone.picnic&&id!==2&&(id!==0||near&&key%3!==0)&&(!zone.open||id===3)&&(id!==1||key%4===0||zone.grove))
       tree(12+key%10,(id===1?8:zone.open?7:12)+key%6,(key+3)%8,-4);
      if(!tight&&!zone.camp&&!zone.picnic&&(id===2?side<0&&key%3===0:zone.grove||!zone.open&&(id!==1||key%4===0)||zone.open&&key%8===0))
       tree(4+key%6,(id===1?5:8)+key%6,key%8);
      if(zone.camp&&key%5!==1){
        const depth=5+key%5,near=F(depth,.38),top=F(depth,3.35),H=near[1]-top[1],w=H*1.84;
        if(near[2]>1&&H>0){
         const x=near[0]-w/2,y=top[1];
         ctx.fillStyle='#2d3327';ctx.fillRect(x-w*.023,y+H*.98,w*1.05,H*.15);
         ctx.fillStyle='#f2ebd9';ctx.fillRect(x,y,w,H);
         ctx.fillStyle='#aeb8bc';ctx.fillRect(x+w*.42,y-H*.13,w*.39,H*.14);
         ctx.fillStyle=key%2?'#c44124':'#285477';ctx.fillRect(x,y+H*.6,w,H*.13);
         ctx.fillStyle='#283949';for(let k=0;k<3;k++)ctx.fillRect(x+w*(.05+k*.32),y+.16*H,w*.25,H*.28);
         if(H>7){
          ctx.fillStyle='#161c20';
          for(const u of [.19,.82]){
            ctx.beginPath();ctx.arc(x+w*u,y+H,H*.125,0,TAU);ctx.fill()
          }
          ctx.fillStyle='#b7b5a7';ctx.fillRect(x+w*.65,y+.07*H,.01*w,H*.88);
          if(key%3){
           const color=key%2?'#e6af30':'#30759b';
           ctx.fillStyle='#63737c';ctx.fillRect(x-w*.31,y+H*.5,w*.022,H*.61);
           poly(ctx,color,[x-w*.32,y+H*.52],[x,y+H*.12],[x+w*.32,y+H*.52]);
           ctx.fillStyle='#f6ede0';ctx.fillRect(x-w*.32,y+H*.52,w*.64,H*.065);
          }
         }
        }
      }
    }else{
     if(id!==2)tree(18+key%20,14+key%8,(key+3)%8,-4);
     tree(3+key%9,8+key%7,key%8);
    }
    if(!custom&&key%7===1){
      const n=key%4,a=F(3,3.7),b=F(3,1),h=b[1]-a[1],w=h*4.7,x=a[0]-w/2;
      if(h>0&&a[2]>2){
        ctx.fillStyle='#515760';ctx.fillRect(x+.16*w,b[1]-.1*h,w*.025,h*.55);ctx.fillRect(x+.82*w,b[1]-.1*h,w*.025,h*.55);
        ctx.fillStyle=['#1e4269','#d23427','#fbd140','#eeeae2'][n];ctx.fillRect(x,a[1],w,h);
        if(h>6){
          ctx.save();ctx.fillStyle=n<2?'#ffffff':'#152c4a';ctx.font='italic 900 '+h*.62+'px Arial,sans-serif';
          ctx.textAlign='center';ctx.textBaseline='middle';
          ctx.fillText(['DFE MOTORSPORT','REDLINE OIL','APEX RADIALS','C4 CUP'][n],a[0],a[1]+h*.54,w*.9);ctx.restore();
        }
      }
    }
  }
  if(!fence)return;
  const A=at(s-6),B=at(s+6);
  if(A(0,0)[2]<1||B(0,0)[2]<1)return;
  if(stadium)building(ctx,[A,B],zone?.terrace||side!==inside[id],id,k);
  const h=id===2?4.3:3;
  for(const p of [A,F]){
    poly(ctx,'#617078',p(-1.5,0),p(-1.37,0),p(-1.37,h),p(-1.5,h));
  }
  if(near)for(let y=h;y>1;y-=.88)poly(ctx,'#6c7479',A(-1.4,y),B(-1.4,y),B(-1.4,y+.035),A(-1.4,y+.035));
}

const paints=new Map();
function css(c){
 let v=paints.get(c);
 if(!v){v='#'+c.toString(16).padStart(6,'0');paints.set(c,v)}
 return v
}
function structure(ctx,o,project,quad){
 const [x,y,z]=project(...o.focus);
 if(z < (o.bridge?-2:1))return;
 for(const [a,b,c,d,tint] of o.faces)
  quad(ctx,project(...a),project(...b),project(...c),project(...d),css(tint));
 const [a,b,c,d]=o.panelPoints.map(p=>project(...p));
 quad(ctx,a,b,c,d,css(o.panel));
 if(Math.min(a[2],b[2],c[2],d[2])<1)return;
 const w=Math.hypot(b[1]-a[1],b[0]-a[0]),h=Math.abs(a[1]+b[1]-c[1]-d[1])*.5;
 if(h<3||x+w<0||x-w>ctx.canvas.width||y+h<0||y-h>ctx.canvas.height)return;
 ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(b[1]-a[1],b[0]-a[0]));
 ctx.fillStyle=css(o.ink);ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.font=(o.bridge?'italic ':'')+'900 '+Math.max(4,h*.78)+'px Arial,sans-serif';
 ctx.fillText(o.text,0,0,w*(o.bridge?.77:.88));
 if(o.bridge)for(const v of [-1,1])for(let j=0;j<3;j++)
  ctx.fillRect(w*v*(.416+j*.022),-h*.3,w*.012,h*.6);
 ctx.restore()
}

export function venueStrip(ctx,t,project,b,dir,strip,P,Q,quad){
 const W=t.width*.5,L=t.length,a=b+dir*6,u=(b%L+L)%L,depth=Q(0)[2];
 // Lake Lloyd lies beyond the infield edge of the Daytona backstretch.
 if(t.id===2&&u>1699&&u<2515){
  const shore=(x,radius)=>Math.sqrt(Math.max(0,1-((x-2106.5)/radius)**2));
  const point=(s,z)=>project(L*.5-s,-.25,-135+z);
  const patch=(r,w,color)=>{
   const v=u+dir*6,p=shore(v,r)*w,q=shore(u,r)*w;
   quad(ctx,point(v,p),point(v,-p),point(u,-q),point(u,q),color);
  };
  patch(407,118,'#d8cc9f');patch(400,112,'#4797ac')
 }
 for(const k of [-1,1])hillside(t,a,b,k,(a,b,c,d,col)=>quad(ctx,P(...a),P(...b),Q(...c),Q(...d),css(col)),depth);
 if(b%12===0)for(let side of [-1,1])roadside(ctx,t,project,b,side*(W+6.5));
 strip(-W,W,0,0,b%12?'#606064':'#5f6063');
 venueEdges(t,a,b,(x,y,r,v,h,k,color)=>quad(ctx,P(x,h),P(y,k),Q(v,k),Q(r,h),css(color)),depth);
 const lookup=furniture(t).byStation,code=Math.round((u>L/2?u-L:u)/6);
 const fixtures=lookup.get(code);
 if(fixtures)for(const obj of fixtures)structure(ctx,obj,project,quad);
}
