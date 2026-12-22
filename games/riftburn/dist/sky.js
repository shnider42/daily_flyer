import * as T from './vendor/three.module.js'

export const atmosphere=`
uniform vec3 zenith,horizon;
uniform float clock,level;
uniform sampler2D tex;
varying vec3 v;
float cloud(vec2 uv){
 return texture2D(tex,uv).g*.6+texture2D(tex,uv*2.73).g*.3+texture2D(tex,uv*7.2).r*.1;
}
void main(){
 vec3 d=normalize(v);
 float high=smoothstep(380.,665.,cameraPosition.y);
 float h=max(0.,d.y);
 bool night=level<.5;
 bool lava=level>1.5;
 vec3 c=mix(mix(zenith*.052,zenith,exp(-h*4.3)),vec3(.0008,.0018,.008),high);
 vec3 sun=normalize(vec3(-.63,.24,-.84));
 float s=max(0.,dot(d,sun));
 // A continuous sweep of dust behind the stars.
 float latitude=dot(d,normalize(vec3(-.33,1.,.30)));
 vec2 gal=vec2(d.x-.4*d.z,latitude);
 float haze=cloud(gal*vec2(.47,1.32));
 float belt=exp(-abs(latitude+.34*(haze-.48))*6.);
 c+=mix(vec3(.042,.015,.103),vec3(.023,.084,.163),smoothstep(-.45,.47,d.x))
    *belt*smoothstep(.35,.66,haze)*(.62+high*1.8);
 vec2 st=vec2(atan(d.z,d.x),asin(clamp(d.y,-1.,1.)))*115.;
 float star=texture2D(tex,(floor(st)+.5)/256.,-8.).r;
 float pts=length(fract(st)-.5);
 c+=step(.978-.024*belt,star)*mix(smoothstep(.014,.25,h),1.,high)
      *mix(vec3(.38,.6,1.),vec3(1.,.85,.68),haze)
      *(1.-smoothstep(.0,.19+.15*step(.996,star),pts));
 vec3 sat=normalize(night?vec3(-.225,.318,-1.):(lava?vec3(-.38,.54,-1.):vec3(.47,.43,-1.)));
 vec3 r=d-sat;
 float rad=night?.169:.245+level*.026;
 float rr=length(r)/rad;
 float rim=exp(-abs(rr-1.)*19.);
 vec3 limb=lava?vec3(1.,.29,.12):vec3(.12,.59,1.);
 c+=limb*(rim*.68+exp(-abs(rr-1.)*2.8)*mix(.22,.024,high));
 if(rr<1.){
   vec3 norm=normalize(r/rad-sat*sqrt(max(0.,1.-rr*rr)));
   float lit=max(0.,dot(norm,normalize(night?vec3(.86,.44,.67):vec3(-1.,-.28,.28))));
   float p=cloud(norm.xy*(night?vec2(.51):vec2(.24,.92)));
   vec3 albedo=mix(limb*.41,vec3(1.),smoothstep(.393,.628,p));
   c=vec3(.012,.022,.046)+limb*rim*.62+albedo*(lit*lit+.082);
   if(night) c+=vec3(.21,.4,.65)*lit;
 }
 if(!night){
   float band=abs(r.y+.32*r.x)/rad;
   float ring=length(vec2(r.x/rad,band*6.));
   if(ring>1.24 && ring<2.12 && (rr>1. || r.y+.32*r.x<0.))
    c+=vec3(.86,.72,.52)*(.23+.17*sin(ring*110.))*(1.-smoothstep(1.67,2.12,ring));
   c+=vec3(1.,.68,.32)*(pow(s,16.)*.58+pow(s,140.)*.74+pow(s,860.)*1.8+smoothstep(.998,.9985,s)*3.)*(1.-high*.87);
 }
 if(high<1.){
   vec2 uv=d.xz/(h+.06)*.126;
   float dust=cloud(uv*vec2(.52,1.02)+clock*.0007);
   vec3 air=c+mix(zenith,horizon,.4)*smoothstep(.47,.71,dust)*.43;
   if(night){
     float wave=h-.29-.109*sin(d.x*5.+clock*.056)-.06*cos(d.z*9.+d.x*7.);
     float veil=texture2D(tex,vec2(d.x-d.z*.6+clock*.002,wave*.24)).g;
     air+=mix(vec3(.008,.29,.225),vec3(.23,.04,.43),smoothstep(.0,.19,wave))
         *exp(-abs(wave)*8.)*smoothstep(-.069,.006,wave)*smoothstep(.34,.71,veil)
         *smoothstep(-.55,.47,d.x);
   }
   air=mix(air,horizon,exp(-h*8.3)*.91);
   if(!night)air+=horizon*pow(s,25.)*.41;
   c=mix(air,c,high);
 }
 if(high>0.){
   // Ray and sphere intersection in units of the distance to planet center.
   vec3 axis=normalize(vec3(-cameraPosition.x*.000095,-1.,-.18-cameraPosition.z*.000095));
   float edge=mix(.105,.56,smoothstep(425.,1250.,cameraPosition.y));
   float down=dot(d,axis);
   float depth=down-edge;
   vec3 glow=lava?vec3(1.,.165,.029):vec3(.07,.52,1.);
   vec3 world=c;
   if(depth>0.){
     float t=down-sqrt(depth*(down+edge));
     vec3 n=normalize(d*t-axis);
     vec2 p=n.xz*1.48+vec2(.11,.29);
     float land=cloud(p);
     float coast=smoothstep(.45,.56,land);
     float light=smoothstep(-.45,.68,dot(n,sun));
     vec3 sea=mix(vec3(.002,.017,.064),vec3(.029,.089,.14),coast);
     if(lava)sea=mix(vec3(.027,.003,.017),vec3(.186,.025,.007),coast);
     if(!night && !lava)sea+=vec3(.14,.24,.25)*coast;
     vec2 wind=p*vec2(1.5,3.2)+.21*land+vec2(clock*.0008,0.);
     float cloudbank=smoothstep(.39,.68,cloud(wind));
     world=mix(sea,vec3(.44,.61,.8),cloudbank*.76)*(.09+.95*light);
     float lights=smoothstep(.78,.97,texture2D(tex,p*2.).r)*exp(-abs(land-.517)*27.);
     world+=vec3(1.,.42,.12)*lights*(1.-cloudbank)*(1.-light);
     world+=glow*.24*exp(-depth*6.);
   }
   world+=glow*(.19*exp(-abs(depth)*22.)+.95*exp(-abs(depth)*172.));
   c=mix(c,world,high);
 }
 c=mix(c, vec3(.46,.62,.85),1.-smoothstep(12.,105.,abs(cameraPosition.y-520.)));
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`

// Two instanced batches for the entire band of orbital hardware.
export function orbit(scene,id){
 const group=new T.Group(), bodies=[], beacons=[]
 const unit=new T.Object3D(), frame=new T.Object3D()
 const alloy=0x90a8c9, dark=0x333a56, panel=0x294690
 const signal=[0x63edff,0xffbe6e,0xff7152][id]
 function part(x,y,z,w,h,d,color,roll=0,lit=false){
   unit.position.set(x,y,z)
   unit.rotation.set(0,0,roll)
   unit.scale.set(w,h,d)
   unit.updateMatrix()
   ;(lit?beacons:bodies).push([new T.Matrix4().multiplyMatrices(frame.matrix,unit.matrix),color])
 }
 function site(angle,y,tilt){
   frame.position.set(1050*Math.sin(angle),y,-1050*Math.cos(angle))
   frame.rotation.set(.14,-angle,tilt,'YXZ')
   frame.updateMatrix()
 }
 site(-.41+id*.38,896,-.36)
 for(let k=0;k<28;k++){
   const a=k*Math.PI/14,x=Math.sin(a),y=-Math.cos(a)
   part(82*x,82*y,0,19,9,12,k%7?alloy:dark,a)
   part(79*x,79*y,6,14,1.5,1,signal,a,true)
   if(k%7===0){
     part(43*x,43*y,0,4,84,5,dark,a)
     part(81*x,81*y,0,15,22,27,dark,a)
     part(81*x,81*y,14,11,3,1,0xff884b,a,true)
   }
 }
 part(0,0,0,24,24,68,alloy)
 part(0,0,34,17,16,7,dark)
 part(0,0,38,11,2,1,signal,0,true)
 for(let i=0;i<6;i++){
   site(.33+i*1.016+id*.38,852+31*Math.sin(i*7.7),.5*Math.cos(i*5))
   part(0,0,0,150,3,4,alloy)
   part(0,0,0,18,28,19,dark)
   part(0,14,0,12,18,12,alloy)
   part(0,27,0,2,14,2,alloy)
   part(0,34,0,3,3,3,0xff5944,0,true)
   part(0,0,10,12,3,1,signal,0,true)
   for(const side of [-1,1]){
     part(46*side,0,0,59,28,2,alloy)
     for(let j=0;j<4;j++)part((25+14*j)*side,0,0,13,26,3,panel)
     part(75*side,0,0,2,24,3,signal,0,true)
   }
 }
 for(const batch of [bodies,beacons]){
   const material=batch===bodies?new T.MeshLambertMaterial():new T.MeshBasicMaterial()
   const mesh=new T.InstancedMesh(new T.BoxGeometry(),material,batch.length)
   batch.forEach(([matrix,color],i)=>{
     mesh.setMatrixAt(i,matrix)
     mesh.setColorAt(i,new T.Color(color))
   })
   group.add(mesh)
 }
 scene.add(group)
 return group
}
