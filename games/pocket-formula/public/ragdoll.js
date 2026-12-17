'use strict'

// Use the same world-space impact and bounded pelvis path as the foot
// collision solver. The rest of the skeleton has inertia of its own.
// Positions are in world metres, z above the road. Only the final pose
// (centimetres relative to the driver) needs to travel over the socket.
const Ragdoll=(()=>{
  const {sin,cos,max,min,abs,PI}=Math
  // Pelvis, chest, head, then left/right pairs of hips, knees, ankles,
  // shoulders, elbows and hands. A rigid shoulder girdle can turn relative
  // to the hips. The two-bone chains can bend but cannot telescope.
  const links=[[0,1,.51],[1,2,.287],[3,4,.248],[9,10,.472]]
  for(let i=0;i<2;i++)links.push(
    [0,3+i,.124],[1,3+i,.525],[1,9+i,.236],[0,9+i,.562],
    [3+i,9+i,.522],[3+i,10-i,.625],[2,9+i,.372],
    [3+i,5+i,.42],[5+i,7+i,.42],[3+i,7+i,.44,true],
    [9+i,11+i,.31],[11+i,13+i,.28],[9+i,13+i,.18,true],
    [0,11+i,.26,true],[0,13+i,.26,true],[1,13+i,.35,true],
    [10-i,11+i,.49,true],[2,11+i,.31,true],[2,13+i,.37,true],
    // Limit hip flexion, leg crossover and knees folding through the chest.
    [1,5+i,.71,true],[1,7+i,1.02,true],[4-i,5+i,.45,true],
    [4-i,7+i,.61,true],[9+i,5+i,.59,true])
  links.push([5,6,.17,true],[7,8,.16,true],[11,12,.25,true],[13,14,.13,true])
  function frame(w){
    const p=point(w.s,w.t),a=p.a+w.yaw
    const c=cos(a),s=sin(a),tilt=w.tip*PI/2
    const cp=cos(tilt),sp=sin(tilt),cr=cos(w.twist),sr=sin(w.twist)
    function target(r,f,z){
      const x=r*cr+f*sr,y=(f*cr-r*sr)*cp+sp*z
      return {x:p.x+c*y-s*x,y:p.y+s*y+c*x,z:max(.09,w.z+.19+.72*(w.gust?max(0,cp):cp)+z*cp-(f*cr-r*sr)*sp)}
    }
    return {p,c,s,target}
  }
  function send(w,rig,{p,c,s}){
    const pose=[]
    for(const b of rig.nodes){
      const x=b.x-p.x,y=b.y-p.y
      pose.push(Math.round((y*c-x*s)*100),Math.round((x*c+y*s)*100),Math.round(b.z*100))
    }
    w.bones=pose
  }
  function strike(w,m=w.motion){
    const f=frame(w),t=f.target
    if(!w.rig){
      const nodes=[t(0,0,0),t(0,.04,.51),t(0,.09,.79)]
      for(const side of [-1,1]){
        const i=side>0?1:0
        nodes[3+i]=t(.124*side,0,0)
        nodes[5+i]=t(.16*side,.09,-.41)
        nodes[7+i]=t(.17*side,-.04,-.81)
        nodes[9+i]=t(.236*side,.04,.51)
        nodes[11+i]=t(.285*side,-.045,.216)
        nodes[13+i]=t(.24*side,.08,-.03)
      }
      for(const [i,b] of nodes.entries()){
        b.ix=b.iy=b.iz=0
        b.mass=i===0?0:i===1||i===3||i===4?.4:1
        b.radius=i===2?.175:i<5?.14:i>=13?.08:.09
      }
      w.rig={nodes}
    }
    const rig=w.rig,side=Math.sign(w.roll)
    rig.time=0;rig.asleep=false
    // Keep the actual pose on subsequent hits. Give the near and far
    // limbs different impulses and a small fraction of the incoming spin.
    for(let i=1;i<rig.nodes.length;i++){
      const b=rig.nodes[i],outer=i>=11||i===7||i===8
      const hand=i>=13,leg=i>=5&&i<=8
      const bias=i<3?0:(i%2?-1:1)
      const along=m.pace*(leg?.26:hand?.34:.75)
      const across=(outer?bias*2.1:.4*side)*abs(w.roll)+m.spin*(leg?.23:-.21)
      b.ix=(cos(m.heading)*along-sin(m.heading)*across)/90
      b.iy=(sin(m.heading)*along+cos(m.heading)*across)/90
      b.iz=(m.rise*(leg?.45:1)+(outer?1.25+bias*side:0)*abs(w.roll))/90
    }
    send(w,rig,f)
  }
  function step(w,dt){
    const rig=w.rig
    if(!rig||rig.asleep)return
    const {nodes}=rig,f=frame(w),t=f.target
    rig.time+=dt
    // Carry the whole rig with the ballistic arc. The bounded Verlet
    // velocities describe flailing relative to the pelvis, not flight speed.
    if(w.gust){
      const p=t(0,0,0),dx=p.x-nodes[0].x,dy=p.y-nodes[0].y,dz=p.z-nodes[0].z
      for(const b of nodes){b.x+=dx;b.y+=dy;b.z+=dz}
    }
    const old=nodes.map(b=>[b.x,b.y,b.z])
    const edge=w.gust?Infinity:Foot.wall(w.s,w.t<0?-1:1)-.055
    const ca=cos(f.p.a),sa=sin(f.p.a)
    for(const b of nodes){
      b.x+=b.ix;b.y+=b.iy;b.z+=b.iz-14*dt*dt
    }
    Object.assign(nodes[0],t(0,0,0))
    // Pelvis follows the root. Soft angular constraints couple the chest
    // and hips to its roll without prescribing the rest of the pose.
    const guides=[null,t(0,.035,.51),t(0,.08,.79),t(-.124,0,0),t(.124,0,0),
      null,null,null,null,t(-.236,.035,.51),t(.236,.035,.51)]
    // The knees flex toward the front of the suit. A small restoring
    // torque keeps them on the same side as the corresponding hip.
    for(let i=0;i<2;i++){
      const side=i?1:-1,near=side*w.roll
      const knee=t(side*(.20+.11*near),.18,-.36)
      const heel=t(side*(.28+.13*near),.02,-.75)
      const elbow=t(side*(.5+.05*near),.03,.38+.14*near)
      const corrections=[[5+i,knee,.062],[7+i,heel,.023],[11+i,elbow,.018]]
      for(const [index,a,strength] of corrections){
        const b=nodes[index],k=strength*max(.04,1-rig.time*.65)
        b.x+=k*(a.x-b.x);b.y+=k*(a.y-b.y)
      }
    }
    for(let j=0;j<8;j++){
      for(let i=1;i<guides.length;i++)if(guides[i]){
        const b=nodes[i],a=guides[i],k=i===2?.018:i===1?.16:.09
        b.x+=k*(a.x-b.x);b.y+=k*(a.y-b.y);b.z+=k*(a.z-b.z)
      }
      for(const [i,h,length,minimum] of links){
        const a=nodes[i],b=nodes[h],x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
        const d=Math.sqrt(x*x+y*y+z*z)
        if(d<.00001||minimum&&d>length)continue
        const k=(d-length)/(d*(a.mass+b.mass))
        a.x+=x*k*a.mass;a.y+=y*k*a.mass;a.z+=z*k*a.mass
        b.x-=x*k*b.mass;b.y-=y*k*b.mass;b.z-=z*k*b.mass
      }
      for(let i=1;i<nodes.length;i++){
        const b=nodes[i]
        b.z=max(b.z,b.radius)
        const across=w.t+ca*(b.y-f.p.y)-sa*(b.x-f.p.x)
        if(abs(across)>edge){
          const d=across-Math.sign(across)*edge
          b.x+=sa*d;b.y-=ca*d
        }
      }
    }
    for(let i=1;i<nodes.length;i++){
      const b=nodes[i],a=old[i],ground=b.z<=b.radius+.001
      const drag=ground?.69:.978
      b.ix=clamp((b.x-a[0])*drag,-.15,.15)
      b.iy=clamp((b.y-a[1])*drag,-.15,.15)
      b.iz=ground&&b.iz<-.024?-.23*b.iz:clamp((b.z-a[2])*.97,-.12,.12)
    }
    // Let the last bounce finish, then stop updating tiny movements
    // before rounding would make a settled limb flicker between packets.
    rig.asleep=!w.gust&&(rig.time>=2.25||w.fall>=1.4&&nodes.slice(1).every(b=>
      abs(b.ix)+abs(b.iy)+abs(b.iz)<.006))
    send(w,rig,f)
  }
  return {strike,step}
})()
