// Pocket Grove field pieces, modelled in metres. Each colour is a separate
// material here and is folded into a single vertex-colour batch by world.js.
import * as T from 'three';

const { PI, sin, cos }=Math, tau=2*PI;
const ink=0x1b284b, navy=0x213773, blue=0x1f5ec3, azure=0x3696ef;
const scarlet=0xe52924, red=0xb41623, gold=0xffb522, yellow=0xffe862;
const snow=0xfffdf3, cream=0xffefc6, steel=0x919cb7, glass=0x28ceec;
const brown=0x73402d, green=0x107343, lime=0x9dd532;
const geos=new Map(), mats=new Map();

function geometry(key,create){
  if(!geos.has(key)) geos.set(key,create());
  return geos.get(key);
}
function put(p,obj,x=0,y=0,z=0){
  obj.position.set(x,y,z); p.add(obj);return obj;
}
const group=(p,x,y,z)=>put(p,new T.Group(),x,y,z);
function mesh(p,shape,color,x,y,z){
  if(!mats.has(color))mats.set(color,new T.MeshLambertMaterial({color}));
  return put(p,new T.Mesh(shape,mats.get(color)),x,y,z);
}
function box(p,c,x,y,z,w,h,d){
  const m=mesh(p,geometry('box',()=>new T.BoxGeometry()),c,x,y,z);
  m.scale.set(w,h,d);
  return m;
}
function tube(p,c,x,y,z,top,bottom,h,sides=8){
  const shape=geometry('tube'+[top,bottom,sides],()=>new T.CylinderGeometry(top,bottom,1,sides));
  const m=mesh(p,shape,c,x,y,z);
  m.scale.y=h;
  return m;
}
function gem(p,c,x,y,z,w,h=w,d=w){
  const m=mesh(p,geometry('gem',()=>new T.IcosahedronGeometry(1,0)),c,x,y,z);
  m.scale.set(w,h,d);
  return m;
}
function pole(p,c,v,w,bottom,top=bottom){
  const dist=new T.Vector3(...w).sub(new T.Vector3(...v));
  const m=tube(p,c,(v[0]+w[0])/2,(v[1]+w[1])/2,(v[2]+w[2])/2,top,bottom,dist.length(),6);
  m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dist.normalize());
  return m;
}
// A flat decal normal to +Z, e.g. paint on a sign or a piece of glazing.
function decal(p,c,z,points){
  const g=geometry('poly'+points,()=>new T.ShapeGeometry(new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))));
  return mesh(p,g,c,0,0,z);
}
function disc(p,c,x,y,z,r,d,n=8){
  const m=tube(p,c,x,y,z,r,r,d,n);
  m.rotation.x=PI/2;
  return m;
}
function sprig(p,x,y,z,s){
  const crest=group(p,x,y,z);crest.scale.setScalar(s);
  for(const side of [-1,1]){
    const half=group(crest);
    const pts=(...pairs)=>pairs.map(([a,b])=>[a*side,b]);
    decal(half,ink,.001,pts([.21,.1],[1.28,.29],[1.02,-.07],[.88,-.08],[.65,-.27],[.22,-.31]));
    decal(half,yellow,.009,pts([.21,.06],[1.15,.226],[1.02,.05],[.21,-.05]));
    decal(half,gold,.012,pts([.21,-.098],[.895,-.018],[.69,-.178],[.21,-.225]));
  }
  const shield=[[-.42,.34],[0,.44],[.42,.34],[.38,-.18],[0,-.51],[-.38,-.18]];
  decal(crest,ink,.02,shield);
  decal(crest,gold,.025,shield.map(([a,b])=>[a*.9,b*.9]));
  decal(crest,navy,.03,shield.map(([a,b])=>[a*.76,b*.77]));
  decal(crest,lime,.038,[[-.14,-.09],[-.105,.112],[.25,.255],[.17,-.01],[-.088,-.14]]);
  decal(crest,0x36bd5e,.04,[[-.122,-.1],[-.18,.046],[-.282,.096],[-.24,-.093],[-.14,-.18]]);
  decal(crest,snow,.042,[[-.17,-.23],[-.05,.016],[.14,.165],[-.121,-.24]]);
  return crest;
}
function windowUnit(p,x,y,z,w,h){
  const panel=group(p,x,y,z);
  panel.scale.set(w,h,1);
  box(panel,navy,0,0,.014,1,1,.10);
  box(panel,0x0d7dcc,0,0,.068,.875,.858,.025);
  decal(panel,glass,.083,[[-.43,-.43],[.43,-.43],[.43,-.05],[-.43,.29]]);
  decal(panel,0xa3f7fe,.087,[[-.37,-.37],[-.08,.389],[.09,.389],[-.2,-.37]]);
  decal(panel,0x72f3fc,.087,[[-.12,-.37],[.167,.389],[.242,.389],[-.045,-.37]]);
  box(panel,snow,0,0,.10,.056,.893,.05);
  box(panel,blue,0,-.493,.068,1.12,.105,.235);
  box(panel,snow,0,.49,.077,1.12,.103,.15);
}
export function cottage(){
  const g=new T.Group();
  // The narrow eave, courses and heavy ridge read separately from a low camera.
  box(g,cream,0,1.23,0,4.32,2.45,3.2);
  box(g,navy,0,.21,0,4.44,.42,3.31);
  box(g,blue,0,.45,0,4.47,.2,3.34);
  box(g,gold,0,.592,0,4.46,.092,3.33);
  box(g,navy,0,2.335,0,4.56,.21,3.38);
  box(g,steel,0,.067,1.852,2.43,.134,.808);
  box(g,snow,0,.179,1.767,2.09,.13,.513);
  for(const side of [-1,1]){
    for(const back of [-1,1])box(g,blue,side*2.086,1.433,back*1.55,.169,1.64,.206);
    const e=group(g);e.rotation.y=side===1?0:PI;
    decal(e,cream,1.602,[[-2.27,2.43],[0,4.204],[2.27,2.43]]);
    windowUnit(e,-1.49,1.465,1.609,.968,1.027);
    windowUnit(e,1.49,1.465,1.609,.968,1.027);
    sprig(e,0,3.083,1.765,.89);
    const end=group(g,side*2.161,0,0);end.rotation.y=side*PI/2;
    windowUnit(end,0,1.48,.002,2.32,1.12);
    box(end,navy,0,1.48,.126,.087,1.065,.029);
    const angle=-side*Math.atan2(1.897,2.46);
    const slope=group(g,side*1.23,3.316,0);slope.rotation.z=angle;
    box(slope,navy,0,0,0,3.12,.198,3.966);
    box(slope,snow,0,.123,0,3.15,.119,4.036);
    for(let j=0;j<5;j++){
      const course=group(slope,side*(j-2)*.624,.22,0);
      course.rotation.z=-side*.098;
      box(course,[0xff4631,0xfa362d,scarlet,0xe32224,0xd81e26][j],0,0,0,.656,.138,4.19);
      box(course,0xff7050,0,.063,.001,.645,.032,4.21);
    }
    // Recessed entry, shielded by a blue canopy and gold posts.
    box(g,navy,0,1.148,side*1.654,1.629,1.91,.166);
    box(g,ink,0,1.15,side*1.743,1.39,1.794,.07);
    for(const d of [-1,1]){
      box(e,blue,d*.34,1.146,1.794,.634,1.756,.094);
      windowUnit(e,d*.336,1.49,1.842,.521,.878);
      box(e,gold,d*.105,.858,1.901,.05,.298,.076);
      box(e,navy,d*.86,1.244,1.852,.116,2.061,.174);
      box(e,yellow,d*.86,1.344,1.956,.087,1.68,.05);
    }
    box(e,blue,0,2.22,1.892,2.224,.237,.604).rotation.x=.18;
    box(e,gold,0,2.236,2.185,2.28,.104,.16);
    for(let j=-2;j<=2;j++) box(e,j===0?yellow:snow,j*.243,2.112,2.197,.136,.092,.03);
  }
  box(g,red,0,4.45,0,.408,.272,4.27);
  box(g,scarlet,0,4.585,0,.294,.08,4.305);
  return g;
}

export function windmill(){
  const g=new T.Group();
  tube(g,navy,0,.177,0,1.218,1.217,.354,12);
  tube(g,scarlet,0,.46,0,1.144,1.186,.26,12);
  tube(g,snow,0,2.432,0,.819,1.149,3.7,12);
  for(let i=0;i<3;i++)tube(g,i===1?scarlet:red,0,1.84+i*.151,0,1.045-.013*i,1.064-.013*i,.151,12);
  for(let i=0;i<8;i++){
    const a=i*PI/4;const w=group(g,.916*sin(a),3.2,.916*cos(a));w.rotation.y=a;
    box(w,navy,0,0,0,.325,.603,.115);
    box(w,glass,0,0,.069,.196,.466,.046);
  }
  tube(g,blue,0,3.73,0,1.17,1.03,.217,12);
  tube(g,snow,0,3.851,0,1.183,1.187,.062,12);
  tube(g,cream,0,4.238,0,.902,.921,.772,12);
  tube(g,red,0,4.672,0,1.121,1.112,.183,12);
  tube(g,scarlet,0,5.428,0,.053,1.153,1.37,12);
  gem(g,gold,0,6.131,0,.139);
  box(g,navy,0,.651,1.081,.637,1.242,.179);
  box(g,blue,0,.603,1.171,.484,1.12,.053);
  box(g,glass,0,.841,1.207,.315,.334,.052);
  const fan=group(g,0,4.237,1.345);
  fan.name='rotor';fan.rotation.z=.71;
  disc(g,ink,0,4.237,1.047,.149,.679);
  for(let i=0;i<4;i++){
    const sail=group(fan);sail.rotation.z=i*PI/2;
    box(sail,ink,0,1.183,0,.104,2.304,.104);
    const sheet=group(sail,.235,1.426,0);sheet.rotation.z=-.086;
    box(sheet,snow,0,0,0,.492,1.857,.063);
    box(sheet,scarlet,0,.733,0,.518,.394,.086);
    box(sheet,scarlet,0,.36,0,.505,.125,.084);
    box(sheet,steel,0,-.882,0,.485,.117,.08);
    box(sheet,blue,.203,-.252,0,.082,1.197,.068);
  }
  disc(fan,navy,0,0,0,.293,.218);
  disc(fan,gold,0,0,.127,.237,.127);
  gem(fan,red,0,0,.202,.162,.162,.139);
  return g;
}

// Individual canopy bands have a jagged outline, subtly irregular rings and
// two-tone shading between the sun-facing tops and the cooler lower foliage.
function crown(p,colors,rings,n=8,phase=0){
  for(let j=0;j<rings.length-1;j++){
    const geometryKey='crown'+[rings,n,j,phase];
    const geo=geometry(geometryKey,()=>{
      const positions=[],uv=[],index=[];
      for(let h=0;h<2;h++){
        const [r,y,rough]=rings[j+h];
        for(let i=0;i<n;i++){
          const a=tau*i/n+phase+(j+h)*.093;
          const k=(i%2===0?1:-1),radius=r*(1+k*.076+.046*sin(i*3.94+phase));
          positions.push(radius*sin(a),y+rough*k+rough*.26*sin(i*3+phase),radius*cos(a));
          uv.push(i/n,h);
        }
      }
      for(let i=0;i<n;i++){
        const l=(i+1)%n;
        index.push(i,l,n+i,n+i,l,n+l);
      }
      const shell=new T.BufferGeometry();
      shell.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      shell.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      shell.setIndex(index);shell.computeVertexNormals();
      return shell.toNonIndexed();
    });
    mesh(p,geo,colors[j],0,0,0);
  }
}
export function tree(type=0){
  const g=new T.Group();
  pole(g,brown,[0,0,0],[.046,1.583,-.031],.314,.202);
  for(let i=0;i<4;i++){
    const a=i*PI/2+.503;
    pole(g,0x95502d,[.584*sin(a),.021,.584*cos(a)],[.046,.66,-.031],.062,.158);
  }
  if(type===2){
    for(let j=0;j<3;j++){
      const w=1.518-.236*j,base=1.09+j*1.029;
      crown(g,[0x084230,[0x0d6749,0x138150,0x2a9254][j],[0x128657,0x299955,0x48ad49][j]],
        [[.04,base,.015],[w,base+.14,.143],[w*.66,base+.84,.125],[.014,base+2.11,.002]],8,j*.58);
    }
    return g;
  }
  pole(g,brown,[.046,1.55,-.031],[-.115,3.26,.068],.204,.11);
  for(let i=0;i<3;i++){
    const a=tau*i/3+.51;
    pole(g,brown,[0,1.47+.19*i,0],[1.011*sin(a),2.572,1.011*cos(a)],.168,.094);
  }
  const cherry=type===1;
  const palette=cherry?[0x922d5a,0xcf4072,0xee6e96,0xff9dbe,0xffbeda]:[0x075e39,0x197e39,0x43a633,0x76be32,0x98d331];
  crown(g,palette.slice(0,4),[[.084,2.132,0],[1.724,2.48,.162],[1.887,3.159,.144],[1.483,3.925,.143],[.047,4.398,0]],12);
  crown(g,palette.slice(1),[[.047,3.251,0],[1.448,3.507,.154],[1.27,4.254,.14],[.681,4.862,.075],[.014,5.122,0]],10,.34);
  for(let i=0;i<10;i++){
    const a=i*tau/10+.15,r=i%2===1?1.437:1.796;
    const decor=group(g,sin(a)*r,(i%2===1?3.899:2.657)+.134*sin(i*3.76),cos(a)*r);
    decor.rotation.y=a;
    if(cherry){
      for(let k=0;k<5;k++) {
        const t=k*tau/5;
        gem(decor,snow,.136*sin(t),.136*cos(t),.028,.086,.145,.071).rotation.z=-t;
      }
      gem(decor,gold,0,0,.086,.104,.104,.068);
    }else{
      gem(decor,i%2===1?0xff4521:0xfb1b19,0,0,.015,.232,.237,.206);
      gem(decor,0xffc585,-.07,.071,.153,.048,.062,.039);
      gem(decor,lime,.075,.219,0,.075,.172,.059).rotation.z=-.901;
      box(decor,brown,0,.204,0,.038,.147,.038);
    }
  }
  return g;
}

export function fence(){
  const g=new T.Group();
  box(g,snow,0,.76,0,2.994,.169,.133);
  box(g,0xdedfd7,0,.37,0,2.994,.144,.112);
  for(const s of [-1,1]){
    const x=1.413*s;
    box(g,cream,x,.48,0,.189,.96,.192);
    box(g,navy,x,.134,0,.21,.268,.215);
    box(g,blue,x,.89,0,.225,.149,.24);
    tube(g,snow,x,1.006,0,.062,.17,.097,4).rotation.y=PI/4;
  }
  return g;
}

export function nest(index=0){
  const g=new T.Group();
  tube(g,brown,0,.036,0,.694,.635,.083,12);
  tube(g,0xc97824,0,.078,0,.771,.683,.111,12);
  // A recessed bed of straw surrounded by sixteen tilted leaves.
  tube(g,gold,0,.146,0,.773,.78,.038,12);
  tube(g,0x9e5121,0,.168,0,.631,.649,.02,12);
  for(let i=0;i<16;i++){
    const a=i*tau/16;
    const leaf=group(g,.709*sin(a),.153,.709*cos(a));leaf.rotation.y=a;
    gem(leaf,[0x60ab28,0x93c622,0x3f9629,0x74bc27][i%4],0,0,0,.189,.091,.315).rotation.x=-.421;
    gem(leaf,i%2===0?0xdd872a:yellow,0,.072,-.069,.138,.062,.208).rotation.z=.316;
    if(i%4===0)gem(leaf,index?azure:scarlet,0,.16,.117,.102);
  }
  return g;
}

// Short kicktail deck with continuous paint over the nose and kick, on both
// faces, so a flip reads clearly even at a distance.
export function board(){
  const g=new T.Group();
  const sections=[[-.766,.124,.308],[-.659,.264,.249],[-.492,.302,.205],[.506,.302,.205],[.691,.256,.268],[.763,.126,.30]];
  const stripe=[-1,-.86,-.39,-.28,.28,.39,.86,1];
  for(let i=0;i<stripe.length-1;i++){
    const c=[gold,blue,snow,scarlet,snow,blue,gold][i];
    for(const face of [0,1]){
      const geom=geometry('deck'+[i,face],()=>{
        const pts=[],uv=[],indices=[];
        for(const [z,r,y] of sections)for(const u of [stripe[i],stripe[i+1]]){
          pts.push(r*u,y-.057*face,z);uv.push(u,z);
        }
        for(let j=0;j<sections.length-1;j++){
          const n=j*2,ix=[n,n+2,n+1,n+1,n+2,n+3];
          indices.push(...(face?ix.reverse():ix));
        }
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
        geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
        geo.setIndex(indices);geo.computeVertexNormals();return geo;
      });
      mesh(g,geom,c);
    }
  }
  for(let i=0;i<sections.length-1;i++){
    const [z,x,y]=sections[i],[z2,x2,y2]=sections[i+1];
    for(const k of [-1,1])pole(g,red,[k*x,y-.026,z],[k*x2,y2-.026,z2],.03);
  }
  for(const k of [-1,1]){
    box(g,red,0,.271,k*.762,.251,.064,.029);
    const z=k*.452;
    pole(g,ink,[-.342,.091,z],[.342,.091,z],.034);
    box(g,steel,0,.146,z,.183,.065,.087);
    for(const s of [-1,1]){
      tube(g,ink,s*.29,.09,z,.094,.094,.123,8).rotation.z=PI*.5;
      tube(g,gold,s*.352,.09,z,.055,.055,.017,8).rotation.z=PI*.5;
    }
  }
  return g;
}

export function ball(){
  const g=new T.Group();
  const shell=group(g);shell.rotation.set(.286,.432,.548);
  // Contrasting diagonal sash and double pinstripe.
  const edges=[0,.306,.368,.426,.574,.632,.694,1];
  [snow,blue,yellow,scarlet,yellow,blue,snow].forEach((c,i)=>{
    const g1=geometry('sash'+i,()=>new T.SphereGeometry(.325,12,i===0||i===6?3:1,0,tau,edges[i]*PI,(edges[i+1]-edges[i])*PI));
    mesh(shell,g1,c);
  });
  return g;
}

export function berry(){
  const g=new T.Group();
  tube(g,scarlet,0,.143,0,.167,.028,.262);
  tube(g,0xff4133,0,.294,0,.121,.167,.06);
  for(let row=0;row<2;row++){
    for(let j=0;j<6;j++){
      const a=(j+row*.5)*tau/6;
      const r=.089+row*.051;
      gem(g,yellow,r*sin(a),.119+.098*row,r*cos(a),.016,.027,.014);
    }
  }
  for(let i=0;i<5;i++){
    const a=i*tau/5;
    const leaf=gem(g,i%2===0?lime:green,.081*sin(a),.337,.081*cos(a),.058,.03,.138);
    leaf.rotation.order='YXZ';leaf.rotation.y=a;leaf.rotation.x=.372;
  }
  pole(g,green,[0,.312,0],[.032,.413,0],.018);
  return g;
}

export function gate(){
  const g=new T.Group();
  for(const k of [-1,1]){
    const p=group(g,k*1.664,0,0);
    box(p,navy,0,1.169,0,.197,2.338,.252);
    box(p,blue,0,.28,0,.28,.56,.317);
    box(p,steel,0,.082,0,.323,.164,.368);
    for(let i=0;i<3;i++)box(p,i===0?gold:snow,0,.65+i*.48,0,.206,.168,.265);
    box(p,red,0,2.343,0,.32,.374,.361);
    box(p,gold,0,2.553,0,.327,.067,.369);
    const brace=group(p,-k*.189,1.968,0);
    box(brace,blue,0,0,0,.118,.595,.2).rotation.z=k*.72;
  }
  box(g,navy,0,2.291,0,3.252,.433,.224);
  box(g,gold,0,2.523,0,3.355,.064,.246);
  for(let i=0;i<16;i++){
    for(let j=0;j<2;j++)box(g,(i+j)%2===0?ink:snow,(i-7.5)*.187,2.191+j*.187,0,.187,.187,.25);
  }
  for(const k of [-1,1]){
    const logo=group(g,0,2.312,k*.131);logo.rotation.y=k===1?0:PI;
    sprig(logo,0,0,0,.645);
  }
  return g;
}
