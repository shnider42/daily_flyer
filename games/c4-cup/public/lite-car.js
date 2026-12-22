// Software renderer for the same low wedge, glass hatch and four round lamps.
// All coordinates use the WebGL car's local axes and meters.
import {dent,cracks,flatDrop,brokenLight} from './wreck.js';
const tau=Math.PI*2, ink='#141925', glass='#132535', silver='#d8e1e3';
const paints=new Map();
function shades(hex){
  if(!paints.has(hex)){
    const n=parseInt(hex.slice(1),16),rgb=[n>>16,(n>>8)&255,n&255];
    const tone=(k,l=0)=>'rgb('+rgb.map(v=>Math.min(255,Math.round(v*k+l))).join(',')+')';
    paints.set(hex,[tone(.86),tone(.7),tone(.5),tone(.82,43)]);
  }
  return paints.get(hex);
}

export function liteCar(ctx,project,livery,braking,w=null){
  const {base,accent,secondary,number}=livery;
  const center=project(0,.5,0);
  if(!center||center[2]<3.05)return;
  const ref=project(0,1.5,0),scale=Math.hypot(ref[0]-center[0],ref[1]-center[1]);
  if(scale<.55)return;
  const near=scale>36,mid=scale>21;
  const [side,back,low,light]=shades(base);
  const deformed=w&&(w.front+w.rear+w.left+w.right>0||w.wheels.some(x=>x>.1));
  // Badge and lamp planes extrapolate a unit below the car. Clamping their
  // basis to the road would squash the markings on the first minor dent.
  const p=deformed?(x,y,z)=>{
    const v=dent(w,x,Math.max(.19,y),z);
    if(y<.19)v[1]=Math.max(y<0?-2:.01,v[1]+y-.19);
    return project(...v)
  }:project;
  const tire=(s,z)=>w?.wheels[(z<0?0:2)+(s<0?0:1)]||0;
  const scratch=(a,b,width,color)=>{
    if(a[2]<.15||b[2]<.15)return;
    ctx.strokeStyle=color;ctx.lineWidth=Math.max(.5,width*scale);ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke()
  };
  function poly(color,...pts){
    for(let i=0;i<pts.length;i++)if(!pts[i]||pts[i][2]<.07)return;
    ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);
    for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);
    ctx.closePath();ctx.fillStyle=color;ctx.fill();
  }
  function facing(a,b,c){
    if(!a||!b||!c)return false;
    return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])<0;
  }
  // A small projected local plane keeps badges, lamps and rims legible on bends.
  function plane(o,x,y){
    if(!o||!x||!y||o[2]<.08||x[2]<.08||y[2]<.08)return false;
    ctx.save();
    ctx.transform(x[0]-o[0],x[1]-o[1],y[0]-o[0],y[1]-o[1],o[0],o[1]);
    return true;
  }
  function disk(x,y,r,c){
    ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fillStyle=c;ctx.fill();
  }
  function type(text,x,y,w,h,c){
    if(scale*h<4.5)return;
    ctx.save();ctx.translate(x,y);
    ctx.scale(w/(text.length*19),h/23);
    ctx.font='900 32px Arial, sans-serif';ctx.fillStyle=c;
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(text,0,0,text.length*19);ctx.restore();
  }
  const F=-2.26,R=2.27;
  const rear=facing(p(-.86,.2,R),p(.86,.2,R),p(0,.79,R));
  const front=facing(p(.85,.2,F),p(-.85,.2,F),p(0,.55,F));
  const left=facing(p(-.9,.1,-1.8),p(-.9,.1,1.8),p(-.9,.75,0));
  const right=facing(p(.9,.1,1.8),p(.9,.1,-1.8),p(.9,.75,0));
  const bands=number==='27' ? [[-.235,-.031,accent],[.031,.235,accent]]:
    number==='96'? [[-.157,.157,accent]]:
    number==='03'? [[-.46,-.16,accent],[-.13,-.1,accent]]:
    number==='84'? [[-.05,.27,accent],[-.18,-.08,secondary]]:
    number==='88'? [[-.2,-.086,accent],[-.06,.06,'#9743cd'],[.086,.2,secondary]]:
    number==='14'? [[-.325,-.1,accent],[-.055,.055,secondary],[.1,.325,accent]]:
    number==='52'? [[-.22,.22,secondary],[-.19,.19,accent]]:
    [[.26,.46,accent],[.19,.235,secondary]];
  function stripes(ya,za,yb,zb){
    for(const [a,b,c] of bands){
      poly(c,p(a,ya,za),p(b,ya,za),p(b,yb,zb),p(a,yb,zb));
    }
  }
  poly('rgba(6,10,15,.43)',p(-.78,.01,-2.32),p(.78,.01,-2.32),p(1.019,.01,-2.03),p(1.03,.01,2.11),
    p(.79,.01,2.39),p(-.79,.01,2.39),p(-1.03,.01,2.11),p(-1.019,.01,-2.03));
  // Distant cars use less than a dozen paths. At race speeds the paint,
  // canopy and brake light state are all that survive at this size.
  if(!mid){
    const [a,b]=rear?[R,F]:[F,R];
    const x=left?-1:1, high=rear?.79:.546,far=rear?.546:.79;
    if(left||right)poly(side,p(.885*x,.1,a),p(.885*x,high,a),p(.885*x,far,b),p(.885*x,.1,b));
    poly(base,p(-.885,.546,F),p(.885,.546,F),p(.885,.79,R),p(-.885,.79,R));
    if(front||rear){
      poly(back,p(-.885,.105,a),p(.885,.105,a),p(.885,high,a),p(-.885,high,a));
      poly(ink,p(-.885,.105,a),p(.885,.105,a),p(.885,.246,a),p(-.885,.246,a));
      for(const s of [-1,1]){
        const y=rear?.59:.395;
        poly(rear?(braking?'#ff6f21':'#a71a1e'):silver,p(s*.315,y-.09,a),p(s*.75,y-.09,a),p(s*.75,y+.09,a),p(s*.315,y+.09,a));
      }
    }
    poly(glass,p(-.81,high,rear?1.69:-.43),p(.81,high,rear?1.69:-.43),
      p(.648,1.158,rear?.79:.235),p(-.648,1.158,rear?.79:.235));
    if(left||right)poly(glass,p(x*.81,.739,-.43),p(x*.648,1.158,.235),p(x*.648,1.158,.79),p(x*.81,.808,1.69));
    poly(base,p(-.648,1.158,.235),p(.648,1.158,.235),p(.648,1.158,.79),p(-.648,1.158,.79));
    return;
  }
  // Tires are wider at the ground than the lower sill.
  if(mid)for(const s of [-1,1])for(const z of [-1.23,1.22]){
    if(tire(s,z)>=.98)continue;
    const end=z+(rear?.21:-.21);
    poly('#131620',p(s*.68,0,end),p(s*.919,0,end),p(s*.926,.46,end),p(s*.68,.46,end));
  }
  for(const s of [-1,1]){
    if(s<0?!left:!right)continue;
    const a=(z,y)=>p(s*.921,y,z);
    poly(side,p(.855*s,.115,F),p(.855*s,.546,F),a(-1.29,.743),a(-.4,.735),
      a(.68,.778),a(1.24,.81),p(.885*s,.79,R),p(.885*s,.12,R));
    poly(low,p(.855*s,.12,F),p(.855*s,.224,F),a(1.64,.225),p(.885*s,.12,R));
    if(mid){
      poly(ink,a(-2.1,.395),a(-2.1,.427),a(2.13,.427),a(2.13,.395));
      poly(accent,a(-.91,.201),a(.84,.201),a(1.65,.76),a(1.49,.76),a(.69,.263),a(-.91,.263));
      if(near){
        for(let k=0;k<3;k++)poly(ink,a(-.727,.349+.065*k),a(-.475,.349+.065*k),a(-.44,.39+.065*k),a(-.692,.39+.065*k));
        poly(ink,a(.425,.64),a(.62,.64),a(.62,.681),a(.425,.681));
      }
      if(plane(a(.1,.475),a(.1-s,.475),a(.1,-.525))){
        disk(0,0,.241,ink);disk(0,0,.222,'#fffbed');
        type(number,0,.013,.32,.236,ink);ctx.restore();
      }
    }
    const abrasion=w&&(s<0?w.left:w.right);
    if(abrasion>.03)for(let j=0;j<3+abrasion*9;j++){
      const y=.395+.154*Math.sin(j*52),x=-.51+.21*Math.cos(j*8);
      scratch(a(x,y),a(x+.28+.69*abrasion,y+.05*Math.sin(j*8)),.02,j%3?'#392c28':'#c6c2b5')
    }
    for(const z of [-1.23,1.22]){
      const v=tire(s,z),d=flatDrop(v),at=(u,t)=>project(s*.921,.335-d+t,z-s*u);
      if(!plane(at(0,0),at(1,0),at(0,-1)))continue;
      if(v>=.98){
        // An empty wheel well leaves the brake disc and caliper in view.
        ctx.beginPath();ctx.arc(0,0,.363,Math.PI,tau);ctx.lineTo(.363,.107);ctx.lineTo(-.363,.107);ctx.closePath();
        ctx.fillStyle='#0e1119';ctx.fill();
        disk(0,0,.165,'#36393e');disk(0,0,.143,'#979690');disk(0,0,.09,'#656266');
        ctx.fillStyle='#992614';ctx.fillRect(.079,-.09,.07,.145);
        disk(0,0,.054,ink);disk(0,0,.024,silver);
        ctx.restore();continue
      }
      if(v>=.6){
        ctx.save();ctx.beginPath();ctx.rect(-.4,-.39,.8,.725-d);ctx.clip();
        disk(0,0,.365,'#0e121c');ctx.restore()
      }else disk(0,0,.358,'#0e121c');
      disk(0,0,.236,mid?silver:'#7b8086');
      if(mid){
        disk(0,0,.201,'#424955');
        if(near)for(let j=0;j<5;j++){
          ctx.rotate(tau/5);ctx.fillStyle='#bac8d2';ctx.fillRect(-.037,-.218,.074,.224);
        }
        disk(0,0,.052,ink);
      }
      ctx.restore();
    }
  }
  if(rear){
    const e=(x,y)=>p(x,y,R);
    if(mid)for(const s of [-1,1]){
      if(tire(s,1.22)>=.98)continue;
      poly('#14161b',p(.622*s,.01,2.153),p(.87*s,.01,2.153),e(.87*s,.22),e(.622*s,.22));
    }
    poly(back,e(-.885,.79),e(.885,.79),e(.885,.12),e(-.885,.12));
    if(w?.rear>.07){
      for(let i=0;i<13;i++){
        const x=-.885+i*.1362,X=x+.1362;
        poly(i%2?back:side,e(x,.79),e(X,.79),e(X,.125),e(x,.125))
      }
    }
    if(mid)stripes(.79,R,.18,R);
    poly(ink,e(-.884,.421),e(.884,.421),e(.884,.386),e(-.884,.386));
    poly(ink,e(-.815,.223),e(.815,.223),e(.77,.111),e(-.77,.111));
    if(w?.rear>.04)for(let j=0;j<3+w.rear*11;j++){
      const x=(w.left>w.right?-1:1)*(.53+.19*Math.sin(17*j)),y=.38+.105*Math.cos(j*19);
      scratch(e(x,y),e(x*(.7-w.rear*.43),y+.03*Math.sin(j*8)),.019,j%3?'#292626':'#cdc8bd');
    }
    if(plane(e(0,.58),e(.95,.58),e(0,-.39))){
      if(mid){
        ctx.fillStyle=ink;ctx.fillRect(-.284,-.084,.568,.153);
        type('CORVETTE',0,-.001,.515,.076,'#f8f8f8');
        ctx.fillStyle='#edece6';ctx.fillRect(-.169,.21,.338,.143);
        type('DFE '+number,0,.293,.286,.094,ink);
      }
      ctx.fillStyle=braking?'#ff5014':'#9f1528';ctx.fillRect(-.17,-.167,.34,.035);
      ctx.restore();
    }
    for(const s of [-1,1]){
      for(const cx of [.418,.671]){
        const x=s*cx;
        if(!plane(e(x,.59),e(x+1,.59),e(x,-.41)))continue;
        disk(0,0,.117,'#28131a');
        if(brokenLight(w,x)){
          disk(0,0,.099,'#080911');ctx.fillStyle='#817777';ctx.fillRect(-.025,-.049,.04,.057);
        }else{
          disk(0,0,.091,braking?'#ff2413':'#ad161d');
          if(braking||near)disk(0,0,.063,braking?'#ffb64a':'#ed2021');
        }
        ctx.restore();
      }
      if(near)for(const cx of [.46,.58]){
        const x=s*cx;
        if(!plane(e(x,.15),e(x+1,.15),e(x,-.85)))continue;
        disk(0,0,.052,silver);disk(0,0,.041,ink);ctx.restore();
      }
    }
  }else if(front){
    const e=(x,y)=>p(x,y,F);
    poly(side,e(-.855,.546),e(.855,.546),e(.855,.116),e(-.855,.116));
    if(mid)stripes(.546,F,.14,F);
    if(w?.front>.08)for(let j=0;j<3+8*w.front;j++){
      const hand=w.left>w.right?-1:1,x=hand*(.43+.31*Math.cos(j*7)),y=.319+.139*Math.sin(17*j);
      scratch(e(x,y),e(x-hand*.39*w.front,y+.037*Math.sin(j*13)),.014,j%3?'#393031':'#d2cbc0')
    }
    poly(ink,e(-.853,.434),e(.853,.434),e(.853,.4),e(-.853,.4));
    poly(ink,e(-.83,.146),e(.83,.146),e(.83,.089),e(-.83,.089));
    for(const s of [-1,1]){
      poly(ink,e(.028*s,.275),e(.44*s,.275),e(.44*s,.156),e(.028*s,.156));
      poly(ink,e(.482*s,.443),e(.811*s,.443),e(.811*s,.306),e(.482*s,.306));
      if(w&&w.front+.32*(s<0?w.left:w.right)>(s<0?.26:.5))continue;
      poly(silver,e(.51*s,.415),e(.685*s,.415),e(.685*s,.34),e(.51*s,.34));
      poly('#ff8820',e(.692*s,.415),e(.797*s,.415),e(.797*s,.34),e(.692*s,.34));
    }
  }
  // Swept shoulders and the two low flat decks.
  const hood=(x,z)=>p(x,.546+.189*((z-F)/(-.4-F)),z);
  poly(base,hood(-.855,F),hood(.855,F),p(.921,.743,-1.29),p(.921,.81,1.24),
    p(.885,.79,R),p(-.885,.79,R),p(-.921,.81,1.24),p(-.921,.743,-1.29));
  if(mid){
    for(const s of [-1,1]){
      poly(light,hood(s*.855,F),p(s*.921,.743,-1.29),p(s*.921,.81,1.24),
        p(s*.885,.79,R),p(s*.819,.795,R),p(s*.798,.74,-.49),hood(s*.764,F));
      if(near)poly('rgba(23,30,39,.21)',hood(.423*s,-2.11),hood(.745*s,-2.05),
        hood(.73*s,-1.745),hood(.411*s,-1.777));
    }
    if(w?.front>.04){
      for(let j=0;j<8;j++){
        const a=F+1.9*j/8,b=a+1.9/8;
        poly(j%3===1?side:j%3===2?light:base,hood(-.791,a),hood(.791,a),hood(.791,b),hood(-.791,b));
        stripes(.546+.189*j/8,a,.546+.189*(j+1)/8,b)
      }
      if(w.front>.41){
        const s=w.left>w.right?-1:1,x=s*.59,d=w.front;
        poly('#4e3135',hood(x,-1.83),hood(x*.68,-1.61),hood(x*.75,-1.54),hood(x*(.74-d*.66),-1.42),
          hood(x*.54,-1.59),hood(x*.6,-1.6));
        scratch(hood(x*.54,-1.59),hood(x*(.74-d*.66),-1.42),.015,'#b4b5b4')
      }
    }else stripes(.546,F,.74,-.36);
    stripes(.81,1.53,.79,R);
  }
  poly(light,p(-.885,.79,R),p(.885,.79,R),p(.882,.814,2.221),p(-.882,.814,2.221));
  // Windshield and hatch occlude each other according to the view direction.
  function windshield(){
    poly(glass,p(-.821,.737,-.43),p(.821,.737,-.43),p(.648,1.158,.235),p(-.648,1.158,.235));
    if(mid){
      poly('#314654',p(-.75,.83,-.27),p(.75,.83,-.27),p(.65,1.05,.097),p(-.65,1.05,.097));
      poly(ink,p(-.687,1.054,.085),p(.687,1.054,.085),p(.648,1.158,.235),p(-.648,1.158,.235));
    }
  }
  function hatch(){
    poly(glass,p(-.811,.808,1.69),p(.811,.808,1.69),p(.648,1.158,.79),p(-.648,1.158,.79));
    if(mid){
      poly('#2d4356',p(-.742,.921,1.363),p(.742,.921,1.363),p(.639,1.143,.835),p(-.639,1.143,.835));
      if(near)for(let j=1;j<=5;j++){
        const z=.839+.133*j,x=.632+.021*j,y=1.14-.052*j;
        poly('rgba(5,10,22,.35)',p(-x,y,z),p(x,y,z),p(x,y-.007,z+.014),p(-x,y-.007,z+.014));
      }
    }
  }
  const hatchVisible=facing(p(-.811,.808,1.69),p(.811,.808,1.69),p(.648,1.158,.79));
  const windVisible=facing(p(.821,.737,-.43),p(-.821,.737,-.43),p(-.648,1.158,.235));
  if(hatchVisible)hatch();
  if(windVisible)windshield();
  if(w&&near)for(const sign of [-1,1]){
    if(sign>0?!hatchVisible:!windVisible)continue;
    const glass=(x,t)=>sign>0?p(x*(.648+.163*t),1.158-.35*t,.79+.9*t):p(x*(.821-.173*t),.737+.421*t,-.43+.665*t);
    cracks(sign>0?w.rear:w.front,w.left,w.right,(x,y,u,v,h)=>scratch(glass(x,y),glass(u,v),h,'#b6c2ca'))
  }
  poly(base,p(-.648,1.158,.235),p(.648,1.158,.235),p(.648,1.158,.79),p(-.648,1.158,.79));
  if(mid)stripes(1.158,.235,1.158,.79);
  for(const s of [-1,1]){
    if(s<0?!left:!right)continue;
    poly(side,p(.821*s,.737,-.43),p(.648*s,1.158,.235),p(.648*s,1.158,.79),
      p(.811*s,.808,1.69),p(.86*s,.757,.8));
    poly(glass,p(.815*s,.749,-.375),p(.648*s,1.151,.242),p(.648*s,1.151,.65),p(.842*s,.773,.722));
  }
  if(mid)for(const s of [-1,1]){
    if(s<0?right:left)continue;
    poly(ink,p(.82*s,.771,-.226),p(1.045*s,.778,-.226),p(1.023*s,.84,-.291),p(.864*s,.843,-.302));
    poly(side,p(.879*s,.782,-.226),p(1.057*s,.783,-.226),p(1.033*s,.863,-.291),p(.883*s,.859,-.302));
  }
}
