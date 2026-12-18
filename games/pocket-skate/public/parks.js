// Metres. Each spot keeps its collision profiles and visual geometry in one source.
export const names=['Harbor Lights','Brickworks','Neon Mile','High Country','Sunset Strip']
export const rooms=['The Pilot House','Freight 09','The Game Room','Fire Lookout','The Projection Booth']
export const landmarks=['Pier','Foundry','Arcade','Cabin','Cinema']
export const gaps=[['Pier Pressure','Sea Legs'],['The Boiler','Split Shift'],['Cross Traffic','After Hours'],['Creek Leap','Timberline'],['Over The Tracks','Last Show']]
export const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v))
export function local(s,x,z){
 const a=x-s.x,b=z-s.z
 return [a*s.c-b*s.s,-a*s.s-b*s.c]
}
export function world(s,u,v){
 return [s.x+u*s.c-v*s.s,s.z-u*s.s-v*s.c]
}
export function heightAt(s,u,v){
 const t=clamp(v/s.length)
 if(s.type==='vert')return s.h*(1-Math.sqrt(1-t*t))
 if(s.type==='stairs')return s.h*Math.min(1,Math.ceil(t*8)/8)
 if(s.type==='pad'||s.type==='room')return s.h
 if(s.type==='hip')return s.h*clamp(Math.min(s.width/2-Math.abs(u),v,s.length-v)/s.bevel)
 return t*s.h
}
export function surface(park,x,z) {
 let h=0,shape=null,u=0,v=0
 for(const s of park.shapes) {
   if(Math.abs(x-s.x)>s.rad || Math.abs(z-s.z)>s.rad)continue
   const [a,b]=local(s,x,z)
   if(Math.abs(a)>s.width/2||b<0||b>s.length)continue
   const y=heightAt(s,a,b)
   if(y>=h){h=y;shape=s;u=a;v=b}
 }
 return {h,shape,u,v}
}
export function buildPark(id){
 const shapes=[],rails=[],items=[],zones=[]
 function add(type,x,z,width,length,h,angle=0,extra={}){
   const yaw=angle*Math.PI/180
   const s={type,x,z,width,length,h,yaw,s:Math.sin(yaw),c:Math.cos(yaw),rad:Math.hypot(width/2,length),...extra}
   shapes.push(s);return s
 }
 function vert(x,z,w,a=0,h=3.7){return add('vert',x,z,w,5.8,h,a)}
 function hip(x,z,w,d,h=1.1,a=0){return add('hip',x,z,w,d,h,a,{bevel:Math.min(2.7,w*.4,d*.38)})}
 function kick(x,z,w=5,a=0,h=1.25,l=4.5,tag=-1){return add('kicker',x,z,w,l,h,a,{tag})}
 function pad(x,z,w,d,h=.42,a=0){return add('pad',x,z,w,d,h,a)}
 function rail(x,z,endX,endZ,y=.63,y2=y){
  const dx=endX-x,dz=endZ-z,length=Math.hypot(dx,dz)
  rails.push({x,z,endX,endZ,y,y2,length,ux:dx/length,uz:dz/length,id:rails.length})
 }
 function steps(x,z,a=0){
   let f=add('stairs',x,z,7,4.5,1.15,a),end=world(f,0,4.5)
   pad(...end,7,4,1.15,a)
   add('bank',...world(f,0,12.5),7,4,1.15,a+180)
   rail(x,z,...world(f,0,4.65),.62,1.77)
 }
 function roof(x,z,a,h,span){
   const f=kick(x,z,6,a,1.75,5,1)
   const room=add('room',...world(f,0,5+span),10,9,h,a)
   zones.push({ramp:f,room,span});return room
 }
 // Landing targets for the two signed gaps.
 function jump(x,z,w,a,span){
   const f=kick(x,z,w,a,1.3,4.6,0)
   zones.push({ramp:f,span})
 }
 function item(type,x,z,label,elevation=.82){
   const y=surface({shapes},x,z).h+elevation
   items.push({type,x,y,z,label,id:items.length})
 }
 let room,letters,cones,extra=[]
 if(id===0){
   jump(0,17,5.4,0,6)
   rail(0,-2,0,-15);rail(-7,21,-7,7);rail(12,10,20,0)
   hip(-15,17,9,13,1.2);steps(11,4);hip(9,-15,11,9)
   vert(-25,2,23,90);vert(-6,-37,24);vert(-14,36,22,180)
   vert(25,21,17,-90);kick(19,24,6,30);pad(-10,-9,2,10)
   kick(-21,-17,6,-20);rail(-20,-24,-7,-30)
   room=roof(18,-17,0,3.65,6.4)
   letters=[[0,21],[0,-8],[-13,-25],[-18,9],[17,15]]
   cones=[[-4,20],[6,12],[-9,-3]]
 }else if(id===1){
   steps(0,10);rail(-4,20,-4,-1);hip(14,26,15,11)
   vert(25,0,28,-90,4.3);vert(-25,0,28,90,4.3)
   vert(11,36,20,180);jump(7,-6,6,45,7.2)
   rail(-9,-18,-20,-9);rail(-11,29,-20,18);kick(-17,31,5,30)
   room=roof(-17,-16,0,3.85,6.8)
   hip(7,-24,12,11,1.65);vert(13,-37,23)
   pad(-12,12,3,13,.55);rail(-12,12,-12,-1,1.03);steps(20,-13)
   letters=[[0,5],[-15,13],[-18,-6],[5,-27],[19,11]]
   cones=[[4,19],[1,-13],[-20,24]]
 }else if(id===2){
   hip(0,17,13,12,1.55);rail(0,14,0,8,2.08)
   rail(9,23,20,12);rail(-8,23,-19,12)
   vert(-24,20,18,90);vert(24,20,18,-90)
   jump(-12,1,5.5,-90,8)
   vert(1,-37,29);kick(10,-22,5,35);rail(-9,-21,3,-26)
   steps(-17,-6);pad(12,-4,2.8,10,.54);rail(12,-4,12,-14,1)
   room=roof(22,-15,0,3.9,7.4)
   vert(-8,37,31,180);kick(20,31,6,30)
   letters=[[0,11],[-13,4],[-19,-15],[0,-25],[18,10]]
   cones=[[4,23],[-9,-9],[18,-5]]
 }else if(id===3){
   vert(-25,16,30,90,4.8);vert(25,16,30,-90,4.8)
   rail(0,21,0,11);jump(0,6,7,0,8.4)
   hip(0,-12,15,10,1.15);vert(0,-37,17,0,4.4)
   room=roof(-19,-14,0,4.05,7.7)
   steps(14,-14);kick(-18,2,5,180);kick(18,24,6,0)
   rail(9,30,15,17);rail(-7,27,-18,17);rail(-11,4,-11,-7)
   vert(-8,36,31,180);hip(22,-26,9,11,1.2)
   letters=[[0,14],[0,-17],[18,-5],[16,14],[-18,22]]
   cones=[[2,22],[-19,12],[20,3]]
 }else{
   rail(0,22,0,12);steps(-13,23);steps(14,16,180)
   hip(-2,6,14,11,1.4,28);kick(-12,-17,6,-25)
   vert(-25,-2,27,90,4.1);vert(25,10,29,-90,4.1)
   jump(12,-6,6,135,8.8);rail(0,-17,0,-29)
   vert(-8,-37,26);room=roof(18,-16,0,4.12,8.2)
   vert(-7,37,35,180);hip(-18,7,9,9);rail(-11,-3,-20,-10)
   rail(12,10,12,0);pad(5,31,1.4,11,.35)
   letters=[[0,16],[-14,1],[-7,-22],[13,-8],[17,17]]
   cones=[[3,13],[-13,28],[0,-10]]
 }
 letters.forEach(([x,z],i)=>item('letter',x,z,'SHRED'[i],1.1))
 cones.forEach(([x,z])=>item('cone',x,z,'',.4))
 item('tape',...world(room,0,3.7),'',1.1)
 const park={id,name:names[id],shapes,rails,items,zones,room,spawn:{x:0,y:0,z:27,yaw:0}}
 park.floor=(x,z)=>surface(park,x,z).h
 return park
}
