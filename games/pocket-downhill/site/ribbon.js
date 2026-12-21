// Geometry uses the same lateral offsets and lane widths as the simulation.
// Sample both ends of each strip independently, including the split and merge.
import {Color} from './three.module.min.js';
import {laneAt,lanes,mountainMarker,road} from './physics.js';
import {surfaces} from './surfaces.js';
const {abs,min,max,sin}=Math;
const mint=0x5bffae,blue=0x8adeff,ink=0x111a36;
const spectrum=[0xe14077,0xf97536,0xffbd48,0x56d291,0x24c3ec,0x5b79ff,0xad54f4];
const hues=[0x932953,0xb94725,0xc99833,0x17906e,0x107bae,0x344da8,0x7326b6];
const planks=[0xc69e76,0xcdab86,0xcaa77f,0xccaa81,0xd9b48c,0xceae89];
const mod=(i,n)=>(i%n+n)%n;
// A whole colour cycle is shared by every section. Sample by distance to
// keep the gradient continuous as sections stream in and back out.
const gradient=colors=>Array.from({length:336},(_,i)=>{
  const j=Math.floor(i/48),f=max(0,min(1,(i%48-12)/24));
  return new Color(colors[j]).lerp(new Color(colors[(j+1)%7]),f*f*(3-2*f));
});
const glass=gradient(hues),rim=gradient(spectrum);

export function ribbons(course,layout,from,to,solid,surface){
  const {id,forks,drops}=course,{point}=layout,w=course.width/2;
  const space=id==='prism',pier=id==='tide',city=id==='cable';
  const finish=surfaces[id],dam=id==='dam',bazaar=id==='bazaar',glow=id==='glow',orchard=id==='orchard',storm=id==='storm';
  const line=finish?.line??(space?0xcdefff:pier?0xfff6d9:0xffdab6);
  const rail=finish?.rail??(space?0x362874:pier?0x207374:0x403751);
  const edge=finish?.edge??(space?0x281557:pier?0x814e3e:0xad7a6d);
  const cap=finish?.cap??(space?0x70efff:pier?0x72eae5:0xffc492);
  const shell=finish?.shell??(space?0x201937:pier?0x503134:0x493643);
  function signFace(s,a,b,y,z,c){
    solid.quad(point(s,a,y),point(s,b,y),point(s,b,z),point(s,a,z),c);
  }
  for(let s=from;s<to;s+=2){
    const t=s+2,marker=mountainMarker(course,s);
    const wind=course.gusts?.find(g=>s>=g.from-20&&s<g.to);
    const split=lanes(course,s+1);
    for(const {side,cut} of split){
      const a=laneAt(course,s,side),b=laneAt(course,t,side);
      const center=a.center,W=a.width*.5,H=b.width*.5;
      const tint=side?cut?mint:blue:cap;
      const P=(u,x,y)=>point(s+u*2,(1-u)*(center+W*x)+u*(b.center+H*x),y);
      const pad=(u,q,l,r,h,col)=>solid.quad(P(u,l,h),P(u,r,h),P(q,r,h),P(q,l,h),col);
      const band=(l,r,h,col)=>pad(0,1,l,r,h,col);
      if(finish){
        surface.quad(P(0,-1,0),P(0,1,0),P(1,1,0),P(1,-1,0),0xffffff,0,s/10,1,t/10);
        if(dam&&s%8===0){
          band(-.11/W,.11/W,.012,line);
          pad(.11,.21,-.06/W,.06/W,.017,cap);
        }
        if(glow&&s%8===0){
          // Titanium joints join the glass panels. Keep the centre free
          // through a split so the painted cut and wide arrows stand out.
          pad(0,.106,-1,1,.011,shell);
          pad(.017,.04,-1,1,.016,0x50bfc8);
          for(const k of [-1,1])pad(.052,.081,k*.68,k,.017,tint);
        }
        if(orchard&&!side&&mod(s,10)<4)band(-.085/W,.085/W,.012,line);
        if(storm){
          for(const k of [-1,1])band(k*.055/W,k*.16/W,.012,line);
          // Gust direction is signed in road space. These blue arrows
          // start 20 metres early and point along the force, not a bend.
          if(wind&&(s-wind.from+20)%24===0){
            const d=Math.sign(wind.force);
            for(const x of [-.65,-.39,.39,.65]){
              for(const l of [-1,1]){
                const p=(a,b)=>P(.5+b*l,x+a*d/W,.03);
                solid.quad(p(-.5,.435),p(-.12,.435),p(.51,0),p(.13,0),0x63edff);
              }
            }
          }
        }
      }else if(space){
        // Recessed translucent-looking glass panels with a shifting spectrum.
        const flare=mod(s,16)===0;
        for(let i=0;i<7;i++){
          const l=i*2/7-1,r=l+2/7,j=mod(i*48+s/2,336),k=(j+1)%336;
          solid.quad(P(0,l,0),P(0,r,0),P(1,r,0),P(1,l,0),glass[j],0,0,1,1,glass[k]);
          solid.quad(P(0,l,.008),P(0,l+.012,.008),P(1,l+.012,.008),P(1,l,.008),rim[j],0,0,1,1,rim[k]);
          if(flare)pad(0,.057,l,r,.016,rim[j]);
        }
        if(flare)pad(.052,.071,-1,1,.019,0xede9ff);
      }else if(pier){
        for(let i=0;i<4;i++){
          const n=s*2+i;
          pad(i/4,(i+1)/4,-1,1,0,planks[mod(n*23+Math.floor(n/3),6)]);
          pad(i/4,i/4+.012,-1,1,.007,0x97705c);
          const offset=.8*sin(13*n);
          pad(i/4+.15,i/4+.158,offset-.17,offset+.17,.008,0xbc966b);
        }
        for(const k of [-1,1]){
          band(k*.89,k*.94,.015,0xb88253);
          pad(.23,.28,k*.904,k*.922,.025,shell);
        }
      }else{
        surface.quad(P(0,-1,0),P(0,1,0),P(1,1,0),P(1,-1,0),0xeeccd1,0,s/10,1,t/10);
        // Inset twin streetcar grooves. Only a single line is routed through a fork.
        for(const x of side?[0]:[-.51,.51]){
          for(const d of [-1,1]){
            const v=x+d*.83/W;
            band(v-.11/W,v+.11/W,.013,0x302a3c);
            band(v-.064/W,v+.038/W,.019,0xb5a6a7);
            band(v-.014/W,v+.008/W,.022,0xffdab3);
          }
        }
        if(!side){
          for(const k of [-1,1])band(k*.045,k*.015,.018,0xffb042);
          if(s%128===44||s%128===46){
            for(let i=0;i<11;i++)band(-.92+i*.172,-.835+i*.172,.026,0xf2dcc7);
          }
        }
      }
      for(const k of [-1,1]){
        const interior=k===-side;
        // Taper medians into the common roadway without fabricating a wall
        // across either entrance. Rail positions follow the collision surface.
        const margin=lane=>interior?min(.76,max(.02,abs(lane.center)-lane.width/2-.05)):.76;
        const m=margin(a),n=margin(b);
        const R=(u,dx,y)=>point(s+2*u,
          (1-u)*(center+k*(W+m))+u*(b.center+k*(H+n))+k*dx,y);
        function wall(y,z,col,dx=0){
          solid.quad(R(0,dx,y),R(1,dx,y),R(1,dx,z),R(0,dx,z),col);
        }
        const top=(x,y,h,col)=>solid.quad(R(0,x,h),R(0,y,h),R(1,y,h),R(1,x,h),col);
        wall(-.7,0,shell);
        if(!city)wall(-.35,-.19,side?tint:space?spectrum[mod(s/8|0,7)]:rail,-.008);
        solid.quad(P(0,k,0),R(0,.015,0),R(1,.015,0),P(1,k,0),edge);
        const curb=side?tint:line;
        band(k*(1-.28/W),k*(1-.14/W),.023,curb);
        if(space||side){
          band(k*(1-.48/W),k*(1-.43/W),.024,tint);
          if(s%4===0)pad(.12,.37,k*(1-.72/W),k*(1-.52/W),.025,curb);
        }
        if(dam){
          const block=s%4===0?cap:rail;
          wall(0,.19,shell);
          wall(.19,.72,block);
          wall(.72,.79,0xc8d6d9);
          top(-.105,.14,.79,0xb0c0c6);
          // Diagonal yellow paint crosses each black hazard strip.
          band(k*(1-.63/W),k*(1-.29/W),.012,0x253448);
          const stripe=(u,x)=>P(u,k*(1-x/W),.019);
          for(const u of [0,.5])solid.quad(stripe(u,.29),stripe(u+.16,.63),stripe(u+.41,.63),stripe(u+.25,.29),line);
        }else if(bazaar){
          wall(0,.16,shell);
          wall(.16,.59,rail);
          wall(.59,.72,shell);
          wall(.62,.69,cap,-.012);
          top(-.11,.13,.72,line);
        }else if(glow){
          wall(.07,.21,rail);
          wall(.14,.18,tint,-.012);
          wall(.51,.79,shell);
          wall(.61,.71,tint,-.012);
          top(-.07,.09,.79,tint);
          if(!side&&s%4===0)pad(.1,.56,k*(1-.55/W),k*(1-.39/W),.024,0xffb55f);
        }else if(orchard){
          for(const y of [.25,.61]){
            wall(y,y+.13,rail);
            top(-.04,.07,y+.13,tint);
          }
          if(m>.6&&n>.6)top(-.6,-.53,.009,0xb98265);
        }else if(storm){
          wall(.38,.78,wind?0x315b81:rail);
          wall(.54,.61,shell,-.014);
          wall(.66,.73,wind?0x6cefff:cap,-.014);
          top(-.07,.1,.78,cap);
          if(s%8===0)pad(.05,.21,k*(1-.58/W),k*(1-.34/W),.024,0xecfbff);
        }else if(!city){
          wall(.48,.76,rail);
          wall(.56,.66,tint,-.016);
          top(-.065,.082,.76,tint);
        }else{
          wall(0,.47,0x746278);
          wall(.47,.66,rail);
          top(-.12,.14,.66,side?tint:line);
          if(s%6===0)wall(.23,.35,cap,-.02);
        }
        if(s%4===0){
          const pole=(dx,y)=>R(0,dx,y);
          solid.quad(pole(-.088,-.44),pole(.088,-.44),pole(.088,.81),pole(-.088,.81),shell);
          solid.quad(pole(-.072,.48),pole(.072,.48),pole(.072,.65),pole(-.072,.65),side?tint:0xffcc63);
          if(space&&s%8===0){
            wall(.76,1.06,0x423480);
            top(-.04,.04,1.06,k===-1?0xff82d9:0x8af8fe);
          }
        }
        if(marker){
          const flag=(x,y)=>R(.5,x,y);
          solid.quad(flag(-.085,0),flag(.085,0),flag(.085,3.25),flag(-.085,3.25),0xff4608);
          for(const y of [1.66,2.52,3]){
            solid.quad(R(.49,-.089,y),R(.49,.089,y),R(.49,.089,y+.19),R(.49,-.089,y+.19),0xfffdea);
          }
          const reach=min(W*.8,drops.some(d=>d.poles===s+1)?2.4:1.5);
          for(const u of [.13,.62]){
            pad(u,u+.22,k*(1-reach/W),k*(1-.35/W),.033,0xff5714);
            pad(u+.22,u+.25,k*(1-reach/W),k*(1-.35/W),.037,0xfffced);
          }
        }
        // Keep the outside of every sharp bend obvious at speed.
        if(s%10===0&&road(course,s).curve*k<-.008&&(!interior||m>.42)){
          const v=center+k*(W+m),f=(x,y)=>point(s-.04,v+k*x,1.62+y);
          signFace(s,v-.07,v+.07,.2,1.6,shell);
          signFace(s-.01,v-.63,v+.63,.96,2.28,ink);
          signFace(s-.02,v-.55,v+.55,1.04,2.20,0xffb539);
          for(const d of [-1,1]){
            solid.quad(f(.08,d*.58),f(.51,d*.58),f(-.02,0),f(-.48,0),ink);
          }
        }
      }
    }
    if(city){
      // A planted median drops away between the diverging streets.
      if(split.length===2){
        const median=(u,side)=>{
          const q=laneAt(course,s+2*u,side);
          return point(s+2*u,q.center-side*q.width/2,-.33);
        };
        solid.quad(median(0,-1),median(0,1),median(1,1),median(1,-1),0x537266);
      }
      for(const k of [-1,1]){
        const i=k===1?split.length-1:0,side=split[i].side;
        const walk=(u,x,h)=>{
          const q=laneAt(course,s+2*u,side);
          return point(s+2*u,q.center+(q.width*.5+x)*k,h);
        };
        solid.quad(walk(0,.73,.08),walk(0,22,.08),walk(1,22,.08),walk(1,.73,.08),0xb58e82);
        solid.quad(walk(0,1.1,.095),walk(0,1.5,.095),walk(1,1.5,.095),walk(1,1.1,.095),0xd1ad96);
        solid.quad(walk(0,1.6,.1),walk(0,5,.1),walk(.02,5,.1),walk(.02,1.6,.1),0x735f6f);
      }
    }
  }
  for(const f of forks){
    // The arrows sit on the approach. Use a black keyline so they are
    // readable on both sunlit timber and the luminous orbital road.
    for(const s of [f.from-32,f.from-12]){
      if(s<from||s>=to)continue;
      for(const k of [-1,1]){
        const col=f.cut===k?mint:blue;
        const r=(dx,d,h)=>point(s+d,(w*.48+dx)*k,h);
        for(const [size,h,fill] of [[1.2,.048,ink],[1,.067,col]]){
          const p=(x,y)=>r(x*size,y*size,h);
          solid.quad(p(-.165,-1.1),p(.165,-1.1),p(.165,.34),p(-.165,.34),fill);
          for(const l of [-1,1]){
            solid.quad(p(.76*l,.06),p(0,1.5),p(0,.76),p(.76*l,-.58),fill);
          }
        }
      }
    }
    const s=f.from-20;
    if(s>=from&&s<to){
      for(const k of [-1,1]){
        const col=f.cut===k?mint:blue,m=(w+.86)*k;
        signFace(s,m-.082,m+.082,0,6.15,ink);
        signFace(s,m-.053,m+.053,4.2,6,col);
        signFace(s,k*.07,m,4.8,6.35,ink);
        signFace(s-.02,k*.17,m*.972,4.87,4.96,col);
        const count=f.cut===k?2:1;
        for(let i=0;i<count;i++){
          const P=(x,y)=>point(s-.04,(w*.82+x+i*.88-(count-1)*.44)*k,5.59+y);
          for(const l of [-1,1])solid.quad(P(-.53,l*.55),P(-.03,l*.55),P(.56,0),P(.04,0),col);
        }
      }
    }
  }
}
