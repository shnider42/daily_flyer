import {Vector3} from './vendor/three.module.js'
const gold='#ffd461',cyan='#70eeff',red='#ff6455',green='#77ffc3',white='#eefbff'
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),tau=2*Math.PI
const p=new Vector3(),d=new Vector3()
export function paint(c,f,w,h,touch,insignia){
 c.clearRect(0,0,w,h)
 const unit=clamp(Math.min(h/720,w/1220),.78,1.85),thin=w<700||h<510
 const panel=f.options.view===0,compact=thin||touch
 const bottom=panel&&!compact?h*.195:compact?40:72
 const cam=f.camera
 const font=(s)=>Math.round(s*unit)
 function text(str,x,y,s=16,col=white,align='center',strong=false){
   c.font=(strong?font(s+3)+'px Barlow':font(s)+'px DM')+', monospace'
   c.textAlign=align;c.textBaseline='middle';c.fillStyle=col;c.fillText(str,x,y)
 }
 function line(x,y,x2,y2,col,weight=1){
   c.strokeStyle=col;c.lineWidth=weight;c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke()
 }
 function poly(pts,fill,stroke='',th=1){
   c.beginPath();c.moveTo(...pts[0]);for(let j=1;j<pts.length;j++)c.lineTo(...pts[j])
   c.closePath();c.fillStyle=fill;c.fill()
   if(stroke){c.lineWidth=th;c.strokeStyle=stroke;c.stroke()}
 }
 function circle(x,y,r,col,sw=0){
   c.beginPath();c.arc(x,y,r,0,tau)
   if(sw){c.lineWidth=sw;c.strokeStyle=col;c.stroke()}else{c.fillStyle=col;c.fill()}
 }
 function rect(x,y,a,b,col){c.fillStyle=col;c.fillRect(x,y,a,b)}
 function bar(x,y,a,b,k,col,n=18){
   const v=a/n
   for(let j=0;j<n;j++)rect(x+j*v,y,Math.max(1,v-1.6),b,j/n<k?col:'#365266')
 }
 function project(target){
    p.copy(target).project(cam)
    return [(p.x+1)*w*.5,(1-p.y)*h*.5,p.z>1||p.z<0]
 }
 function vignette(amt,col){
   let g=c.createRadialGradient(w*.5,h*.5,h*.21,w*.5,h*.5,Math.max(w,h)*.57)
   g.addColorStop(0,'transparent');g.addColorStop(1,col)
   c.globalAlpha=amt;rect(0,0,w,h,g);c.globalAlpha=1
 }
 if(f.hot){
    for(let i=0;i<36;i++){
      const a=i*2.4,r=((i*.19+f.time*1.9)%1)*.56+.21,dx=Math.sin(a)*w,dy=Math.cos(a)*h
      line(w/2+dx*r,h/2+dy*r,w/2+dx*(r+.079),h/2+dy*(r+.079),'#a9faff8c',2)
    }
    vignette(.45,'#47bfff')
 }
 if(f.time-f.lastHit<.5)vignette(1-(f.time-f.lastHit)*2,'#ff2100')
 if(f.hull<25)vignette(.32+.14*Math.sin(8*f.time),'#ff3300')
 // Freestanding markers stay attached to world objects as the craft banks.
 c.shadowColor='#001326';c.shadowBlur=3;c.shadowOffsetY=1
 const target=f.pos.clone().addScaledVector(f.forward,225)
 const [cx,cy]=project(target)
 const goal=f.goal
 const contacts=[...f.depots,...f.enemies]
 if(f.guide)contacts.push(f.guide)
 for(const e of contacts){
   if(!f.showMarker(e)||e.dead||e.ready>f.time)continue
   const range=f.pos.distanceTo(e.pos)
   if(range>760&&e!==goal)continue
   const [x,y,behind]=project(e.pos)
   if(behind||x<8||x>w-8||y<30||y>h-bottom*.77)continue
   const locked=f.lock===e,near=goal===e,heal=!e.kind,marked=e.goal&&e.kind!=='gate'||near
   if(e.kind==='gate'&&!near)continue
   const col=heal?green:locked&&f.aim?green:marked?gold:'#ff9272'
   const size=clamp((e.r||9)*h*.81/Math.max(1,range),unit*(near?18:10),Math.min(w,h)*.2)
   if(heal){
     line(x-6,y,x+6,y,green,3);line(x,y-6,x,y+6,green,3)
     if(range<165)text('REPAIR',x,y+19,13,green)
     continue
   }
   if(marked||locked){
    for(let a of [-1,1])for(let b of [-1,1]){
      line(x+a*size,y+b*size,x+a*size*.55,y+b*size,col,2)
      line(x+a*size,y+b*size,x+a*size,y+b*size*.55,col,2)
    }
    if(locked||near){
      const label=near&&f.blocked?'OBSTRUCTED':(locked?(f.aim?'LOCK  ':''):'')+e.label.toUpperCase()
      text(label,clamp(x,74,w-74),y-size-15*unit,14,col)
      if(e.hp<e.max)bar(x-38*unit,y+size+4,76*unit,4,e.hp/e.max,red,15)
      if(near||!goal||Math.abs(project(goal.pos)[0]-x)>64)
        text(Math.ceil(range)+' M',x,y+size+18*unit,14,col)
    }
   }else{
     poly([[x-5,y-size-5],[x+5,y-size-5],[x,y-size]],red)
   }
 }
 if(goal&&!goal.dead){
   let [x,y,behind]=project(goal.pos)
   if(behind||x<8||x>w-8||y<30||y>h-bottom*.77){
     let dx=(x-w/2)*(behind?-1:1),dy=(y-h/2)*(behind?-1:1)
     if(goal.kind==='waypoint'&&Math.hypot(goal.pos.x-f.pos.x,goal.pos.z-f.pos.z)<45){dx=0;dy=f.pos.y-goal.pos.y}
     else if(behind){dx=Math.sign(dx||1)*w;dy*=.15}
     const a=Math.atan2(dy,dx)
     c.save();c.translate(w*.5+Math.cos(a)*Math.min(w*.35,h*.35),h*.47+Math.sin(a)*h*.25)
     c.rotate(a);poly([[12,0],[-7,-10],[-3,0],[-7,10]],gold,'#3e301a');c.restore()
   }
 }
 if(f.time-f.lastHit<1.25&&f.dirHit){
    c.save();c.translate(cx,cy);c.rotate(Math.atan2(f.dirHit.dot(f.right),f.dirHit.dot(f.forward)))
    poly([[-12,-65],[0,-76],[12,-65],[0,-70]],red);c.restore()
 }
 const k=clamp(22*unit,16,44),aim=f.confirm>0?'#ffb449':white
 for(const s of [-1,1]){
   line(cx+s*k*.5,cy,cx+s*k*1.35,cy,aim,2)
   line(cx,cy+s*k*.55,cx,cy+s*k*.93,aim,1.6)
   for(let b of [-1,1])if(f.confirm>0)line(cx+s*7,cy+b*7,cx+s*14,cy+b*14,gold,2.5)
 }
 circle(cx,cy,2.1,aim)
 if(f.nextShot>f.time+.045)circle(cx,cy,5,'#bbffff77')
 c.shadowBlur=0;c.shadowOffsetY=0
 // Cockpit with recessed multifunction displays, coaming, fasteners and status lamps.
 const metal=c.createLinearGradient(0,h-bottom,0,h)
 ;['#96acbd','#364658','#151e29','#273647','#0a111a'].forEach((s,i)=>metal.addColorStop([0,.062,.22,.51,1][i],s))
 if(panel&&!compact){
   for(const s of [1,-1]){
      c.save();if(s<0){c.translate(w,0);c.scale(-1,1)}
      const rail=c.createLinearGradient(0,0,w*.07,0);rail.addColorStop(0,'#0c1422');rail.addColorStop(.67,'#4a586c');rail.addColorStop(1,'#142034')
      poly([[0,h*.52],[w*.05,h*.74],[w*.17,h*.875],[0,h*.93]],rail,'#899298',3)
      poly([[0,h*.605],[w*.04,h*.76],[w*.11,h*.84],[0,h*.88]],'#111b29','#576976',3)
      for(let j=0;j<5;j++)line(3,h*(.72+j*.018),w*(.01+j*.007),h*(.72+j*.018),'#44556b',4)
      poly([[0,h*.78],[w*.208,h*.815],[w*.275,h*.88],[w*.465,h*.91],[w*.5,h],[0,h]],metal,'#71829b',2)
      for(let j=0;j<8;j++){
       rect(w*(.31+.012*j),h*.932,w*.008,6*unit,j<3?'#fe9f35':j===6?green:'#50677e')
       rect(w*(.31+.012*j),h*.956,w*.008,7*unit,'#060e16')
      }
      for(let [a,b] of [[.011,.839],[.226,.857],[.278,.94],[.011,.971]]){
        circle(w*a,h*b,5*unit,'#101622');circle(w*a,h*b-1,3*unit,'#69737b')
        line(w*a-2,h*b,w*a+2,h*b,'#2a333d',1.5)
      }
      c.restore()
   }
   poly([[w*.38,h],[w*.398,h*.88],[w*.448,h*.796],[w*.552,h*.796],[w*.602,h*.88],[w*.62,h]],metal,'#8090a0',2)
   const y=h-bottom*.87,a=w*.209,b=bottom*.8
   for(const x of [w*.031,w*.76]){
     rect(x-4,y-4,a+8,b+8,'#425160');rect(x-2,y-3,a+4,b+4,'#020911');rect(x,y,a,b,'#071e29')
     for(let j=0;j<b;j+=4)rect(x,y+j,a,1,'#15303a')
   }
   const row=(x,i,s,value,col,v,t)=>{
      const yy=y+b*(.16+i*.33)
      text(s,w*x,yy,15,col,'left');text(value,w*(x+.183),yy,15,col,'right')
      if(v!=null)bar(w*x,yy+b*.105,w*.183,Math.max(4,h*.009),v,col,23)
      if(t)line(w*x,yy+b*.16,w*(x+.18),yy+b*.16,'#21475b')
   }
   row(.044,0,'SHIELDS',Math.ceil(f.shield)+'%',cyan,f.shield*.01)
   row(.044,1,'HULL',Math.ceil(f.hull)+'%',f.hull<29?red:green,f.hull*.01)
   row(.044,2,'BOOST',Math.floor(f.boost)+'%',gold,f.boost*.01)
   row(.773,0,'PULSE GUN','∞',cyan,null,true)
   row(.773,1,'MISSILES',String(f.ammo).padStart(2,'0'),gold,null,true)
   row(.773,2,'ROLL',f.time>=f.rollReady?'READY':(f.rollReady-f.time).toFixed(1),green)
   for(const s of [-1,1]){
     text((s<0?Math.round(f.speed)+' M/S':Math.round(f.pos.y)+' M ALT'),w*(.5+s*.159),h*.899,16,white)
   }
 }else{
   let y=h-31*unit
   if(compact&&touch)y=h-28
   const a=Math.min(166*unit,w*.295),x=w*.037
   rect(0,y-10,w,h-y+10,'#021223cd')
   text('SH '+Math.ceil(f.shield),x,y,14,cyan,'left')
   text('HULL '+Math.ceil(f.hull),x+a,y,14,f.hull<30?red:green,'right')
   bar(x,y+9,a,4,f.shield*.01,cyan)
   text('MSL '+f.ammo,w-x-a,y,14,gold,'left')
   text('BST '+Math.round(f.boost),w-x,y,14,white,'right')
   bar(w-x-a,y+9,a,4,f.boost*.01,gold)
   if(w<590)text(Math.round(f.speed)+' M/S',w/2,y+3,14,white)
 }
 const top=Math.max(10,unit*13,f.safeTop||0)
 const rad=panel&&!compact?Math.min(h*.093,w*.078):clamp(Math.min(h,w)*.077,26,60)
 const rx=w*.5,ry=w<590?top+78:h-rad-(panel&&!compact?4:6)
 circle(rx,ry,rad+4,'#020810')
 circle(rx,ry,rad+2,'#728392',2);circle(rx,ry,rad,'#021722ed')
 circle(rx,ry,rad*.94,'#50c9d7',1.1);circle(rx,ry,rad*.49,'#386571',1)
 for(let dx of [-1,1])line(rx,ry,rx+dx*rad*.65,ry-rad*.67,'#327285')
 for(const e of contacts){
   if(!f.showMarker(e)||e.dead||e.ready>f.time||e.kind==='gate'&&e!==goal)continue
   d.subVectors(e.pos,f.pos)
   let x=d.dot(f.right),y=d.x*Math.sin(f.yaw)+d.z*Math.cos(f.yaw)
   const sc=rad*.86/Math.max(Math.hypot(x,y),390);x*=sc;y*=sc
   const co=e===goal?gold:!e.kind?green:e.goal?'#f1a147':red
   const n=e===goal?4:2.4
   rect(rx+x-n,ry+y-n,n*2,n*2,co)
 }
 poly([[rx,ry-6],[rx+4,ry+5],[rx,ry+3],[rx-4,ry+5]],white)
 const len=thin?Math.min(w-125,275):340*unit
 poly([[0,top],[len,top],[len-15,top+36*unit],[0,top+36*unit]],'#02172bee')
 rect(0,top,4,36*unit,gold)
 if(insignia.complete&&insignia.naturalWidth)c.drawImage(insignia,10,top+3,30*unit,30*unit)
 const hint=touch?'NAV':f.pad?'LS':'G'
 const direction=f.guide?.label.replace('Rise to orbit','Climb').replace('Dive to surface','Descend')
 const objective=f.guide?direction.toUpperCase()+'  /  HOLD '+hint:f.stage==='core'?(goal?.shielded?'CLOSE TO 165 M':'VAULT CORE'):f.phase===2?'WAVE '+f.wave+'  /  '+f.enemies.filter(e=>e.goal&&!e.dead).length+' LEFT':f.phase?f.id===1?'REACTOR':f.id===2?'COMMAND SHIP':'CARRIER':f.spec.group.toUpperCase()+'   '+f.step+' / '+f.spec.objectives.length
 text(objective,15+33*unit,top+18*unit,17,gold,'left',true)
 const band=f.pos.y>600?'ORBIT':f.pos.y>401?'CLOUDS':f.pos.y<0?'SUBSURFACE':'ATMO'
 const readout=band+'   '+Math.round(f.pos.y)+' M'
 rect(0,top+36*unit,160*unit,23*unit,'#02172bcc')
 text(readout,12,top+48*unit,14,cyan,'left')
 if(!thin){
   rect(w*.5-76*unit,top,152*unit,33*unit,'#05182cc9')
   text(String(f.points).padStart(7,'0'),w/2,top+16*unit,18,white)
 }
 if(f.time<f.until){
   const s=thin?14:17,yy=w<590?h*.26:top+66*unit
   const l=Math.min(w-12,(f.message.length*.62+3)*s*unit)
   rect(w/2-l/2,yy-15*unit,l,30*unit,'#061321da')
   c.font=font(s+3)+'px Barlow, monospace';c.textAlign='center';c.textBaseline='middle';c.fillStyle=white;c.fillText(f.message.toUpperCase(),w*.5,yy,l-12)
 }
 if(f.time<8&&f.id===0&&!f.step&&!f.options.auto){
   const s=touch?(f.options.touchfire?'DRAG TO AIM    /    AUTO FIRE':'DRAG TO AIM    /    HOLD FIRE'):f.pad?'RIGHT STICK TO AIM    /    RT TO FIRE':'ARROWS TO AIM    /    HOLD SPACE TO FIRE'
   const y=h*(f.options.view===1?.54:.69)
   rect(w*.5-Math.min(w*.46,192*unit),y-15*unit,Math.min(w*.92,384*unit),30*unit,'#021426aa')
   text(s,w*.5,y,15,white)
 }
}
