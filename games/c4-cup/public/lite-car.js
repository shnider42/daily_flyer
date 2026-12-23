// Software renderer for the same low wedge, glass hatch and four round lamps.
// All coordinates use the WebGL car's local axes and meters.
import {buckled,clipReach,wreckage,loseHub,dent,cracks,brokenLight,fractures,splitEdge,fractureLines,internals,wheelPose} from './wreck.js';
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

export function liteCar(ctx,project,livery,braking,w=null,aloft=false){
  const {base,accent,secondary,number}=livery;
  const center=project(0,.5,0);
  if(!center||center[2]<3.05)return;
  const ref=project(0,1.5,0),scale=Math.hypot(ref[0]-center[0],ref[1]-center[1]);
  if(scale<.55)return;
  const near=scale>36,mid=scale>21;
  const [side,back,low,light]=shades(base);
  const ruin=buckled(w),total=ruin>.69,sever=ruin>.365;
  const tornNose=w?.collapse?.[0]>.365,tornTail=w?.collapse?.[1]>.365;
  const deformed=w&&(w.front+w.rear+w.left+w.right>0||w.wheels.some(x=>x>.1)||w.bumper?.some(x=>x>.05));
  const damage=deformed?fractures(w):null;
  // These are the same panel-space tears used to trim the 3D geometry.
  // Clip hardware, paint chips and torn edges to the visible side of the car.
  function panelDamage(panel,map,outline){
    if(!damage)return;
    const sites=damage.filter(s=>s.panel===panel);
    if(!sites.length)return;
    const path=pts=>{
      ctx.beginPath();
      for(const pt of pts)ctx.lineTo(pt[0],pt[1]);
      ctx.closePath();
    };
    ctx.save();path(outline);ctx.clip();
    for(const site of sites){
      const {open}=site;
      if(near)fractureLines(site,(x,y,X,Y,r,color)=>{
        scratch(map(x,y),map(X,Y),r*1.8,color);
      });
      if(open){
        const n=near?34:13;
        const pts=Array.from({length:n},(_,i)=>map(...splitEdge(site,tau*i/n)));
        ctx.save();path(pts);ctx.clip();
        internals(site,(a,b,c,d,f)=>poly(f,map(a,b),map(c,b),map(c,d),map(a,d)),near);
        ctx.restore();path(pts);ctx.strokeStyle='#c6b99a';ctx.lineWidth=Math.max(.62,.012*scale);ctx.stroke();
        if(near)for(let i=2;i<n;i+=4){
          const a=pts[i],b=pts[(i+1)%n],c=map(...splitEdge(site,tau*(i+.7)/n,.81));
          poly(i%3?'#dacfb5':'#786857',a,b,c);
        }
      }
    }
    ctx.restore();
    if(panel==='left'||panel==='right'){
      const sill=sites.find(site=>site.i===3||site.i===4);
      if(sill&&sill.level>.5){
        const k=Math.min(1,(sill.level-.5)*2),top=z=>.149+k*(.052+.035*Math.sin(9*z+sill.seed)+.028*Math.cos(19*z));
        for(let j=0;j<10;j++){
          const a=j*.143-.645,b=a+.143;
          poly(j%3?'#39414b':'#575f69',map(a,.101),map(b,.101),map(b,top(b)),map(a,top(a)));
          scratch(map(a,top(a)),map(b,top(b)),.015,'#ad9d87')
        }
        if(k>.33){
          poly(side,map(-.63,.147),map(.086,.15),map(.025,.037),map(-.59,.125));
          scratch(map(.025,.037),map(-.59,.125),.018,'#39414b')
        }
      }
    }
    if(panel==='nose'||panel==='tail'){
      for(const {u,open} of sites)if(open>.54){
        const a=map(u-.22*open,.184),b=map(u+.18*open,.217),c=map(u+.088*open,.033),d=map(u-.14*open,.067);
        poly(side,a,b,c,d);scratch(c,d,.013,'#b4a078');scratch(a,b,.012,'#e5d8bb')
      }
    }
  }
  // Badge and lamp planes extrapolate a unit below the car. Clamping their
  // basis to the road would squash the markings on the first minor dent.
  const p=deformed?(x,y,z,hood=false)=>{
    if(sever)z=Math.sign(z)*Math.min(Math.abs(z),clipReach(w,z<0?0:1,x,y));
    const v=dent(w,x,Math.max(.19,y),z,hood&&!tornNose);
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
  const rear=facing(project(-.86,.2,R),project(.86,.2,R),project(0,.79,R));
  const front=facing(project(.85,.2,F),project(-.85,.2,F),project(0,.55,F));
  const left=facing(project(-.9,.1,-1.8),project(-.9,.1,1.8),project(-.9,.75,0));
  const right=facing(project(.9,.1,1.8),project(.9,.1,-1.8),project(.9,.75,0));
  const bands=number==='27' ? [[-.235,-.031,accent],[.031,.235,accent]]:
    number==='96'? [[-.157,.157,accent]]:
    number==='03'? [[-.46,-.16,accent],[-.13,-.1,accent]]:
    number==='84'? [[-.05,.27,accent],[-.18,-.08,secondary]]:
    number==='88'? [[-.2,-.086,accent],[-.06,.06,'#9743cd'],[.086,.2,secondary]]:
    number==='14'? [[-.325,-.1,accent],[-.055,.055,secondary],[.1,.325,accent]]:
    number==='52'? [[-.22,.22,secondary],[-.19,.19,accent]]:
    [[.26,.46,accent],[.19,.235,secondary]];
  function stripes(ya,za,yb,zb,raised=false){
    for(const [a,b,c] of bands){
      poly(c,p(a,ya,za,raised),p(b,ya,za,raised),p(b,yb,zb,raised),p(a,yb,zb,raised));
    }
  }
  if(!aloft)poly('rgba(6,10,15,.43)',p(-.78,.01,-2.32),p(.78,.01,-2.32),p(1.019,.01,-2.03),p(1.03,.01,2.11),
    p(.79,.01,2.39),p(-.79,.01,2.39),p(-1.03,.01,2.11),p(-1.019,.01,-2.03));
  const under=facing(project(-.76,.06,-.59),project(.76,.06,-.59),project(.76,.06,.62));
  function tray(){
    const bottom=(x,z)=>p(x,.071,z);
    poly('#12171b',bottom(-.736,-1.82),bottom(.736,-1.82),bottom(.736,1.94),bottom(-.736,1.94));
    if(mid)for(const k of [-1,1]){
      scratch(bottom(.59*k,-1.56),bottom(.59*k,1.58),.068,'#485057');
      scratch(bottom(.24*k,-1.25),bottom(.24*k,1.61),.061,'#8e8377');
      scratch(bottom(.24*k,1.61),bottom(.44*k,1.97),.07,'#554d44');
      scratch(bottom(.535*k,-.68),bottom(.188*k,.192),.049,'#62686c');
      for(const z of [-1.24,1.23,.84,-.53])scratch(bottom(0,z),bottom(k*.72,z),.054,'#353a42')
    }
  }
  // Distant cars use less than a dozen paths. At race speeds the paint,
  // canopy and brake light state are all that survive at this size.
  if(!mid){
    const [a,b]=rear?[R,F]:[F,R];
    const x=left?-1:1, high=rear?.79:.546,far=rear?.546:.79;
    if(left||right)poly(side,p(.885*x,.1,a),p(.885*x,high,a),p(.885*x,far,b),p(.885*x,.1,b));
    poly(sever?ink:base,p(-.885,.546,F),p(.885,.546,F),p(.885,.79,R),p(-.885,.79,R));
    if((front&&!tornNose)||(rear&&!tornTail)){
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
    poly(total?ink:base,p(-.648,1.158,.235),p(.648,1.158,.235),p(.648,1.158,.79),p(-.648,1.158,.79));
    if(under)tray();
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
    if(mid&&!total&&!(w?.collapse?.[s<0?2:3]>.47)){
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
    panelDamage(s<0?'left':'right',a,[a(-2.09,.103),a(-2.09,.495),a(-1.29,.713),a(1.22,.768),a(2.15,.743),a(2.15,.115)]);
    for(const z of [-1.23,1.22]){
      const i=(z<0?0:2)+(s<0?0:1),v=tire(s,z);
      const pose=wheelPose(w,i),d=pose.drop;
      const at=(u,t)=>project(s*.921-u*Math.sin(pose.toe)-t*pose.camber,.335-d+t,pose.z-s*u*Math.cos(pose.toe));
      if(v>=.98&&loseHub(w,i))continue;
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
  if(rear&&!tornTail){
    const e=(x,y)=>p(x,y,R);
    if(mid)for(const s of [-1,1]){
      if(tire(s,1.22)>=.98)continue;
      poly('#14161b',p(.622*s,.01,2.153),p(.87*s,.01,2.153),e(.87*s,.22),e(.622*s,.22));
    }
    poly(back,e(-.885,.79),e(.885,.79),e(.885,.12),e(-.885,.12));
    if(mid)stripes(.79,R,.18,R);
    poly(ink,e(-.884,.421),e(.884,.421),e(.884,.386),e(-.884,.386));
    poly(ink,e(-.815,.223),e(.815,.223),e(.77,.111),e(-.77,.111));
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
    panelDamage('tail',e,[e(-.883,.79),e(.883,.79),e(.883,.12),e(-.883,.12)]);
  }else if(front&&!tornNose){
    const e=(x,y)=>p(x,y,F);
    poly(side,e(-.855,.546),e(.855,.546),e(.855,.116),e(-.855,.116));
    if(mid)stripes(.546,F,.14,F);
    poly(ink,e(-.853,.434),e(.853,.434),e(.853,.4),e(-.853,.4));
    poly(ink,e(-.83,.146),e(.83,.146),e(.83,.089),e(-.83,.089));
    for(const s of [-1,1]){
      poly(ink,e(.028*s,.275),e(.44*s,.275),e(.44*s,.156),e(.028*s,.156));
      poly(ink,e(.482*s,.443),e(.811*s,.443),e(.811*s,.306),e(.482*s,.306));
      if(w&&((w.skin?.[s<0?1:2]||0)+.55*(w.skin?.[0]||0)>.29))continue;
      poly(silver,e(.51*s,.415),e(.685*s,.415),e(.685*s,.34),e(.51*s,.34));
      poly('#ff8820',e(.692*s,.415),e(.797*s,.415),e(.797*s,.34),e(.692*s,.34));
    }
    panelDamage('nose',e,[e(-.855,.546),e(.855,.546),e(.855,.118),e(-.855,.118)]);
  }
  // Swept shoulders and the two low flat decks.
  const hood=(x,z)=>p(x,.546+.189*((z-F)/(-.4-F)),z,true);
  poly(total&&tornNose&&tornTail?ink:base,hood(-.855,F),hood(.855,F),p(.921,.743,-1.29),p(.921,.81,1.24),
    p(.885,.79,R),p(-.885,.79,R),p(-.921,.81,1.24),p(-.921,.743,-1.29));
  if(mid&&!(tornNose&&tornTail)){
    for(const s of [-1,1]){
      poly(light,hood(s*.855,F),p(s*.921,.743,-1.29),p(s*.921,.81,1.24),
        p(s*.885,.79,R),p(s*.819,.795,R),p(s*.798,.74,-.49),hood(s*.764,F));
      if(near&&!tornNose)poly('rgba(23,30,39,.21)',hood(.423*s,-2.11),hood(.745*s,-2.05),
        hood(.73*s,-1.745),hood(.411*s,-1.777));
    }
    if(w?.hood>.48&&!tornNose&&!total){
      const a=hood(-.796,-.466),b=hood(.796,-.466);
      poly('#111924',a,b,p(.796,.729,-.23),p(-.796,.729,-.23));
      for(const s of [-1,1]){
        if(s<0?!left:!right)continue;
        poly('#101521',p(.854*s,.542,F),hood(.80*s,-.466),p(.921*s,.735,-.423),p(.921*s,.743,-1.29));
        scratch(hood(.854*s,F),hood(.80*s,-.466),.012,light)
      }
      poly(base,hood(-.824,F),hood(.824,F),b,a);
      for(let j=0;j<5;j++){
        const f=j/5,g=(j+1)/5;
        stripes(.546+.184*f,F+1.794*f,.546+.184*g,F+1.794*g,true)
      }
      scratch(a,b,.012,light)
    }else if(!tornNose)stripes(.546,F,.74,-.36);
    if(!tornTail)stripes(.81,1.53,.79,R);
  }
  if(!tornTail)poly(light,p(-.885,.79,R),p(.885,.79,R),p(.882,.814,2.221),p(-.882,.814,2.221));
  panelDamage('hood',hood,[hood(-.855,F),hood(.855,F),hood(.91,-1.3),hood(.877,-.438),hood(-.877,-.438),hood(-.91,-1.3)]);
  const deck=(x,z)=>p(x,.81-.02*(z-1.53)/.74,z);
  panelDamage('deck',deck,[deck(-.889,1.53),deck(.889,1.53),deck(.889,R),deck(-.889,R)]);
  // Windshield and hatch occlude each other according to the view direction.
  function windshield(){
    poly(glass,p(-.821,.737,-.43),p(.821,.737,-.43),p(.648,1.158,.235),p(-.648,1.158,.235));
    if(mid){
      poly('#314654',p(-.75,.83,-.27),p(.75,.83,-.27),p(.65,1.05,.097),p(-.65,1.05,.097));
      poly(ink,p(-.687,1.054,.085),p(.687,1.054,.085),p(.648,1.158,.235),p(-.648,1.158,.235));
    }
  }
  function hatch(){
    if(w?.glass?.[1]>=.8){
      const at=(x,t)=>p(x*(.648+.163*t),1.158-.35*t,.79+.9*t);
      poly('#080b11',at(-1,0),at(1,0),at(1,1),at(-1,1));
      for(const k of [-1,1]){
        scratch(at(.76*k,.05),at(-.76*k,.91),.044,'#58616d');
        scratch(at(.76*k,.05),at(-.76*k,.91),.014,'#a4abb1');
      }
      if(near)for(let j=0;j<12;j++){
        const a=j/6-1,b=(j+1)/6-1;
        poly(j%2?'#a5c7d1':'#315161',at(a,1),at(b,1),at(b-.035,.935+.051*Math.cos(j*4)))
      }
      return;
    }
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
  if(hatchVisible&&!total&&!tornTail)hatch();
  if(windVisible&&!total)windshield();
  if(w&&near&&!total)for(const sign of [-1,1]){
    if(sign>0?!hatchVisible:!windVisible)continue;
    const glass=(x,t)=>sign>0?p(x*(.648+.163*t),1.158-.35*t,.79+.9*t):p(x*(.821-.173*t),.737+.421*t,-.43+.665*t);
    if(sign>0&&(w.glass?.[1]>=.8||tornTail))continue;
    cracks(w.glass?.[sign>0?1:0]??(sign>0?w.rear:w.front),w.left,w.right,(x,y,u,v,h)=>scratch(glass(x,y),glass(u,v),h,'#b6c2ca'))
  }
  poly(base,p(-.648,1.158,.235),p(.648,1.158,.235),p(.648,1.158,.79),p(-.648,1.158,.79));
  if(mid&&!total)stripes(1.158,.235,1.158,.79);
  for(const s of [-1,1]){
    if(s<0?!left:!right)continue;
    poly(total?ink:side,p(.821*s,.737,-.43),p(.648*s,1.158,.235),p(.648*s,1.158,.79),
      p(.811*s,.808,1.69),p(.86*s,.757,.8));
    if(!total)poly(glass,p(.815*s,.749,-.375),p(.648*s,1.151,.242),p(.648*s,1.151,.65),p(.842*s,.773,.722));
  }
  if(mid)for(const s of [-1,1]){
    if(total||(s<0?right:left)||w?.skin?.[s<0?3:4]>=.65)continue;
    poly(ink,p(.82*s,.771,-.226),p(1.045*s,.778,-.226),p(1.023*s,.84,-.291),p(.864*s,.843,-.302));
    poly(side,p(.879*s,.782,-.226),p(1.057*s,.783,-.226),p(1.033*s,.863,-.291),p(.883*s,.859,-.302));
  }

  if(sever){
    const faces=[];
    const put=(a,b,c,d,color)=>{
      const z=(a[2]+b[2]+c[2]+d[2])*.25;
      if((front&&z>.76||rear&&z<-.48)&&!(tornNose&&tornTail))return;
      const A=project(...a),B=project(...b),C=project(...c),D=project(...d);
      faces.push([A[2]+B[2]+C[2]+D[2],color,A,B,C,D])
    };
    wreckage(w,base,put,false,accent,false);
    faces.sort((a,b)=>b[0]-a[0]);
    for(const [,color,A,B,C,D] of faces)poly(color,A,B,C,D)
  }
  if(under)tray();
}
