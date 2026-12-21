// Everything moving uses the same rail coordinates and clock as the contact
// solver. The locomotive, each wagon and each stretch of track are one batch.
import * as T from 'three'
import {railAt,railLength,trainAt,wedge} from './rail.js'

const ink=0x25232c, black=0x141725, steel=0x595866, silver=0xacb7bd,
  cream=0xfff2d2, gold=0xffae15, red=0xd83b23, white=0xffffff, sides=[-1,1]
const {sin,cos,PI}=Math
const colors=new Map()
function rgb(c){
  if(!colors.has(c))colors.set(c,new T.Color(c).toArray())
  return colors.get(c)
}
function batch(){
  const pos=[],col=[],uv=[]
  function face(c,a,b,d,e,id=-1){
    for(const p of e?[a,b,d,a,d,e]:[a,b,d]){pos.push(...p);col.push(...rgb(c))}
    if(id<0){
      for(let i=0;i<(e?6:3);i++)uv.push(.5,.03)
    }else{
      const v=1-id/8-.002, u=v-.121
      uv.push(.006,u,.994,u,.994,v,.006,u,.994,v,.006,v)
    }
  }
  function box(c,x,y,z,w,h,d,angle=0){
    const p=(i,j,k)=>[x+.5*(w*i*cos(angle)-h*j*sin(angle)),y+.5*(w*i*sin(angle)+h*j*cos(angle)),z+.5*d*k]
    for(const s of sides){
      face(c,p(s,-1,-1),p(s,1,-1),p(s,1,1),p(s,-1,1))
      face(c,p(-1,s,-1),p(1,s,-1),p(1,s,1),p(-1,s,1))
      face(c,p(-1,-1,s),p(1,-1,s),p(1,1,s),p(-1,1,s))
    }
  }
  function cyl(c,x,y,z,r,length,axis=2,n=10){
    const center=q=>[x+(axis===0?q:0),y+(axis===1?q:0),z+(axis===2?q:0)]
    const a=center(-length/2),b=center(length/2)
    const at=(o,i)=>{
      const p=o.slice(),t=2*PI*i/n
      p[(axis+1)%3]+=r*cos(t);p[(axis+2)%3]+=r*sin(t)
      return p
    }
    for(let i=0;i<n;i++){
      const p=at(a,i),q=at(a,i+1),u=at(b,i+1),v=at(b,i)
      face(c,p,q,u,v);face(c,p,q,a);face(c,v,u,b)
    }
  }
  function label(side,x,y,z,w,h,id){
    const at=(i,j)=>[side*x,y+j*h*.5,z-side*i*w*.5]
    face(white,at(-1,-1),at(1,-1),at(1,1),at(-1,1),id)
  }
  function mesh(mat,parent){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('color',new T.Float32BufferAttribute(col,3))
    if(mat.map)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.computeVertexNormals()
    const m=new T.Mesh(g,mat)
    parent.add(m)
    return m
  }
  return {box,face,cyl,label,mesh}
}

function paint(){
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=1024
  const c=canvas.getContext('2d')
  c.fillStyle='white';c.fillRect(0,0,512,1024)
  const words=['MESA WEST','706','MESA FREIGHT','PETRO • 08','KEEP CLEAR','NORTH LINE','HIGH DESERT']
  words.forEach((word,i)=>{
    c.save();c.translate(0,128*i)
    c.fillStyle=i===1?'#ffab19':i===5?'#f9e5bd':'#162132';c.fillRect(0,0,512,128)
    c.fillStyle=i===1||i===5?'#18212e':'#fff2d4'
    c.translate(256,70);c.transform(1,0,-.18,1,0,0)
    c.font='900 99px sans-serif';c.textAlign='center';c.textBaseline='middle'
    c.fillText(word,0,0,448)
    if(i!==1){
      c.fillStyle='#ff9c1a';c.fillRect(-235,43,464,6)
    }
    c.restore()
  })
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
  return new T.MeshLambertMaterial({vertexColors:true,map,side:T.DoubleSide})
}

function runningGear(b,i){
  const {box,cyl,face}=b
  const flat=i===3||i===6
  box(ink,0,1.076,0,3.17,.314,16.8)
  box(black,0,.702,0,1.97,.63,6.76)
  box(steel,0,.754,0,2.01,.361,6.83)
  for(const s of sides){
    box(black,0,.887,s*8.49,.47,.339,.72)
    box(ink,0,.905,s*8.728,.81,.204,.163)
    box(black,0,.819,s*5.62,2.41,.354,3.51)
    box(i===0?red:flat?gold:steel,s*1.599,1.116,0,.05,.176,16.75)
    for(let j=0;j<10;j++)box(j%2?gold:cream,s*1.632,1.107,-7.77+j*1.71,.022,.108,.53)
    for(const j of sides){
      for(const k of sides){
        const z=s*5.62+k*1.12
        cyl(black,.844*j,.573,z,.451,.357,0,12)
        cyl(steel,1.04*j,.573,z,.354,.061,0)
        cyl(ink,1.08*j,.573,z,.263,.057,0)
        box(ink,1.174*j,.619,z,.148,.337,.431)
        cyl(silver,1.264*j,.613,z,.132,.046,0,8)
      }
      box(steel,j*1.149,.792,s*5.62,.136,.28,2.9)
      box(ink,j*1.15,.424,s*5.62,.2,.18,1.55)
      for(let k=-1;k<2;k++)cyl(black,j*1.165,.603,s*5.62+k*.272,.104,.339,1,6)
    }
  }
  face(0x302735,[-1.73,.183,-8.34],[1.73,.183,-8.34],[1.73,.183,8.34],[-1.73,.183,8.34])
}

function engine(b){
  const {box,face,cyl,label}=b
  // Long hood, flared radiator housing, exhaust and cooling fans.
  box(gold,0,2.745,1.97,2.47,2.99,11.6)
  box(ink,0,4.235,1.97,2.54,.14,11.61)
  box(steel,0,3.984,5.915,2.95,.751,3.56)
  box(ink,0,4.365,5.915,3.1,.09,3.62)
  for(let i=0;i<2;i++){
    cyl(black,0,4.43,5.14+i*1.53,.69,.097,1,14)
    cyl(steel,0,4.48,5.14+i*1.53,.41,.058,1,12)
  }
  box(ink,0,4.443,.19,.84,.315,1.018)
  box(black,0,4.6,.19,.646,.045,.886)
  // Cab and projecting short nose.
  box(gold,0,2.315,-5.1,3.07,2.076,2.74)
  box(ink,0,3.87,-5.1,2.962,1.069,2.706)
  box(gold,0,4.464,-5.1,3.23,.241,3.053)
  box(ink,0,4.602,-5.1,3.241,.085,3.105)
  box(gold,0,2.268,-7.072,2.719,1.94,1.46)
  box(ink,0,3.254,-7.072,2.756,.095,1.49)
  box(ink,0,1.768,-7.818,2.729,.66,.061)
  box(steel,0,.78,-8.259,3.15,.711,.231)
  for(let n=-3;n<=3;n++)box(gold,n*.38,.78,-8.389,.197,.735,.04,-.465)
  for(const s of sides){
    box(0x2b5770,s*.72,3.857,-6.468,1.287,.77,.051)
    box(0x80aab5,s*.72,4.153,-6.502,1.274,.11,.024)
    box(0x2a4859,s*1.492,3.826,-5.2,.04,.75,1.898)
    box(ink,s*1.517,3.837,-5.263,.06,.86,.105)
    box(gold,s*1.499,3.852,-6.303,.101,1.061,.187)
    box(red,s*1.548,1.808,-5.03,.04,.302,2.731)
    label(s,1.552,2.731,-5.15,2.02,.81,1)
    label(s,1.267,3.217,.02,5.52,1.135,0)
    box(red,s*1.252,1.81,1.969,.041,.3,11.539)
    box(ink,s*1.253,2.097,1.969,.044,.23,11.539)
    for(let j=0;j<13;j++){
      box(ink,s*1.484,3.988,4.25+.27*j,.061,.642,.139)
      box(steel,s*1.274,2.378,-3.45+.859*j,.071,.164,.05)
    }
    for(let j=0;j<5;j++)box(ink,s*1.256,2.605+j*.174,5.72,.057,.087,3.668)
    box(cream,s*1.535,2.191,1.965,.066,.062,11.518)
    for(let j=0;j<8;j++)box(cream,s*1.535,1.729,-3.688+j*1.62,.062,.959,.063)
    box(cream,s*1.474,1.806,-8.06,.053,1.145,.054)
    box(cream,s*1.474,2.371,-7.246,.053,.052,1.676)
    cyl(black,s*1.042,1.806,-7.876,.246,.146)
    cyl(0xfff3a8,s*1.042,1.806,-7.976,.179,.068)
    face(ink,[s*1.345,2.933,-7.85],[0,2.376,-7.85],[0,2.112,-7.85],[s*1.345,2.669,-7.85])
  }
  for(const y of [2.763,3.074]){
    cyl(ink,0,y,-7.874,.187,.151)
    cyl(white,0,y,-7.968,.139,.061)
  }
}

// Baked into the same mesh as the wagon, with the collision slope and lip
// taken straight from the dimensions used by the ride solver.
function loadingRamp({face}){
  const {base,start,lip,end,rise}=wedge
  const p=(x,t,h=0)=>[x,base+.036+rise*t+h,-start-(lip-start)*t]
  const q=(x,h=0)=>[x,base+.036+rise+h,-end]
  const width=1.58
  face(steel,p(-width,0),p(width,0),p(width,1),p(-width,1))
  face(ink,p(-width,1),p(width,1),q(width),q(-width))
  face(steel,q(-width),q(width),q(width,-rise),q(-width,-rise))
  for(const s of sides){
    const x=s*width
    face(ink,p(x,0),p(x,1),q(x),q(x,-rise))
    face(gold,p(x,0,.012),p(x*.86,0,.012),p(x*.86,1,.012),p(x,1,.012))
    face(gold,p(x,1),q(x),q(x,-.16),p(x,1,-.16))
    for(const t of [.08,.38,.68]){
      face(gold,p(0,t+.27,.012),p(s,t+.09,.012),p(s,t,.012),p(0,t+.18,.012))
    }
    for(let k=1;k<=4;k++){
      const a=k/4
      face(steel,p(x*1.002,a),p(x*1.002,a-.036),
        p(x*1.002,a-.036,-rise*(a-.036)),p(x*1.002,a,-rise*a))
    }
  }
}

function wagon(b,i){
  const {box,face,cyl,label}=b
  if(i===3||i===6){
    loadingRamp(b)
    box(steel,0,1.244,0,3.2,.112,16.73)
    for(let j=0;j<30;j++)box(j%3===0?0x825844:0x9c6846,0,1.289,-8.061+.555*j,3.064,.038,.524)
    for(const s of sides){
      box(gold,1.41*s,1.323,0,.139,.011,16.64)
      for(let k=0;k<3;k++){
        const z=k*3.22
        face(cream,[0,1.332,z-.937],[s*.826,1.332,z+.135],[s*.826,1.332,z+.651],[0,1.332,z-.422])
      }
    }
  }else if(i===2||i===7){
    const color=i===2?0x39404d:0xb9bab1
    cyl(color,0,2.734,0,1.497,15.37,2,16)
    for(const s of sides){
      cyl(color,0,2.734,s*7.733,1.31,.366,2,16)
      cyl(ink,0,2.734,s*7.325,1.523,.136,2,16)
      cyl(gold,0,2.734,s*6.891,1.519,.223,2,16)
      cyl(steel,0,2.734,s*1.115,1.526,.096,2,16)
      label(s,1.518,2.743,3.938,4.15,1.073,i===2?3:4)
      box(ink,s*1.539,2.815,-.38,.058,3.199,.055)
      box(ink,s*1.539,2.815,.38,.058,3.199,.055)
      for(let k=0;k<9;k++)box(steel,s*1.55,1.511+k*.345,0,.061,.052,.775)
      box(gold,s*1.53,4.48,0,.043,.049,1.995)
      for(const k of sides)box(gold,s*1.53,4.369,k*.94,.043,.25,.049)
    }
    box(ink,0,4.232,0,3.149,.123,2.147)
    cyl(steel,0,4.424,0,.539,.268,1)
  }else{
    const c=({1:0xc04628,4:0x397575,5:0xba542b,8:0x47678d})[i]
    box(c,0,2.854,0,3.018,3.208,15.931)
    box(steel,0,4.471,0,3.18,.118,16.055)
    for(const s of sides){
      const oxide=({1:0x943721,4:0x2b6261,5:0x9c4223,8:0x36516d})[i]
      for(let k=0;k<19;k++){
        const z=-7.86+k*.872
        box(c,s*1.534,2.854,z,.103,3.181,.116)
        if(Math.abs(z)<2.4)continue
        const reach=.21+.31*Math.abs(sin(k*46+i))
        face(oxide,[s*1.517,4.427,z+.067],[s*1.517,4.427-reach,z+.088],
          [s*1.517,4.375,z+.17],[s*1.517,4.427,z+.634])
        face(oxide,[s*1.517,1.267,z+.06],[s*1.517,1.267+reach*.6,z+.071],
          [s*1.517,1.37,z+.142],[s*1.517,1.267,z+.649])
      }
      box(ink,s*1.574,2.862,0,.042,3.096,4.167)
      box(c,s*1.596,2.85,0,.044,2.923,3.932)
      for(let k=0;k<5;k++)box(c,s*1.621,2.85,-1.79+k*.894,.047,2.82,.084)
      box(silver,s*1.643,2.201,.081,.023,.107,1.251)
      label(s,1.597,3.211,-5.029,4.57,1.185,i===1?2:i===4?5:6)
      label(s,1.591,2.141,5.839,2.661,.735,4)
      for(let k=0;k<8;k++)box(steel,s*1.228,1.43+k*.368,s*8.05,.552,.055,.147)
      for(let k=-3;k<=3;k++)box(c,k*.43,2.854,s*7.982,.111,3.182,.117)
      if(i===8)cyl(0xff1c17,s*1.299,1.561,8.208,.158,.15)
    }
  }
}

function tracks(scene){
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  const group=new T.Group();scene.add(group)
  const pieces=[],count=96,span=railLength/count
  function point(d){
    const p=railAt(d)
    return (x,y)=>[p.x+x*cos(p.yaw),y,p.z+x*sin(p.yaw)]
  }
  for(let seg=0;seg<count;seg++){
    const b=batch(),start=seg*span
    let a=point(start)
    for(let j=1;j<=24;j++){
      const d=point(start+span*j/24)
      const strip=(c,x,h,r,k)=>b.face(c,a(x,h),a(r,k),d(r,k),d(x,h))
      strip(j%3===0?0x806d61:0x847061,-1.63,.043,1.63,.043)
      for(const s of sides){
        strip([0x8a7768,0x8b7161,0x907862][j%3],s*1.63,.043,s*2.44,.011)
        strip(ink,s*.745,.058,s*.745,.156)
        strip(steel,s*.865,.058,s*.865,.156)
        strip(silver,s*.737,.156,s*.876,.156)
      }
      a=d
    }
    for(let j=0;j<118;j++){
      const d=start+(j+.5)*span/118, l=point(d-.124),r=point(d+.124)
      b.face([0x52443c,0x453632,0x543e34][j%3],l(-1.339,.073),l(1.339,.073),r(1.339,.073),r(-1.339,.073))
    }
    const mid=railAt(start+span/2)
    pieces.push({m:b.mesh(mat,group),x:mid.x,z:mid.z})
  }
  // Crossbucks stand a few metres clear of the running line.
  const sign=batch()
  sign.box(steel,0,2.15,0,.13,4.3,.129)
  sign.box(ink,0,.311,0,.445,.622,.436)
  for(const s of sides){
    sign.box(cream,0,3.943,s*.079,2.856,.293,.125,s*.57)
    sign.box(ink,.666*s,2.529,0,1.344,.199,.12)
    sign.cyl(ink,s*.845,2.569,0,.462,.27,2,12)
    sign.cyl(red,s*.845,2.569,0,.31,.306,2,12)
    for(const k of sides)sign.box(red,k*1.03,3.943+k*s*.66,s*.079,.29,.296,.141,s*.57)
  }
  const template=sign.mesh(mat,group)
  const lamp=batch()
  lamp.cyl(0xff3020,0,2.569,0,.302,.319,2,12)
  lamp.mesh(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),template)
  for(let j=0;j<32;j++){
    const p=railAt(j*railLength/32+12)
    const sign=j?template.clone():template
    const edge=j%2? -4.9:4.9
    sign.position.set(p.x+edge*cos(p.yaw),0,p.z+edge*sin(p.yaw))
    sign.rotation.y=PI/2-p.yaw
    if(j)group.add(sign)
    pieces.push({m:sign,x:sign.position.x,z:sign.position.z,lamp:sign.children[0]})
  }
  return pieces
}

export function buildTrain(scene){
  const track=tracks(scene),mat=paint()
  const cars=Array.from({length:9},(_,i)=>{
    const b=batch()
    runningGear(b,i)
    if(i)wagon(b,i)
    else engine(b)
    return b.mesh(mat,scene)
  })
  const glare=batch(),marker=batch()
  for(const s of sides){
    glare.cyl(0xffedab,s*1.042,1.806,-8.018,.166,.036)
    marker.cyl(0xff2516,s*1.299,1.561,8.295,.143,.027)
  }
  for(const y of [2.763,3.074])glare.cyl(white,0,y,-8.009,.137,.023)
  const lit=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  glare.mesh(lit,cars[0]);marker.mesh(lit,cars[8])
  // A fading ribbon of exhaust dissipates along the track behind the stack.
  const puffShape=new T.IcosahedronGeometry(1,0)
  const puffs=new T.InstancedMesh(puffShape,new T.MeshBasicMaterial({color:0x504b50,vertexColors:true,
    transparent:true,depthWrite:false,opacity:.38}),9)
  const puff=new T.Object3D()
  const opacity=new T.InstancedBufferAttribute(new Float32Array(9*4),4)
  for(let i=0;i<9;i++)opacity.setXYZW(i,1,1,1,1-i/9)
  puffShape.setAttribute('color',opacity)
  puffs.frustumCulled=false
  cars[0].add(puffs)
  function update(x,z,seconds){
    const state=trainAt(seconds)
    for(const p of track){
      p.m.visible=(p.x-x)**2+(p.z-z)**2<595**2
      if(!p.lamp||!p.m.visible)continue
      p.lamp.visible=(state[0].x-p.x)**2+(state[0].z-p.z)**2<185**2
      p.lamp.position.x=sin(seconds*8)>0?.845:-.845
    }
    for(let i=0;i<cars.length;i++){
      const m=cars[i],p=state[i]
      m.visible=(p.x-x)**2+(p.z-z)**2<555**2
      if(!m.visible)continue
      m.position.set(p.x,0,p.z)
      m.rotation.y=-p.yaw
    }
    if(cars[0].visible){
      for(let i=0;i<9;i++){
        const t=i+(seconds*10)%1
        puff.position.set(.051*t*sin(t-seconds*2),4.76+t*.417,.24+t*1.21)
        puff.rotation.y=t*.74
        puff.scale.setScalar(.47+.148*t)
        puff.updateMatrix()
        puffs.setMatrixAt(i,puff.matrix)
      }
      puffs.instanceMatrix.needsUpdate=true
    }
  }
  update(0,0,0)
  return {update}
}
