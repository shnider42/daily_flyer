import * as T from './vendor/three.module.js'

// Rectangular machine room with two open elevator wells. Lamps and grilles
// are baked into the steel tiles so distant details filter away on phones.
const plane=new T.PlaneGeometry(),cube=new T.BoxGeometry(),pose=new T.Object3D()
const trim=new T.MeshPhongMaterial({color:0xffffff,flatShading:true,shininess:12,specular:0x657487})
const lamps=new T.MeshBasicMaterial()
const maps=new Map(), sides=[-1,1], pi=Math.PI
function plates(lava,wall){
  const key=2*Number(lava)+Number(wall)
  if(maps.has(key))return maps.get(key)
  const n=256,pixels=new Uint8ClampedArray(n*n*4)
  let seed=873
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let y=0;y<n;y++){
    const brush=rand()*5
    for(let x=0;x<n;x++){
      const u=Math.abs(x-127.5),v=Math.abs(y-127.5)
      const a=wall?x:x%128,b=wall?y:y%128,edge=wall?255:127
      const d=Math.min(a,b,edge-a,edge-b)
      let f=43+brush+rand()*12+(wall?7:((x>>7)^(y>>7))*8)
      if(d<2)f*=.24
      else if(d<4)f*=a===d||b===d?1.72:.58
      if((Math.min(a,edge-a)-10)**2+(Math.min(b,edge-b)-10)**2<7)f*=.27
      let shine=0
      if(wall){
        // Octagonal recess, cooling vanes, split arc lamps, and reflected light.
        const lip=Math.max(u,v,u+v-73)
        if(lip<106)f*=lip>103?1.6:lip>99?.2:.69
        if(u<83&&v<55){
          f*=y%12<8?.33:y%12<10?1.5:.92
          if(x%55<4)f+=23
          if(lava&&y%12<5)shine=.26+.16*Math.sin(x*.07+Math.sin(y*.19))+.1*rand()
        }
        if(v>61&&v<66&&u<83)f*=.34
        const delta=Math.hypot(Math.max(0,u-63),v-86)
        shine+=.68*Math.exp(-delta*.081)
        if(v>82&&v<90&&u<66&&u>3)shine=2.7
        if(v>78&&v<95&&u>72&&u<86)f*=.32
      }else{
        const sx=Math.min(a,edge-a),sy=Math.min(b,edge-b)
        if(sx>16&&sy>16&&sx+sy>45)f*=.82
        if(sx>23&&sx<38&&sy>23&&sy<45&&b%6<3)f*=.37
        if(v<5||u<5)f*=.56
        shine=.19*Math.exp(-u*.045)
        if(u<2&&v<96&&y%32<23)shine=.86
      }
      const i=(y*n+x)*4
      pixels[i]=f*(lava?1.22:.68)+shine*(lava?255:83)
      pixels[i+1]=f*(lava?.82:.95)+shine*(lava?91:184)
      pixels[i+2]=f*(lava?.84:1.23)+shine*(lava?20:255)
      pixels[i+3]=255
    }
  }
  const tex=new T.DataTexture(new Uint8Array(pixels.buffer),n,n)
  tex.colorSpace=T.SRGBColorSpace
  tex.magFilter=T.NearestFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.generateMipmaps=tex.needsUpdate=true
  const mat=new T.MeshBasicMaterial({map:tex})
  maps.set(key,mat)
  return mat
}
function instances(group,shape,material){
  const matrices=[],colors=[]
  const add=(color,x,y,z,w,h,d=1,yaw=0,pitch=0,roll=0)=>{
    pose.position.set(x,y,z)
    pose.rotation.set(pitch,yaw,roll,'YXZ')
    pose.scale.set(w,h,d)
    pose.updateMatrix()
    matrices.push(pose.matrix.clone())
    colors.push(new T.Color(color))
  }
  add.finish=()=>{
    if(!matrices.length)return
    const mesh=new T.InstancedMesh(shape,material,matrices.length)
    for(let i=0;i<matrices.length;i++){
      mesh.setMatrixAt(i,matrices[i])
      mesh.setColorAt(i,colors[i])
    }
    mesh.computeBoundingSphere()
    group.add(mesh)
  }
  return add
}
export function vault(scene,id){
  const group=new T.Group(),doors=new T.Group(),lava=id===2
  group.name='Vault';doors.name='Shaft covers'
  group.add(doors)
  scene.add(group)
  const deck=instances(group,plane,plates(lava,false)),wall=instances(group,plane,plates(lava,true))
  const frame=instances(group,cube,trim),light=instances(group,cube,lamps)
  const lid=instances(doors,plane,plates(lava,false)),lock=instances(doors,cube,lamps)
  const dark=lava?0x381e2b:0x172436,steel=lava?0x885551:0x526b86,pale=lava?0xf3b278:0xaed5de
  const blue=0x24afff,ice=0xb1faff,hot=lava?0xff5516:0x139bfc,white=lava?0xffed8b:0x9fefff
  const yellow=0xffb322,black=0x121627

  // Floor and ceiling face into the room. The ceiling stops at each shaft.
  for(let i=0;i<4;i++){
    const x=-60+40*i
    for(let j=0;j<24;j++){
      const z=-472.5+31*j,lit=z>96||z< -328
      deck(lit?0xffffff:0xb7bcc7,x,-144,z,40,31,1,0,-pi/2)
    }
    for(let j=0;j<10;j++)
      wall(i===1||i===2?0xcacaca:0x999999,x,-25,-306.8+42.4*j,40,42.4,1,0,pi/2)
  }
  for(const s of sides){
    const end=-116+372*s
    for(let i=0;i<16;i++){
      const z=-464.75+46.5*i
      for(let j=0;j<3;j++)
        wall(j===1?0xffffff:0xd6d6d6,s*80,-144+(j+.5)*119/3,z,46.5,119/3,1,-s*pi/2)
      // High-contrast service ribs stop well inside the collision allowance.
      const edge=z-22
      frame(dark,s*78,-84.5,edge,4,119,7)
      frame(steel,s*76,-84.5,edge,3,117,4.2)
      for(const k of sides){
        frame(steel,s*76,-84.5+k*49,edge,4.3,20,8.3)
        frame(pale,s*75,-84.5+k*41,edge,3,3.1,7)
        light(hot,s*73.7,-84.5+k*49,edge,.46,10,3)
      }
      light(white,s*74.36,-84.5,edge,.36,57,1.02)
      // Recessed, backlit floor trenches and protective crossbars.
      frame(dark,s*48,-143.58,z,10,.84,46.5)
      light(hot,s*48,-143,z,6,.4,44)
      light(white,s*48,-142.76,z,1.3,.16,44)
      for(let j=0;j<7;j++)frame(steel,s*48,-142.42,z-20+j*6.6,9,.6,1.05)
      light(white,s*39,-143.8,z,1,.4,32)
    }
    for(const k of sides){
      frame(dark,s*78.5,-84.5+k*20,-116,3.1,6,744)
      frame(steel,s*77,-84.5+k*20,-116,2,3.4,744)
      light(hot,s*75.85,-84.5+k*20,-116,.4,1.03,744)
    }
    for(let j=0;j<11;j++){
      const z=-325+j*41.8
      frame(steel,s*40,-26.55,z,80,3.1,5.8)
      light(white,s*47,-28.3,z,32,.59,2)
    }
    for(let i=0;i<4;i++){
      const p=-60+i*40
      for(let j=0;j<3;j++)
        wall(0xdcdcdc,p,-144+(j+.5)*119/3,end,40,119/3,1,s>0?pi:0)
    }
    // Upward chevrons are visible at either exit from deep within the room.
    for(const k of sides){
      frame(steel,58*k,-84.5,end-s*1.5,9,119,3)
      light(blue,58*k,-84.5,end-s*3,3.8,119,1)
      light(ice,58*k,-84.5,end-s*3.6,1.2,119,.34)
      for(let i=0;i<3;i++)
        light(i===2?ice:blue,k*14,-104+21*i,end-s*1,35,5,2,0,0,-k*.61)
    }
  }
  // Landing wells are always blue to distinguish them from the power conduits.
  for(const center of [176,-408]){
    for(let i=0;i<4;i++){
      const p=-60+i*40
      for(let j=0;j<4;j++)lid(0xffffff,p,7,center-60+j*40,40,40,1,0,-pi/2)
      for(const s of sides){
        wall(0xffffff,p,-9,center+s*80,40,32,1,s>0?pi:0)
        wall(0xffffff,s*80,-9,center+p,40,32,1,-s*pi/2)
      }
    }
    for(const s of sides){
      // Perimeter and four pairs of guide rails.
      for(const y of [4,-21]){
        light(blue,0,y,center+s*79,158,2.7,2)
        light(blue,s*79,y,center,2,2.7,158)
      }
      for(const k of sides){
        frame(dark,s*76.6,-68.5,center+k*58,4.1,151,9)
        light(blue,s*74.43,-68.5,center+k*58,1.1,151,5)
        light(ice,s*73.8,-68.5,center+k*58,.3,151,1.5)
        light(ice,k*58,-9,center+s*78,2.4,32,1)
        for(let j=0;j<4;j++){
          light(ice,s*73.56,-14-32*j,center+k*58,.55,1.8,11)
          light(blue,s*(34+j*10),7.28,center+k*76,6,.56,3)
          light(blue,s*76,7.28,center+k*(34+j*10),3,.56,6)
        }
      }
      // A short dashed threshold at each portal.
      frame(dark,s*76,7.03,center,8,.25,160)
      frame(dark,0,7.03,center+s*76,144,.25,8)
      for(let i=-3;i<=3;i++){
        light(yellow,s*76,7.36,center+i*8,5,.48,4,pi*.23)
        light(yellow,i*8,7.36,center+s*76,4,.48,5,pi*.23)
      }
      lock(black,s*4,7.14,center,8,.28,144)
      lock(0xff3914,s*1.87,7.49,center,1.3,.55,144)
      for(let j=-5;j<=5;j++)lock(yellow,s*5.7,7.49,center+j*12,3.5,.49,7,s*.48)
      for(const k of sides){
        lock(0xff6d27,s*30,7.29,center+10*k,6,.57,28,s*k*.78)
        light(blue,s*57,-143.54,center+k*48,2,.92,20)
        light(blue,s*48,-143.54,center+k*57,20,.92,2)
      }
    }
  }
  // Floor paint points to the reactor from either landing pad.
  for(const z of [-414,-381,-348,-315,-150,-111,-72,-33,6,45,84,123,162,201]){
    const dir=z< -228?-1:1
    for(const s of sides)light(ice,9*s,-143.78,z,22,.44,3,-s*dir*.53)
  }
  for(let i=0;i<32;i++){
    const a=i*pi/16
    light(i%2?yellow:black,35*Math.sin(a),-143.62,-228+35*Math.cos(a),6.86,.76,6,a)
    light(hot,40*Math.sin(a),-143.65,-228+40*Math.cos(a),7.61,.7,1.3,a)
  }
  for(const parts of [deck,wall,frame,light,lid,lock])parts.finish()
  return {group,doors}
}
