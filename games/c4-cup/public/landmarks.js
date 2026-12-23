// Session-independent dimensions used by the simulation and both renderers.
// s is a signed, unwrapped distance along the racing surface in metres.
const courses=new WeakMap();
function plan(track){
 const L=track.length, nominal=track.width*.5+4.5, laguna=track.id===1;
 const stations=Object.fromEntries((track.turns||[]).map(t=>[t.number,t.s]));
 const extra=track.id===0?[
  ['1',-1,13,137],['2',-1,9,118],['3',1,6,86],['4',-1,6,82],
  ['5',-1,8,118],['6',-1,5,94],['7',-1,5,102]
 ]:track.id===2?[]:laguna?[
  ['2',1,22,162],['3',-1,17,126],['4',-1,17,134],['5',1,17,151],
  ['6',1,6,91],['8',1,4,81],['9',1,11,135],['10',-1,10,117],['11',1,10,115]
 ]:[
  ['1',-1,16,135],['IL',-1,7,123],['5',-1,15,206],
  ...(track.id===4?[
   ['6',1,5,100],['7',-1,11,138],['8',-1,11,121],['9',1,7,120],
   ['10',1,9,136],['11',-1,6,115]
  ]:[['6',1,9,136],['7',-1,6,115]])
 ];
 const lanes={};
 for(const side of [-1,1]){
  const wall=new Float32Array(L);wall.fill(nominal);
  for(const [key,sign,span,duration] of extra){
   const center=stations[key];
   if(sign!==side||!Number.isFinite(center))continue;
   for(let j=Math.floor(center-duration);j<center+duration;j++){
    if(j<231||j>=L-70)continue;
    const profile=(1+Math.cos(Math.PI*(j-center)/duration))*.5;
    const blend=Math.min(1,(j-230)/115,(L-70-j)/115);
    wall[j]=Math.max(wall[j],nominal+span*profile*blend*blend*(3-2*blend));
   }
  }
  lanes[side]=wall;
 }
 return {lanes,stations}
}
export function venuePlan(t){
 if(!courses.has(t))courses.set(t,plan(t));
 return courses.get(t)
}
export function wallDistance(track,s,side){
 if(!track.turns||track.id===2)return track.width*.5+4.5;
 const x=((s%track.length)+track.length)%track.length,i=Math.floor(x),lane=venuePlan(track).lanes[side<0?-1:1];
 return lane[i]+(lane[(i+1)%track.length]-lane[i])*(x-i)
}

// Shared surface markings. Endpoints follow both the turn radius and the
// tapered barrier, so the gravel ends exactly where the simulation hits.
export function venueEdges(track,a,b,draw,depth=0){
 const L=track.length,W=track.width*.5,lag=track.id===1;
 const u=(((a+b)/2)%L+L)%L,turns=venuePlan(track).stations,point=track.points[Math.floor(u)];
 const inside=lag?-1:1,lime=track.id===0,pits=u<Math.min(185,L*.047)||u>L-92;
 if(track.id===2){
  // Three lanes run to a double yellow boundary on the low side. The
  // outer wall is uninterrupted, with paint bands in each racing turn.
  const edge=(x,y,l,h,c)=>draw(x,y,x,y,l,h,c);
  const e=W+4.5,close=depth<94,line=0xffd020;
  edge(-e,-W,0,0,0x797c80);
  edge(W,e,0,0,0x595b5e);
  for(const x of [-W,-W+.39])edge(x,x+.19,.022,.022,line);
  edge(W-.19,W,.022,.022,0xf8f4e9);
  for(const k of [-1,1]){
   const x=W*k/3;
   edge(x,x+.058,.009,.009,0x43454b);
   if(Math.floor(u/6)%4===0)edge(x,x+.12,.019,.019,0xecebe0);
   if(close)for(const d of [.65,1.64])edge(x+k*d,x+k*d+.15,.01,.01,0x56575c);
  }
  edge(-e,-e+.33,.02,.02,0x587831);
  const wall=(d,t,h,c)=>edge(d,d,t,h,c);
  wall(-e,0,.58,0xcfccc0);
  wall(e,0,1.32,0xe7e6e0);
  const n=Math.floor(u/26);
  if(depth<170){
   wall(e-.026,.11,.34,0x989994);
   wall(e-.028,1.03,1.3,n%12<3?0xcb2d28:n%12<6?0x1c62a0:0xf4f2ef);
   edge(e,e+.44,1.32,1.32,0xfffdf4);
   if(close&&Math.floor(u/6)%3===0)wall(e-.045,.4,.46,0xbcb8ac);
  }
  return;
 }
 const loop=!lag&&u>turns.IL-42&&u<turns.IL+234;
 const high=lag&&u>turns[6]-80&&u<turns[9]+45;
 const fine=depth<51, distant=depth>118;
 const alternate=Math.floor(u/(Math.abs(a-b)>4?6:3.2))%2;
 for(const k of [-1,1]){
  const w=k*W,v=k*wallDistance(track,a,k),z=k*wallDistance(track,b,k);
  const wide=Math.abs(v)>W+5.15;
  const inner=point.curve*k>.0027;
  const curb=inner||loop&&Math.abs(point.curve)>.003||
    lag&&k===1&&turns[8]-u>10&&turns[8]-u<104||
    wide&&point.curve*k<-.003;
  const striped=lime?(alternate?0xf1ecd1:0xcb392f):lag?(alternate?0xe7422e:0xf8f4e6):(alternate?0xf2bc29:0xc82d26);
  const edge=(x,y,l,h,c)=>draw(x,y,x,y,l,h,c);
  // The narrow service strip is followed by raked gravel in the valley.
  const lane=pits&&k===inside;
  draw(w,v,w,z,0,0,lane?0x858584:lime?wide?0x86a549:0x719239:lag?wide?0xd8bf8d:0xc6a968:wide?0x7b984a:0x789742);
  if(wide){
   if(lime){
    if(Math.abs(u-turns[1])<133||Math.abs(u-turns[5])<87||Math.abs(u-turns[6])<75)
     draw(w+k*2.3,v-k*1.3,w+k*2.3,z-k*1.3,.012,.012,0xc6b184);
   }else if(lag&&fine){
    for(const f of [.28,.57,.84]){
     const x=v*f+w*(1-f),y=z*f+w*(1-f);
     draw(x,x+k*.17,y,y+k*.17,.012,.012,0xc7aa7c);
    }
   }else if(!lag&&(loop||Math.abs(turns[1]-u)<146||Math.abs(turns[track.id===4?10:6]-u)<134)){
    draw(w,v-k*1.25,w,z-k*1.25,.012,.012,0x8a8b89);
    edge(w,w+k*1.9,.017,.017,0x4892c9);
   }
  }
  if(curb){
   const depth=loop?1.67:lag?1.18:1.24;
   edge(w,w+k*depth,.026,.082,striped);
   if(!distant)edge(w+k*depth,w+k*(depth+.22),.082,.014,lag?0xf8f2dd:0xeee9dc);
   if(inner&&lag&&!distant&&Math.abs(point.curve)>.011)edge(w+k*.77,w+k*1.13,.115,.135,0xffbd26);
   if(inner&&loop&&!distant)edge(w+k*1.38,w+k*1.92,.125,.142,0xe82321);
  }else if(lane)edge(w+k*2.15,w+k*2.33,.023,.023,0xf6d13e);
  edge(w-k*.21,w,.026,.026,0xfaf7ea);
  if(fine)draw(v-k*.55,v,z-k*.55,z,.017,.017,lag?0x9a8b70:0x53653d);
  const barrier=(x,y,lo,hi,c)=>draw(v+k*x,v+k*y,z+k*x,z+k*y,lo,hi,c);
  if(lime){
   const tires=wide||k<0&&(u>turns[5]-60&&u<turns[7]+49);
   barrier(0,0,0,.88,tires?0x35383a:0xc3c8c3);
   if(!distant){
    for(const h of [.24,.53])barrier(-.02,-.02,h,h+.082,tires?0x1c2126:0x818b87);
    barrier(0,.35,.88,.88,tires?0x5b5f61:0xf0f1ea);
    if(tires&&fine&&Math.floor(u/6)%3===0)barrier(-.035,-.035,.1,.79,0x444648);
   }
  }else if(distant){
   barrier(0,0,0,1.02,lag?(high||wide?0x45454b:0xcfcbc2):0x5f9dde);
  }else if(lag){
   barrier(0,0,0,.94,0xcfcbc2);
   if(fine)barrier(-.02,-.02,.15,.26,0xa6a198);
   if(high||wide)barrier(-.028,-.028,.29,.89,Math.floor(u/10)%2?0x303239:0x3f4246);
   barrier(0,.32,.94,.94,0xede9dc);
  }else{
   // Three blue corrugated rails, lit along their upper folds.
   barrier(0,0,0,1.04,0x548dcc);
   for(const y of (fine?[.06,.39,.72]:[.39])){
    barrier(-.04,-.04,y,y+.08,0x325884);
    barrier(-.04,-.04,y+.22,y+.28,0x9ac9ee);
   }
   barrier(0,.27,1.04,1.04,0xc4e4f9);
  }
 }
}

// Landmark stationing is derived from the measured layout. These lists
// contain positioning data only. The server never builds graphics.
const plans=new WeakMap();
export function furniture(track){
 if(plans.has(track))return plans.get(track);
 const lag=track.id===1,S=venuePlan(track).stations,L=track.length,items=[];
 const interp=(a,b,k)=>S[a]+(S[b]-S[a])*k;
 const add=(s,o)=>{if(Number.isFinite(s))items.push({s:(s%L+L)%L,...o})};
 const bridge=(s,text,panel,ink,tire=false)=>add(s,{text,panel,ink,tire,bridge:true});
 const white=0xfffdf1,blue=0x164176,red=0xb92626;
 if(track.id===0){
  bridge(S[1]-216,'LIME ROCK PARK',0x1d4838,white);
  bridge(interp(6,7,.57),'LIME ROCK',red,white);
 }else if(track.id===2){
  for(const n of [1,2,3,4]){
   add(S[n]-56,{side:1,text:'TURN  '+n,panel:blue,ink:white});
   add(S[n]+76,{side:1,text:'DAYTONA',panel:red,ink:white});
  }
 }else if(lag){
  bridge(interp(2,3,.56),'APEX   RADIALS',0x22252c,white,true);
  bridge(interp(4,5,.47),'MONTEREY',red,white);
  bridge(S[6]-127,'LAGUNA SECA',blue,white);
  bridge(interp('8A',9,.43),'THE   CORKSCREW',white,0x222e40);
 }else{
  bridge(S[2]-93,'WATKINS GLEN',blue,white);
  bridge(S.IL-227,'C4   CORVETTE   CUP',0x9a1e20,white);
  if(track.id===4)bridge(interp(5,6,.65),'THE   BOOT',0x144275,white);
  bridge(S[track.id===4?10:6]-159,'THE   GLEN',0x144275,white);
 }
 // Driver's side braking references, in hundreds of feet. Space them
 // upstream of turn-in rather than at a generic curvature threshold.
 const brakes=track.id===0?[[1,-1,4,47],[3,1,2,20],[5,-1,3,45],[6,-1,3,34],[7,-1,2,20]]:
  track.id===2?[]:track.id===4?[[1,-1,5,55],[2,-1,2,60],['IL',-1,5,40],[6,1,2,37],[7,-1,3,41],[8,-1,4,43],[9,1,2,35],[10,1,4,42],[11,-1,2,32]]:
  lag?[[2,1,4,52],[3,-1,3,38],[4,-1,2,35],[5,1,3,47],[6,1,3,30],[8,1,4,26],[9,1,2,32],[10,-1,2,29],[11,1,3,19]]:
                     [[1,-1,5,55],[2,-1,2,60],['IL',-1,5,40],[6,1,4,42],[7,-1,2,32]];
 for(const [n,k,count,offset] of brakes){
  for(let j=1;j<=count;j++){
   const s=S[n]-offset-j*30.48;
   if(items.some(o=>o.bridge&&Math.abs(o.s-s)<7))continue;
   add(s,{side:k,text:String(lag||track.id===0?j:j*100),panel:lag?0xfaf9ec:track.id===0?0x184438:0x15344e,ink:lag?0x1a2124:white});
  }
 }
 // Each bridge and marker is a small fixed collection of world quads.
 // Canvas projects them in painter order. WebGL bakes them into two meshes.
 const byStation=new Map();
 for(const o of items){
  const p=track.at(o.s),co=Math.cos(p.heading),si=Math.sin(p.heading);
  const at=(x,y,z=0)=>[p.x+co*x+si*z,p.y+y,p.z+si*x-co*z];
  o.faces=[];
  const rect=(l,r,b,t,z,c)=>o.faces.push([at(l,b,z),at(r,b,z),at(r,t,z),at(l,t,z),c]);
  const sides=[-wallDistance(track,o.s,-1)-1.05,wallDistance(track,o.s,1)+1.05];
  if(o.bridge){
   const [l,r]=sides,b=5.9+Math.max(0,l*p.bank,r*p.bank),h=b+2.42;
   for(const x of sides){
    const bottom=x*p.bank-.55;
    rect(x-.52,x+.52,bottom,b+.1,0,0x535a62);
    rect(x-.41,x+.41,bottom,b+.1,-.5,0xc6ccd0);
    rect(x-.63,x+.63,bottom,bottom+1.8,-.52,0x484b4d);
    const k=x<0?-1:1;
    o.faces.push([at(x-k*.54,bottom,-.6),at(x-k*.54,bottom,1.3),at(x-k*.54,b,1.3),at(x-k*.54,b,-.6),0x757b82]);
    o.faces.push([at(x,b),at(x-k*3,b),at(x-k*3,b+.19),at(x,b-2.35),0x70767d]);
   }
   o.faces.push([at(l-1,b,-1),at(r+1,b,-1),at(r+1,b,1.6),at(l-1,b,1.6),0x272f36]);
   rect(l-1,r+1,b-.35,h+.14,-1,0x3c4851);
   rect(l-1,r+1,h,h+.18,-1.02,0xe5e9e7);
   if(o.tire){
    const arch=(theta,R)=>at(Math.cos(theta)*R,b-5+Math.sin(theta)*R,-.54);
    for(let i=0;i<18;i++){
     const u=.38+i*(Math.PI-.76)/18,v=u+(Math.PI-.76)/18;
     o.faces.push([arch(u,9.9),arch(v,9.9),arch(v,13),arch(u,13),i%2?0x32363b:0x252932]);
     o.faces.push([arch(u,10.23),arch(v,10.23),arch(v,10.42),arch(u,10.42),0xcfd6db]);
     o.faces.push([arch(u,12.32),arch(v,12.32),arch(v,12.47),arch(u,12.47),0xcfd6db]);
    }
   }
   // Open lattice above the red fascia of the Bailey Bridge.
   if(track.id===0&&o.s>S[6]){
    rect(l-1,r+1,h+1.9,h+2.1,0,0x444f4b);
    for(let j=0;j<9;j++){
     const a=l-1+j*(r-l+2)/9,b=a+(r-l+2)/9;
     for(const [x,y] of [[a,b],[b,a]])
      o.faces.push([at(x,h,0),at(x+.17,h,0),at(y+.17,h+2,0),at(y,h+2,0),0x4b5853]);
    }
   }
   const z=-1.1;
   o.panelPoints=[at(l-1,b,z),at(r+1,b,z),at(r+1,h,z),at(l-1,h,z)];
   o.focus=at(0,b+1.2,z);
  }else{
   const d=o.side*(wallDistance(track,o.s,o.side)+(track.id===2?3.35:.27));
   const w=track.id===2?3.2:lag||track.id===0?.64:1.03,y=track.id===2?(d-3.35)*p.bank+3.36:d*p.bank;
   rect(d-.07,d+.07,y-(track.id===2?4:.46),1.8+y,0,0x52585a);
   o.panelPoints=[at(d-w,y+1.14,-.09),at(d+w,y+1.14,-.09),at(d+w,y+2.49,-.09),at(d-w,y+2.49,-.09)];
   o.focus=at(d,y+1.82,-.09);
  }
  const code=Math.round((o.s>L/2?o.s-L:o.s)/6);
  if(!byStation.has(code))byStation.set(code,[]);
  byStation.get(code).push(o)
 }
 const plan={items,byStation};plans.set(track,plan);return plan
}

// Per-side sight lines. Keep the top of Laguna's hill open, allowing the
// leading oak and the drop to be read as the braking and aiming references.
export function setting(track,s,side){
 const L=track.length,{stations:S}=venuePlan(track),lag=track.id===1;
 const u=(s%L+L)%L,lap=Math.min(u,L-u);
 const apex=(n,r)=>Math.abs(u-S[n])<r;
 if(track.id===0){
  const pits=side>0&&lap<63;
  const picnic=side<0&&(lap<146||apex(1,110))||side>0&&(apex(3,77)||apex(4,85)||apex(5,64));
  const grove=u>S[5]-55&&u<S[7]+112;
  return {pits,picnic,grove,terrace:false,open:!grove&&side===1,camp:side>0&&u>S[4]+95&&u<S[5]-121,
   fence:pits||picnic||apex(1,186)||side<0&&(apex(5,119)||apex(7,158))};
 }
 if(track.id===2){
  const pits=side<0&&lap<167,terrace=side>0&&lap<520;
  return {pits,terrace,open:true,grove:false,camp:side<0&&lap>355&&lap<805,
   fence:side>0||pits};
 }
 const boot=track.id===4,last=boot?11:7,penultimate=last-1;
 const pits=lap<(lag?92:138);
 const terrace=lag?side===1&&(apex(2,47)||apex(5,46)||apex(11,43)):
   side===-1&&(apex(1,102)||apex(last,56))||side===1&&apex(penultimate,52);
 const grove=lag?u>S[8]-55&&u<S[9]+74:apex(5,315)||u>S[penultimate]-327&&u<S[penultimate]-120||boot&&(apex(7,184)||apex(8,132));
 const open=lag?(u>S[2]-180&&u<S[6]-125||u>S[6]&&u<S[8]-28||u>S[10]):
  (u>S[1]+120&&u<S[4]+140||u>S.IL-230&&u<S.IL+250);
 const camp=lag?side>0&&apex(5,170):side>0&&(u>S[4]+50&&u<S.IL-258||apex(5,157)||boot&&(apex(6,94)||u>S[7]+165&&u<S[8]-135));
 const fence=pits||terrace||(lag?
  side>0&&u>S[8]-115&&u<S['8A']+47||side<0&&u>S['8A']&&u<S[9]:
  u>S[1]-145&&u<S[4]+48||u>S.IL-156&&u<S.IL+253||side<0&&apex(5,282)||boot&&(apex(7,100)||apex(8,115)||apex(9,85)));
 return {pits,terrace,grove,open,camp,fence}
}

// Folded earth beyond the rail follows the local grade. Only the outside of
// a bend has room for a tall cut. Pinch the inside strip before its vertex
// normals could converge across the road at the very tight hairpins.
const banks=new WeakMap();
export function terrain(track,s,k){
 const L=track.length;
 if(!banks.has(track))banks.set(track,{'-1':[],1:[]});
 const u=(s%L+L)%L,index=Math.floor(u),cache=banks.get(track)[k];
 if(index!==u){
  const p=terrain(track,index,k),q=terrain(track,index+1,k),w=u-index;
  return {d:p.d+(q.d-p.d)*w,run:p.run+(q.run-p.run)*w,rise:p.rise+(q.rise-p.rise)*w,
    mid:p.mid+(q.mid-p.mid)*w,grade:p.grade+(q.grade-p.grade)*w}
 }
 if(cache[index])return cache[index];
 const lag=track.id===1,W=wallDistance(track,index,k),point=track.points[index];
 const z=setting(track,index,k),S=venuePlan(track).stations;
 const n=index;
 let run=21;
 for(let m=-30;m<=30;m+=3){
  const inner=k*track.points[(index+L+m)%L].curve;
  if(inner>.0001)run=Math.min(run,.72/inner-W+.17*Math.max(0,Math.abs(m)-12))
 }
 // The straight at T1 looks down onto T3. Keep the two facing banks
 // inside the narrow land between the crest and the lower runoff.
 if(lag&&k<0){
  const gap=Math.min(Math.abs(index-S[1]-100),Math.abs(index-S[3]+36));
  run=Math.min(run,5.3+.24*Math.max(0,gap-36));
 }
 // The Heel runs parallel to the final turn, across a narrow saddle.
 if(track.id===4&&k<0){
  const gap=Math.min(Math.abs(index-S[8]-15),Math.abs(index-S[11]+52));
  run=Math.min(run,5.6+.24*Math.max(0,gap-37));
 }
 run=Math.max(.25,run);
 let rise=0;
 if(!z.pits&&!z.camp&&!z.terrace){
  const hill=(start,end,height,blend=90)=>height*Math.max(0,Math.min(1,(index-start)/blend,(end-index)/blend));
  if(track.id===0){
   const front=Math.min(index,L-index);
   rise=k<0?Math.max(0,Math.min(1,(212-front)/85))*5.75+hill(S[1]-201,S[2]+101,5.9)+
    hill(S[4]+95,S[6]+64,7)+hill(S[6]-24,S[7]+129,6):
    hill(S[2]+34,S[4]+95,5)+hill(S[5]-117,S[6]+130,4.8);
  }else if(track.id===2){
   rise=k>0?-Math.min(8,W*point.bank*1.6):0;
  }else if(lag){
   rise=k>0?hill(S[1]-90,S[2]-12,5.7)+hill(S[4]+64,S[5]-70,3.4)+hill(S[5]+55,S[8]-40,6.6)+hill(S[8]-63,S[10],6.3)+hill(S[10]+36,S[11],3.8):
    hill(S[3]+48,S[5]+100,4.9)+hill(S[5]+100,S[7]+20,6.2)+hill(S[8]-28,S[9]+80,4.9);
  }else{
   rise=k>0?hill(S[1]+155,S[3]+95,3.4)+hill(S.IL-160,S[5]-95,1.8)+hill(S[5]+126,S[6]-88,4):
    hill(S[1]+135,S[4]+112,4.6)+hill(S[4]+130,S.IL+70,3.3)+hill(S[5]-139,S[6]-95,3.3);
  }
  if(track.id===4)rise+=k>0?hill(S[6]+120,S[7]+79,4.1)+hill(S[8]+75,S[10]-88,3.6):
   hill(S[6]-18,S[7]+101,4.5)+hill(S[7]+128,S[9]+45,5.1);
  if(track.id!==2)rise*=.94+.16*Math.sin(.041*n+k)+.11*Math.sin(.075*n);
 }
 const h=rise*Math.min(1,run/15),m=Math.min(2.2,run*.33),d=k*W;
 const rim={d,run,rise:h,mid:m,grade:point.bank*k};
 cache[index]=rim;return rim
}
export function groundHeight(rim,away){
 const {mid,run,rise}=rim;
 if(away<=mid)return -.09;
 if(away>run)return rise-.09-(away-run)*.15;
 return -.09+rise*(away-mid)/(run-mid)
}
export function hillside(track,a,b,k,draw,depth=0){
 const p=terrain(track,a,k),q=terrain(track,b,k);
 const point=(r,x)=>[r.d+x*k,groundHeight(r,x)-x*r.grade];
 const t=(r,x)=>point(r,r.mid+x*(r.run-r.mid));
 const strip=(A,B,C,D,col)=>draw(A,B,D,C,col);
 if(track.id===2){
  strip([p.d,0],t(p,1),[q.d,0],t(q,1),k===1?0x727a78:Math.floor(a/29)%2?0x51923f:0x47863a);
  return;
 }
 const dry=track.id===1,band=Math.sin(a*.04+k)>.24;
 if(depth>42)return strip([p.d,0],t(p,1),[q.d,0],t(q,1),dry?0xcba96d:0x789544);
 strip([p.d,0],point(p,p.mid),[q.d,0],point(q,q.mid),dry?0xb69c68:0x6e8839);
 strip(point(p,p.mid),t(p,.62),point(q,q.mid),t(q,.62),dry?(band?0xcaa669:0xc7a364):(band?0x769443:0x749041));
 strip(t(p,.62),t(p,1),t(q,.62),t(q,1),dry?0xd1b072:0x809a4e);
}
