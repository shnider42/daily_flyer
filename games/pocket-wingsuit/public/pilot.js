// Kestrel rescue suit. Body-space axes are +Y dorsal, -Z forward, +X right.
import * as T from 'three'

const shell=0x122139, black=0x070e1c, edge=0x375065, steel=0x91a7ad,
      white=0xf6f5e7, orange=0xff500c, ember=0xb92b07, sun=0xff9b28
const V=(...xyz)=>new T.Vector3(...xyz)
const up=V(0,0,1)
const colors=new Map()
function tint(c){
  if(!colors.has(c)) colors.set(c,new T.Color(c))
  return colors.get(c)
}
function group(parent,x=0,y=0,z=0){
  const g=new T.Group()
  parent.add(g);g.position.set(x,y,z)
  return g
}

// Each joint has a single vertex-colored buffer. Sections describe tailored
// ellipses along the long axis. The final two coordinates offset a ring.
function parts(parent,mat){
  const P=[],C=[],N=[],I=[]
  function add(x,y,z,color,nx,ny,nz,brightness=1){
    const col=tint(color)
    P.push(x,y,z);N.push(nx,ny,nz)
    C.push(col.r*brightness,col.g*brightness,col.b*brightness)
  }
  function loft(sections,alongX=false,n=12){
    const start=P.length/3
    sections.forEach(([z,rx,ry,col,dy=0,dx=0],j)=>{
      const before=sections[Math.max(0,j-1)],after=sections[Math.min(j+1,sections.length-1)]
      const dz=Math.max(.001,after[0]-before[0])
      for(let k=0;k<n;k++){
        const a=2*Math.PI*k/n,c=Math.cos(a),s=Math.sin(a)
        const x=c*rx+dx,y=s*ry+dy
        const v=V(c*ry,s*rx,0)
        v.z=-(v.x*(c*(after[1]-before[1])+(after[5]||0)-(before[5]||0))+v.y*(s*(after[2]-before[2])+(after[4]||0)-(before[4]||0)))/dz
        v.normalize()
        const shade=.92+.08*Math.cos(a*4)
        if(alongX)add(z,y,-x,col,v.z,v.y,-v.x,shade)
        else add(x,y,z,col,v.x,v.y,v.z,shade)
        if(j){
          const i=start+j*n+k,b=start+j*n+(k+1)%n
          I.push(i-n,b-n,i,b-n,b,i)
        }
      }
    })
  }
  function primitive(geo,x,y,z,col,q){
    const base=P.length/3,p=geo.attributes.position,n=geo.attributes.normal
    if(q)geo.applyQuaternion(q)
    for(let j=0;j<p.count;j++)add(p.getX(j)+x,p.getY(j)+y,p.getZ(j)+z,col,n.getX(j),n.getY(j),n.getZ(j))
    for(const i of geo.index.array) I.push(base+i)
    geo.dispose()
  }
  function ball(x,y,z,w,h,d,col,n=10){
    primitive(new T.SphereGeometry(1,n,Math.ceil(n*.65)).scale(w,h,d),x,y,z,col)
  }
  function box(x,y,z,w,h,d,col,q){
    primitive(new T.BoxGeometry(w,h,d),x,y,z,col,q)
  }
  function strap(from,to,width,thickness,col){
    const a=V(...from),b=V(...to),dir=b.clone().sub(a)
    const mid=a.lerp(b,.5)
    box(mid.x,mid.y,mid.z,width,thickness,dir.length(),col,new T.Quaternion().setFromUnitVectors(up,dir.normalize()))
  }
  function finish(){
    const geo=new T.BufferGeometry()
    for(const [name,data] of [['position',P],['normal',N],['color',C]])geo.setAttribute(name,new T.Float32BufferAttribute(data,3))
    geo.setIndex(I)
    const mesh=new T.Mesh(geo,mat)
    parent.add(mesh)
    return mesh
  }
  return {loft,box,ball,strap,finish}
}
function bodyModel(frame,head,mat){
  const a=parts(frame,mat)
  a.loft([
    [-.40,.07,.055,black,.045],[-.352,.18,.08,shell,.03],
    [-.29,.246,.119,orange,.016],[-.234,.245,.127,orange,.008],[-.225,.232,.131,shell],
    [-.10,.19,.133,shell],[.04,.156,.109,shell],[.13,.166,.11,black],
    [.16,.176,.114,edge],[.24,.191,.13,shell],[.30,.155,.093,shell],[.336,.025,.024,black]
  ],false,16)
  a.loft([
    [-.298,.05,.02,black,.105],[-.262,.14,.055,black,.112],[-.21,.162,.071,edge,.13],
    [-.189,.162,.072,shell,.13],[-.136,.158,.073,shell,.131],[-.126,.153,.073,black,.13],
    [-.115,.154,.071,edge,.128],[.069,.136,.069,shell,.115],[.084,.134,.067,black,.113],
    [.10,.135,.064,edge,.108],[.173,.117,.051,shell,.102],[.20,.083,.036,black,.09],[.21,.014,.009,black,.087]
  ],false,12)
  a.box(0,.123,.165,.255,.02,.035,black)
  for(const i of [-1,1]){
    a.strap([i*.198,.075,-.305],[i*.142,.14,-.085],.039,.029,black)
    a.strap([i*.154,.12,-.122],[i*.116,.154,.13],.027,.018,edge)
    a.strap([i*.138,.133,.017],[i*.159,.083,.23],.035,.017,black)
    a.strap([i*.098,.186,-.204],[i*.086,.166,.082],.022,.016,orange)
    a.strap([i*.13,.153,-.20],[i*.121,.149,-.114],.047,.015,steel)
    a.strap([i*.131,.163,-.176],[i*.123,.16,-.142],.028,.01,black)
    a.strap([0,.214,-.093],[i*.064,.20,-.03],.017,.008,white)
    a.strap([0,.209,-.055],[i*.05,.197,-.005],.013,.008,orange)
    a.strap([i*.015,.185,.075],[i*.088,.171,.056],.01,.006,edge)
    a.strap([i*.147,-.105,-.32],[i*.113,-.125,.093],.036,.018,black)
    a.ball(i*.149,.108,.133,.032,.026,.048,i===1?orange:steel)
  }
  a.box(0,.17,.119,.086,.012,.041,white)
  for(let j=-2;j<3;j++)a.box(j*.015,.178,.119,.007,.004,.024,black)
  a.strap([-.133,-.135,-.172],[.133,-.135,-.172],.023,.014,edge)
  a.finish()
  const h=parts(head,mat)
  h.ball(0,-.036,.111,.091,.085,.11,black,12)
  h.ball(0,0,0,.146,.148,.169,white,22)
  h.ball(0,-.016,.012,.151,.136,.158,black,20)
  h.ball(0,.024,.009,.147,.139,.164,orange,24)
  h.ball(0,-.024,-.046,.15,.124,.146,black,24)
  h.ball(0,.004,-.063,.15,.101,.138,0x14334b,22)
  h.ball(0,.042,-.083,.139,.053,.106,0x30647d,18)
  h.ball(0,.063,-.137,.083,.009,.031,0x93c3d5,12)
  h.ball(0,-.105,-.054,.12,.045,.111,shell,12)
  for(const s of [-1,1]){
    h.ball(s*.144,0,.012,.014,.049,.055,black)
    h.ball(s*.154,.004,.012,.009,.032,.035,steel)
    h.ball(s*.161,.004,.012,.005,.018,.019,shell)
    h.strap([s*.054,.153,-.013],[s*.052,.141,.075],.013,.007,white)
    h.strap([s*.052,.141,.075],[s*.042,.087,.154],.013,.007,white)
    h.strap([s*.042,.087,.154],[s*.041,.036,.172],.013,.007,white)
  }
  h.box(0,.035,.175,.067,.043,.012,shell)
  h.box(0,.038,.182,.047,.013,.004,white)
  h.finish()
}
function limbModel(base,mat){
  const arm=group(base,.198,.01,-.275)
  const fore=group(arm,.337,0,0)
  const leg=group(base,.095,0,.24)
  const shin=group(leg,0,0,.432)
  const a=parts(arm,mat)
  a.loft([[-.073,.013,.016,shell],[-.04,.095,.079,white],[.025,.119,.102,white],
    [.068,.116,.096,white],[.075,.117,.098,orange],[.17,.096,.086,orange],
    [.19,.093,.084,ember],[.193,.093,.084,shell],[.228,.086,.077,shell],
    [.232,.085,.079,white],[.264,.084,.078,white],[.268,.085,.076,shell],[.317,.076,.067,shell],[.364,.055,.054,edge]],true)
  a.box(.118,.092,-.009,.046,.008,.087,black)
  a.box(.118,.097,-.01,.025,.005,.051,white)
  a.finish()
  const b=parts(fore,mat)
  b.loft([[-.06,.026,.024,black],[-.027,.074,.066,shell],[.009,.081,.074,shell],
    [.056,.086,.082,shell],[.063,.087,.083,orange],[.181,.073,.063,orange],
    [.186,.071,.063,white],[.209,.066,.059,white],[.214,.065,.058,black],
    [.264,.056,.052,edge],[.271,.058,.053,black],[.302,.052,.045,black],[.328,.016,.014,shell]],true)
  b.ball(.016,.062,0,.061,.018,.05,edge)
  b.ball(.327,.003,.007,.079,.048,.063,black)
  b.ball(.352,.028,.007,.051,.025,.044,edge)
  b.ball(.32,-.018,-.029,.047,.031,.043,shell)
  for(let i=0;i<4;i++){
    b.ball(.392-.005*Math.abs(i-1),.001,-.035+i*.026,.034,.034,.014,black,8)
    b.box(.392,.032,-.035+i*.026,.019,.004,.013,steel)
  }
  b.finish()
  const d=parts(leg,mat)
  d.loft([[-.088,.026,.032,black],[-.03,.09,.099,shell],[.028,.108,.12,shell],
    [.091,.114,.115,black],[.116,.11,.108,edge],[.126,.111,.113,black],
    [.197,.102,.105,shell],[.257,.096,.095,shell],[.261,.097,.097,white],
    [.293,.093,.091,white],[.297,.093,.092,orange],[.354,.084,.084,orange],
    [.361,.083,.084,shell],[.428,.074,.078,black],[.466,.041,.035,black]])
  d.strap([.046,.098,.115],[.044,.083,.255],.025,.017,orange)
  d.box(.028,.112,.106,.048,.019,.035,steel)
  d.finish()
  const e=parts(shin,mat)
  e.loft([[-.055,.035,.035,shell],[-.022,.08,.077,shell],[.043,.088,.079,edge],
    [.081,.089,.086,shell],[.089,.089,.088,orange],[.155,.082,.08,orange],
    [.162,.081,.081,white],[.18,.077,.078,white],[.189,.078,.075,shell],
    [.295,.059,.063,shell],[.305,.061,.062,black],[.324,.06,.064,edge],
    [.355,.057,.058,black],[.399,.044,.047,black]])
  e.ball(.004,-.008,.404,.069,.068,.097,black)
  e.ball(.009,-.065,.471,.073,.059,.113,shell)
  e.ball(.011,-.087,.53,.075,.052,.077,black)
  e.strap([.011,-.119,.563],[.006,.025,.443],.133,.029,black)
  for(let i=0;i<4;i++)e.box(.012,-.07-i*.016,.529+i*.02,.115,.015,.02,i===0?edge:black)
  e.ball(.006,.042,.421,.062,.029,.057,edge)
  e.box(.006,.07,.418,.079,.009,.024,orange)
  e.finish()
  return {base,arm,fore,leg,shin}
}

// A sewn panel follows the joint matrices on all three boundaries. Ribs are
// modeled in the surface, including the pressure loss when the rig opens.
function fabric(parent,mat,tail=false){
  const geo=new T.BufferGeometry(),dx=tail?24:36,dy=tail?16:18
  const count=(dx+1)*(dy+1),pos=new T.BufferAttribute(new Float32Array(count*3),3)
  const cs=[],ix=[]
  for(let j=0;j<=dy;j++)for(let i=0;i<=dx;i++){
    const u=i/dx,v=j/dy,k=j*(dx+1)+i
    const stripe=tail?v:u
    const col=tail?
      (stripe>.72?black:stripe>.59?orange:stripe>.54?white:stripe>.49?shell:stripe>.455?white:shell):
      (stripe>.93?shell:stripe>.86?white:stripe>.81?shell:stripe>.43?orange:stripe>.38?white:stripe>.32?shell:stripe>.295?edge:black)
    const l=(i%4===0?.68:i%4===1?.94:1)*(j===dy?.35:j===dy-1?.86:1)
    const rgb=tint(col)
    cs.push(rgb.r*l,rgb.g*l,rgb.b*l)
    if(i&&j)ix.push(k-dx-2,k-1,k,k-dx-2,k,k-dx-1)
  }
  geo.setIndex(ix)
  geo.setAttribute('position',pos.setUsage(T.DynamicDrawUsage))
  geo.setAttribute('color',new T.Float32BufferAttribute(cs,3))
  const mesh=new T.Mesh(geo,mat)
  mesh.frustumCulled=false;parent.add(mesh)
  const A=V(),B=V(),tip=V(),mid=V(),elbow=V(),cuff=V(),knee=V(),boot=V(),hem=V(),other=V(),start=V(.147,0,-.28),hip=V(.094,0,.25)
  function animate(side,opp,time,inflation){
    const {arm,fore,leg,shin}=side
    for(const part of [arm,fore,leg,shin])part.updateMatrix()
    knee.setFromMatrixPosition(shin.matrix).applyMatrix4(leg.matrix)
    boot.set(0,0,tail?.47:.36).applyMatrix4(shin.matrix).applyMatrix4(leg.matrix)
    if(tail){
      hem.setFromMatrixPosition(opp.shin.matrix).applyMatrix4(opp.leg.matrix);hem.x*=-1
      other.set(0,0,.47).applyMatrix4(opp.shin.matrix).applyMatrix4(opp.leg.matrix);other.x*=-1
    }else{
      elbow.setFromMatrixPosition(fore.matrix).applyMatrix4(arm.matrix)
      cuff.set(.319,-.016,0).applyMatrix4(fore.matrix).applyMatrix4(arm.matrix)
      tip.copy(cuff);tip.x-=.052;tip.y-=.028;tip.z+=.25*inflation
    }
    for(let j=0;j<=dy;j++){
      const v=j/dy,k=j*(dx+1)
      if(tail){
        if(v<.5){
          A.copy(hip).lerp(knee,v*2)
          B.set(-.094,0,.25).lerp(hem,v*2)
        }else{
          A.copy(knee).lerp(boot,v*2-1)
          B.copy(hem).lerp(other,v*2-1)
        }
      }else{
        A.copy(v<.4?start:v<.73?hip:knee)
        if(v<.4)A.lerp(hip,v/.4)
        else if(v<.73)A.lerp(knee,(v-.4)/.33)
        else A.lerp(boot,(v-.73)/.27)
        B.copy(cuff).lerp(tip,v)
        mid.copy(boot).lerp(tip,.52);mid.z-=.067*inflation
        mid.lerp(elbow,1-v)
      }
      const bulge=Math.sin(v*Math.PI)
      for(let i=0;i<=dx;i++){
        const u=i/dx,blend=tail?0:4*u*(1-u)
        const l=1-u-blend*.5,r=u-blend*.5
        const rib=1-Math.abs(i%4-2)*.5,billow=Math.sin(Math.PI*u)
        const x=A.x*l+B.x*r+mid.x*blend
        const y=A.y*l+B.y*r+mid.y*blend+
          billow*(inflation*(.041*bulge+.012*rib+.009*v*Math.sin(15*time+u*8))-(1-inflation)*.043)
        const z=A.z*l+B.z*r+mid.z*blend+(tail?Math.abs(u-.5)*.29*bulge:0)
        pos.setXYZ(k+i,x,y,z)
      }
    }
    pos.needsUpdate=true;geo.computeVertexNormals()
  }
  return animate
}

// A ram-air canopy with curved span, paired suspension lines and open cells.
function rig(parent,mat){
  const canopy=group(parent),a=parts(canopy,mat)
  const cells=11,cross=6,depth=10,points=[],rgb=[],ix=[]
  const y=x=>3.62-.91*x*x
  for(let s of [1,-1]){
    const offset=points.length/3
    for(let j=0;j<=depth;j++)for(let i=0;i<=cells*cross;i++){
      const u=i/(cells*cross),x=u*2-1,v=j/depth
      const rib=Math.sin(Math.PI*(i%cross)/cross),chord=.93-.19*x*x
      const z=(2*v-1)*chord+.12*x*x
      const thick=(.035+.145*Math.pow(1-v,.75))*(.5+.5*rib)
      const h=y(x)+.115*Math.sin(v*Math.PI)+s*thick
      const f=Math.abs(x)
      const col=f>.8?shell:f>.71?white:f>.65?shell:f>.20?orange:f>.11?white:shell
      const color=tint(j===depth?black:col),mult=(s===1?1:.84)*(.72+.28*rib)
      rgb.push(color.r*mult,color.g*mult,color.b*mult)
      points.push(x*2.85,h,z)
      if(i&&j){
        const k=points.length/3-1,p=k-(cells*cross+1)
        if(s===1)ix.push(p-1,k-1,k,p-1,k,p)
        else ix.push(p-1,k,k-1,p-1,p,k)
      }
    }
    if(offset){
      for(let j=0;j<=depth;j++)for(let i=0;i<=cells*cross;i++){
        const k=j*(cells*cross+1)+i
        if(j&&(i%cross===0)) {
          const p=k-cells*cross-1
          ix.push(k,p,p+offset,k,p+offset,k+offset)
        }
        if(j===depth&&i)ix.push(k-1,k,k+offset,k-1,k+offset,k+offset-1)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setIndex(ix);g.computeVertexNormals()
  canopy.add(new T.Mesh(g,mat))
  for(const s of [-1,1])for(const d of [-1,1]){
    const riser=[s*.34,.81,d*.11]
    a.strap([s*.20,.245,d*.076],riser,.036,.022,shell)
    a.strap([s*.26,.47,d*.09],[s*.28,.57,d*.1],.041,.024,orange)
    for(let j=0;j<6;j++){
      const u=(1+j*2)/11,x=u*2.85*s
      a.strap(riser,[x,y(u)-.02,.59*d+.12*u*u],.01,.01,edge)
    }
    a.strap([s*.54,.48,.38],[s*2.84,y(1),.85],.012,.012,orange)
  }
  a.finish()
  return canopy
}

export function makePilot(){
  const root=new T.Group(),frame=group(root),head=group(frame,0,.133,-.52)
  const mat=new T.MeshPhongMaterial({vertexColors:true,shininess:24,specular:0x272e39,side:T.DoubleSide})
  bodyModel(frame,head,mat)
  const right=limbModel(group(frame),mat),left=limbModel(group(frame),mat)
  left.base.scale.x=-1
  const sides=[right,left]
  const wing=[fabric(right.base,mat),fabric(left.base,mat)],tail=fabric(frame,mat,true)
  const canopy=rig(root,mat)
  function update({time=0,bank=0,pitch=0,open=0,crash=-1,flare=0,tuck=0}={}){
    const t=time,hit=crash>=0?Math.min(1,crash*10):0
    const flutter=hit*Math.exp(-Math.max(0,crash)*1.2)
    const deploy=open*open*(3-2*open)
    const flight=1-deploy
    const pressure=flight*(1-hit*.85)*(1-.45*tuck)
    frame.rotation.x=deploy*(Math.PI/2+.09)+flight*(.03*flare-.04*tuck)
    head.rotation.x=-.24*flight-.185*pitch+.024*Math.sin(2.2*t)+.20*hit
    head.rotation.y=-bank*.26+.04*Math.sin(t*1.2)
    head.rotation.z=.095*bank+.2*flutter*Math.sin(11*t)
    for(let i=0;i<2;i++){
      const s=i===0?1:-1,{arm,fore,leg,shin}=sides[i]
      const wave=Math.sin(13*t+1.41*s)*flutter
      const armSweep=-.33-.46*tuck+.075*flare
      arm.rotation.set(0,flight*armSweep+deploy*(.30-.54*flare)-.56*hit+.39*wave,
        flight*(.04-.12*bank*s+.02*Math.sin(4.4*t+s))-.55*deploy+.49*wave,'YZX')
      fore.rotation.set(.18,flight*(-.14-.20*tuck)+deploy*1.05+.24*hit+.42*wave,
        .09*flare-.22*deploy-.63*hit+.31*wave,'YZX')
      leg.rotation.set(flight*(.10-.13*tuck-.08*flare)+deploy*(.15+.22*flare)+.32*wave,
        .34*flight+.095*deploy-.10*tuck+.22*wave,.05*s*bank,'YXZ')
      shin.rotation.set(-.15-.13*tuck-.13*deploy-.96*hit+.36*wave,
        .025+.032*bank*s+.017*Math.sin(t*3.3+s)+.16*wave,0,'YXZ')
    }
    for(let i=0;i<2;i++)wing[i](sides[i],null,t,pressure)
    tail(right,left,t,pressure)
    canopy.visible=open>.015
    if(canopy.visible){
      const inflation=Math.max(.018,deploy*(1-hit*.85))
      canopy.scale.set(.055+.945*inflation,Math.min(1,open*1.42)*(.99+.01*Math.cos(t*2)),.2+.8*inflation)
      canopy.rotation.set(-.04+.15*flare,0,-.09*bank+.024*Math.sin(t*1.6))
    }
  }
  update()
  return {root,update}
}
