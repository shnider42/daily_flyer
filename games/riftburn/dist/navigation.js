// Navigation beacons are intangible. The pilot always retains manual flight.
import {Vector3,Mesh,IcosahedronGeometry,MeshBasicMaterial} from './vendor/three.module.js'
const dist=(p,z)=>Math.hypot(p.x,p.z-z)
const nearest=p=>p.z<-116?-408:176
export function breach(f){
  f.env.open()
  const core=f.spawn('reactor',0,-226)
  core.m.position.y=-144;core.pos.y=-108
  core.label='Vault core';core.core=true;core.below=true
  f.core=core;core.shielded=true
  const field=new Mesh(new IcosahedronGeometry(36,1),new MeshBasicMaterial({color:0x37e9ff,transparent:true,opacity:.44,wireframe:true}))
  field.position.y=36;core.m.add(field);core.field=field
  f.shaftZ=176
  f.crawler('burrower',-27,7,true)
  f.crawler('strider',39,-140,true)
  if(f.id===2)f.crawler('burrower',-26,-332,true)
  if(f.id===2)for(const e of f.enemies){
    if(e.kind==='reactor'&&!e.core){e.shielded=true;e.goal=false}
  }
  f.stage=f.id===2?'core':'dive'
  if(f.stage==='dive')f.radio('open')
  else core.goal=true
}
export function ascend(f){
  f.stage='climb'
  f.ammo=Math.min(12,f.ammo+5)
  f.radio('climb')
}
function beacon(f,label,x,y,z){
  f.guide={kind:'waypoint',goal:true,label,r:7,pos:new Vector3(x,y,z)}
}
function shaftGuide(f,down){
  const p=f.pos
  if(p.y<15&&p.y>-32&&f.env.shaft(p.x,p.z))f.shaftZ=nearest(p)
  const z=f.shaftZ??=nearest(p)
  const over=dist(p,z)<45||p.y<14&&p.y>-32
  if(down){
    if(over)beacon(f,'Dive',0,-94,z)
    else beacon(f,'Vault shaft',0,48,z)
  }else{
    if(over)beacon(f,'Rise',0,78,z)
    else beacon(f,'Exit shaft',0,-71,z)
  }
}
export function navigate(f){
  const p=f.pos,y=p.y
  f.guide=null
  if(!f.inSpace&&y>605){
    f.inSpace=true
    if(f.stage!=='climb')f.radio('approach',true)
  }else if(f.inSpace&&y<415){
    f.inSpace=false
    f.radio('return',true)
  }
  if(f.stage==='dive'&&y<-39){
    f.shaftZ=null;f.stage='core';f.core.goal=true;f.radio('cave')
  }
  if(f.stage==='core'&&f.core.shielded){
    f.core.field.rotation.y=f.time*.32
    if(f.core.pos.distanceTo(p)<165&&y<-39){
      f.core.shielded=false;f.core.field.visible=false;f.radio('reactor')
      f.sound.fx('gate')
    }
  }
  if(f.stage==='escape'&&y>=30){
    f.shaftZ=null
    if(f.id===0)ascend(f)
    else {
      f.stage='surface'
      for(const e of f.enemies)if(e.kind==='reactor'&&!e.core){e.shielded=false;e.goal=true}
      f.radio('lava')
    }
  }
  if(f.stage==='climb'&&y>=645){
    f.stage='carrier';f.phase=1;f.radio('space')
    const x=Math.min(440,Math.max(-440,p.x-Math.sin(f.yaw)*340))
    const z=Math.min(440,Math.max(-440,p.z-Math.cos(f.yaw)*340))
    f.spawn('boss',x,z,824,true)
    if(f.id===2)f.spawn('heavy',x-92,z-25,773)
  }
  // Return the pilot to the correct layer after a voluntary detour.
  if(f.stage==='dive'||(f.stage==='core'&&y>-39))shaftGuide(f,true)
  else if(f.stage==='escape'||(f.id!==1&&(y<0||y<14&&f.env.shaft(p.x,p.z))&&f.stage!=='core'))shaftGuide(f,false)
  else if(f.stage==='climb'||(f.stage==='carrier'&&y<580))beacon(f,'Rise to orbit',p.x,834,p.z)
  else if(f.stage==='surface'&&y>475)beacon(f,'Dive to surface',p.x,260,p.z)
  else f.shaftZ=null
}
export function guidance(f,input){
  // Hold to line up with a target or follow a shaft. Releasing restores
  // manual control. Shooting during assisted travel takes a deliberate press.
  const target=f.goal
  if(!input.nav||!target||target.dead)return input
  const d=target.pos.clone().sub(f.pos),horizontal=Math.hypot(d.x,d.z)
  const nav=target.kind==='waypoint',gate=target.kind==='gate'
  const clamp=x=>Math.min(1,Math.max(-1,x))
  const off=horizontal<1?0:Math.atan2(-d.x,-d.z)-f.yaw
  const yaw=Math.atan2(Math.sin(off),Math.cos(off))
  const climb=f.blocked&&f.pos.y>0&&f.pos.y<305
  const slope=climb?.59:Math.atan2(d.y,horizontal)
  const pitch=Math.min(nav?.99:1.44,Math.max(nav?-.99:-1.44,slope))
  const standOff=target.shielded?96:150
  const drive=Math.abs(yaw)<.4?(gate?1:nav?clamp((horizontal-6)/68):clamp((d.length()-standOff)/72)):0
  const lift=nav?clamp(d.y/39):climb?1:0
  return {...input,turn:clamp(-yaw*4),tilt:clamp((pitch-f.pitch)*5)*(f.options.invert?-1:1),
    lift,drive,slide:0,dx:0,dy:0,level:false,auto:false,boost:false}
}
