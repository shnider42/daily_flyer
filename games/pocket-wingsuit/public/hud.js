import {clamp,pad,predict,distanceToPad} from './flight.js'
const canvas=document.getElementById('hud'),c=canvas.getContext('2d')
const white='#f6ffff',teal='#80ffe2',amber='#ffbe68',dark='rgba(1,17,31,.67)',danger='#ff653d'
let w,h,px,k,portrait,safeTop=0,safeLeft=0
export function resizeHud(){
  w=canvas.clientWidth;h=canvas.clientHeight;px=Math.min(2,devicePixelRatio||1)
  canvas.width=Math.round(w*px);canvas.height=Math.round(h*px)
  k=clamp(h/850,.9,1.55);portrait=w<h*.98
  const tools=document.querySelector('#tools').getBoundingClientRect()
  safeTop=Math.max(12,tools.top);safeLeft=Math.max(12,w-tools.right)
}
function path(points,color,width=1.5,closed=false){
  c.beginPath();c.moveTo(points[0],points[1])
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
  c.strokeStyle=color;c.lineWidth=width;c.stroke()
  if(closed){c.fillStyle=color;c.fill()}
}
function rect(x,y,a,b,color){c.fillStyle=color;c.fillRect(x,y,a,b)}
function text(t,x,y,size=16,color=white,align='center'){
  c.fillStyle=color;c.textAlign=align;c.font='600 '+Math.floor(size*k)+'px Hud, sans-serif';c.textBaseline='middle'
  c.fillText(t,x,y)
}
function circle(x,y,r,color,weight=1){
  c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.lineWidth=weight;c.strokeStyle=color;c.stroke()
}
function panel(x,y,value,unit,left,alert){
  c.save();c.translate(x,y)
  const sign=left?1:-1,tint=alert?amber:teal
  const a=portrait?54*k:64*k
  rect(-a/2,-24*k,a,48*k,dark)
  rect(sign*a/2,-24*k,sign*2,48*k,tint)
  text(value,0,-6*k,25,white);text(unit,0,12*k,14,tint)
  if(!portrait&&h>490){
    for(let i=-9;i<=9;i++){
      const len=(i%3?5:12)*k
      path([sign*(a/2+5),i*10*k,sign*(a/2+5+len),i*10*k],i===0?tint:'#d9fffaad',1.4)
    }
  }
  c.restore()
}
function marker(s,view,aim){
  const {x,y,back}=view.project(aim.x,aim.y,aim.d)
  const dx=aim.x-s.x,dz=aim.d-s.d
  const dist=Math.hypot(dx,dz)
  const isPad=aim===pad
  const tint=isPad?amber:teal
  if(isPad&&dist<18)return
  const bound=portrait?.70:.82
  if(x<w*.085||x>w*.915||y<h*.13||y>h*bound||back){
    const course=Math.atan2(dx,dz)-s.yaw
    let theta=Math.atan2(y-h*.5,x-w*.5)
    if(back)theta=Math.sin(course)>0?0:Math.PI
    const nx=Math.cos(theta),ny=Math.sin(theta)
    const r=Math.min(.37*w/(Math.abs(nx)||.001),.2*h/(Math.abs(ny)||.001))
    c.save();c.translate(w*.5+nx*r,h*.48+ny*r);c.rotate(theta)
    path([-6,-9,7,0,-6,9],white,4)
    path([-14,-9,-1,0,-14,9],tint,3)
    c.restore()
  }else{
    c.save();c.translate(x,y)
    const size=isPad?15:8
    path([0,-size,size,0,0,size,-size,0,0,-size],tint,1.8)
    c.restore()
  }
}
function radar(s,aim,small){
  const r=small?31:53*k,x=small?w*.5:safeLeft+62*k,y=small?safeTop+86:h-87*k
  c.save();c.translate(x,y)
  c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.fillStyle=dark;c.fill();c.clip()
  circle(0,0,r-1,'#ddfaff7a',1.5);circle(0,0,.57*r,'#defaff44')
  path([-r,0,r,0],'#defaff44');path([0,r,0,-r],'#defaff44')
  const yaw=s.yaw,dx=aim.x-s.x,dz=aim.d-s.d
  c.translate(0,r*.38)
  const scale=r/(s.phase==='chute'?300:530)
  c.rotate(-yaw)
  const chain=s.phase==='fly'?s.course.gates.slice(s.next,s.next+3):[pad]
  let x1=0,y1=0
  for(const a of chain){
    const X=(a.x-s.x)*scale,Y=(s.d-a.d)*scale
    path([x1,y1,X,Y],a===aim?teal:'#99dddbaa')
    circle(X,Y,a.r*scale,a===aim?teal:'#e3ffffa0',1.5)
    x1=X;y1=Y
  }
  c.rotate(yaw)
  const angle=Math.atan2(dx,dz)-yaw
  const mag=Math.min(Math.hypot(dx,dz)*scale,Math.cos(angle)>0?r*.89:r*.47)
  rect(Math.sin(angle)*mag-2,-Math.cos(angle)*mag-2,5,5,amber)
  path([-5,4,0,-7,5,4,0,2,-5,4],white,1,true)
  c.restore()
}
export function cues(s){
  const distance=distanceToPad(s),p=predict(s)
  const pull=s.phase==='fly'&&(s.next>=10||distance<480)&&distance<=p.range+76
  const warning=s.phase==='fly'&&s.clearance<Math.max(32,-s.vy*1.5)
  const stall=s.phase==='fly'&&s.speed<30
  return {distance,pull,warning,stall}
}
export function paint(s,view,note,padMode,steady){
  if(w!==canvas.clientWidth||!w)resizeHud()
  c.setTransform(px,0,0,px,0,0);c.clearRect(0,0,w,h)
  if(!s)return
  if(s.phase==='crash'){
    if(!steady)rect(0,0,w,h,'rgba(255,103,61,'+Math.max(0,.5-s.fall*2)+')')
    text('IMPACT',w*.5,h*.25,34,white)
    return
  }
  const small=w<720||h<515
  const touch=document.body.classList.contains('touch')
  const scale=small&&h<510?.9:k
  const u=cues(s)
  const aim=(s.phase==='fly'&&s.course.gates[s.next])||pad
  const dist=Math.round(aim===pad?u.distance:Math.hypot(aim.x-s.x,aim.d-s.d,aim.y-s.y))
  const off=aim===pad?'LZ':'GATE '+String(s.next+1).padStart(2,'0')
  const X=w*.5,Y=h*.5
  c.shadowColor='#04111d';c.shadowBlur=3
  const a=safeLeft,b=safeTop
  rect(a,b,small?157:204*k,41*scale,dark)
  rect(a,b,3,41*scale,teal)
  text(String(Math.floor(s.score)).padStart(5,'0'),a+12,b+20*scale,small?22:25,white,'left')
  text(s.gates+' / 10',a+(small?88:105*k),b+20*scale,18,teal,'left')
  if(!small){
    const arc=Math.min(w*.21,259*k)
    const delta=arc/52
    c.save();c.translate(X,b+9)
    const degrees=s.yaw*180/Math.PI
    for(let n=Math.floor(degrees/5)-5;n<=Math.floor(degrees/5)+5;n++){
      const pos=(n*5-degrees)*delta
      path([pos,0,pos,n%2?4:9],white,1.3)
      if(!(n%2))text(String((n*5+36000)%360).padStart(3,'0'),pos,19*k,13)
    }
    path([-6,-6,0,0,6,-6],teal,2)
    c.restore()
  }
  const labelY=small?(portrait?b+55:b+12):b+55*k
  const labelX=small&&portrait?a+70:X
  rect(labelX-68*k,labelY-11*k,136*k,23*k,dark)
  text(off+'    '+dist+' M',labelX,labelY,16,aim===pad?amber:white)
  if(!small||portrait)radar(s,aim,small)
  const panelY=portrait?h*.415:Y
  panel(a+33*k,panelY,Math.round(s.speed*2.23694),'MPH',true,u.stall)
  panel(w-a-33*k,panelY,Math.max(0,Math.round(s.clearance)),'AGL M',false,u.warning)
  c.save();c.translate(X,Y);c.rotate(-s.bank*.43)
  const arm=clamp(w*.074,35,120)
  for(const sign of [-1,1]){
    path([sign*arm,0,sign*(arm+24*k),0,sign*(arm+24*k),-6],white,1.3)
    path([sign*arm,-24*k,sign*(arm+14*k),-24*k],white,1)
    path([sign*arm,24*k,sign*(arm+14*k),24*k],white,1)
  }
  c.restore()
  if(s.phase==='fly'){
    const v=view.project(s.x+Math.sin(s.yaw)*Math.cos(s.pitch)*200,s.y+Math.sin(s.pitch)*200,s.d+Math.cos(s.yaw)*Math.cos(s.pitch)*200)
    circle(v.x,v.y,6*k,white,1.8)
    path([v.x-16*k,v.y,v.x-6*k,v.y],white);path([v.x+6*k,v.y,v.x+16*k,v.y],white);path([v.x,v.y-12*k,v.x,v.y-6*k],white)
    if(s.speed>62&&!steady){
      c.shadowBlur=0
      for(let j=0;j<28;j++){
        const angle=j*2.718,dx=Math.sin(angle),dy=Math.cos(angle)
        const r=.31+((s.time*1.4+j*.57)%1)*.38
        path([X+w*dx*r,Y+h*dy*r,X+w*dx*(r+.048),Y+h*dy*(r+.048)],'#e8f7ff55',1)
      }
    }
  }
  marker(s,view,aim)
  let tag='',col=white
  if(u.pull){tag='PULL CHUTE';col=amber}
  else if(u.warning){tag='TERRAIN   /   FLARE';col=amber}
  else if(u.stall){tag='STALL   /   DIVE';col=amber}
  else if(s.open>.92&&s.clearance<14){tag='FLARE FOR LANDING';col=teal}
  else if(note.until>s.time){tag=note.text;col=note.color||teal}
  else if(s.phase==='fly'&&s.clearance<60){tag='PROXIMITY   +'+Math.floor(s.low*10)/10+' S';col=teal}
  else if(s.phase==='chute'&&s.open>.9){tag='CANOPY   /   '+Math.round(u.distance)+' M TO TARGET'}
  if(tag){
    const y=small?(portrait?b+152:b+50):b+95*k
    c.font='600 '+Math.floor(17*k)+'px Hud'
    const wide=c.measureText(tag).width+28
    rect(X-wide/2,y-15*k,wide,30*k,dark)
    rect(X-wide/2,y-15*k,3,30*k,col)
    text(tag,X,y,17,col)
  }
  c.shadowBlur=0
}
