import {world} from './parks.js'
export function map(canvas,park,run,full=false){
 const ctx=canvas.getContext('2d'),scale=canvas.width/76
 ctx.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2)
 ctx.fillStyle='#111321dc';ctx.fillRect(-38,-46,76,92)
 ctx.fillStyle='#353643';ctx.fillRect(-32,-44,64,88)
 for(const s of park.shapes){
  ctx.beginPath()
  for(const u of [-1,1])for(const v of [-1,1])ctx.lineTo(...world(s,u*s.width/2,(u*v+1)/2*s.length))
  ctx.fillStyle=s.type==='room'?'#ef5583':s.tag>=0?'#deb33c':s.type==='vert'?'#5b7590':'#626577'
  ctx.fill()
  if(s.tag>=0){
    ctx.save();ctx.translate(...world(s,0,2.6));ctx.rotate(-s.yaw);ctx.fillStyle='#242536'
    ctx.beginPath();ctx.moveTo(0,-1.6);ctx.lineTo(1.7,1);ctx.lineTo(-1.7,1);ctx.fill();ctx.restore()
  }
 }
 ctx.strokeStyle='#29e6d2';ctx.lineWidth=full?.66:1.27
 for(const r of park.rails){ctx.beginPath();ctx.moveTo(r.x,r.z);ctx.lineTo(r.endX,r.endZ);ctx.stroke()}
 for(const item of park.items){
   if(run?.found.has(item.id))continue
   ctx.fillStyle=item.type==='letter'?'#e0ff34':item.type==='cone'?'#ff7f40':'white'
   if(item.type==='letter'&&full){
     ctx.font='bold 4px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
     ctx.fillText(item.label,item.x,item.z)
   }else{
     ctx.beginPath();ctx.arc(item.x,item.z,full?1.1:1.5,0,Math.PI*2);ctx.fill()
   }
 }
 if(run?.marker){
   const {x,z}=run.marker
   ctx.strokeStyle='#fff';ctx.lineWidth=.66;ctx.beginPath()
   ctx.arc(x,z,2.5,0,Math.PI*2);ctx.stroke()
 }
 const p=run?.p||park.spawn
 ctx.save();ctx.translate(p.x,p.z);ctx.rotate(-(run?.heading||0))
 ctx.fillStyle='white';ctx.strokeStyle='#0d0e19';ctx.lineWidth=.7
 ctx.beginPath();ctx.moveTo(0,-4);ctx.lineTo(3,3);ctx.lineTo(0,1.7);ctx.lineTo(-3,3);ctx.closePath();ctx.stroke();ctx.fill();ctx.restore()
}
