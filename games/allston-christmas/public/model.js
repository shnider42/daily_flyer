// All distances are in the truck's illustrated coordinate system, forward is right.
export const catalog = {
  sofa: ['Velvet sofa',147,76,245], fridge: ['Fridge',70,149,290],
  tv: ['Tube TV',78,64,130], chair: ['Armchair',78,80,145],
  plant: ['Monstera',55,92,85], lamp: ['Floor lamp',44,118,115],
  dresser: ['Dresser',108,82,220], guitar: ['Guitar',48,112,240],
  box: ['Rare vinyl',64,60,155], arcade: ['Arcade',82,145,420],
  desk: ['Oak desk',131,76,255], fish: ['Fish tank',90,57,180],
  mattress: ['Mattress',155,51,95]
}
export const streets = ['Harvard Ave','Brighton Ave','Storrow Drive','Oak Square']
const pools = [
  ['sofa','tv','plant','fridge','box','chair'],
  ['guitar','desk','lamp','fish','dresser'],
  ['arcade','mattress','chair','box','guitar']
]
export function create(id, stolen=false){
  const [name,w,h,value]=catalog[id]
  return {id,name,w,h,value,x:0,y:0,turned:false,fixed:false,stolen}
}
export const total = items=>items.reduce((v,o)=>v+o.value,0)
export const clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
export function initial(seed){
  let state = seed >>> 0
  const rnd=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
  const route = [
    ['hole','car','hump'], ['hump','car','hole','car'], ['hole','car','hump','bridge','hole']
  ].map((list,i)=>{
    if (i===1 && rnd()>.5) list.reverse()
    const hazards=list.map((kind,index)=>({kind,at:1060+index*1410+Math.floor(rnd()*170),done:false,clear:false,limit:kind==='bridge'?15:kind==='hump'?18:22}))
    return {hazards,length:hazards.at(-1).at+970}
  })
  const stock=pools.map(ids=>ids.map(id=>create(id)))
  if(rnd()>.5) [stock[0][5],stock[1][2]]=[stock[1][2],stock[0][5]]
  return {route,stock,leg:0,dist:0,speed:0,goods:[],lost:[],penalty:0,elapsed:0,clean:0,storrowed:false,damaged:0,road:0}
}
export function turn(o){[o.w,o.h]=[o.h,o.w];o.turned=!o.turned}
export function overlaps(a,b){return a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y}
// Candidate edges make taps quick. For dragging, prefer the nearest supported slot.
export function fit(items,o,point){
  const others=items.filter(b=>b!==o)
  const xs=[0,360-o.w],ys=[-o.h]
  if(point) xs.push(Math.round(clamp(point.x-o.w/2,0,360-o.w)))
  for(const b of others){
    xs.push(b.x-o.w,b.x+b.w,b.x,b.x+b.w-o.w)
    ys.push(b.y-o.h)
  }
  let best=Infinity,slot
  for(const x of xs) for(const y of ys){
    if(x<0||x+o.w>360||y< -192||y+o.h>0) continue
    if(others.some(b=>overlaps({x,y,w:o.w,h:o.h},b)))continue
    if(y+o.h<0&&!others.some(b=>b.y===y+o.h&&x+o.w-6>b.x&&x+6<b.x+b.w))continue
    let cost=point?Math.hypot(point.x-x-o.w/2,point.y-y-o.h/2):-y*400-x
    if(cost<best){best=cost;slot={x,y}}
  }
  return slot
}
export function pack(items,o,point,allowRotation=true){
  let slot=fit(items,o,point)
  if(!slot&&allowRotation){turn(o);slot=fit(items,o,point);if(!slot)turn(o)}
  if(!slot)return false
  Object.assign(o,slot)
  if(!items.includes(o))items.push(o)
  return true
}
export function settle(items){
  for(const o of [...items].sort((a,b)=>b.y+b.h-a.y-a.h)){
    if(o.fixed)continue
    let ground=0
    for(const b of items)if(b!==o&&b.y>=o.y+o.h&&b.x<o.x+o.w&&b.x+b.w>o.x)ground=Math.min(ground,b.y)
    o.y=ground-o.h
  }
}
export function bonus(g){return g.goods.length?Math.max(0,Math.floor(620-g.elapsed*8)):0}
export function score(g){return total(g.goods)+bonus(g)+g.clean*15-g.penalty}
export function upcoming(g){
  return g.route[g.leg].hazards.find(h=>!h.done && h.at-g.dist<880)
}
export function begin(g){
  const {Engine,Bodies,Composite}=globalThis.Matter
  const e=Engine.create({positionIterations:9,velocityIterations:7})
  e.gravity.y=1.14
  // The truck is a non-inertial frame. Static cargo is tied to the rails.
  const wall={isStatic:true,friction:.43}
  Composite.add(e.world,[
    Bodies.rectangle(181,13,362,26,wall),
    Bodies.rectangle(371,-96,22,196,wall),
    Bodies.rectangle(180,-204,360,24,wall)
  ])
  for(const o of g.goods) {
    o.body=Bodies.rectangle(o.x+o.w/2,o.y+o.h/2,o.w-1,o.h-1,{
      isStatic:o.fixed,friction:o.id==='mattress'?.56:.29,frictionStatic:1.3,
      frictionAir:.008, restitution:.09,chamfer:{radius:2}
    })
    Composite.add(e.world,o.body)
  }
  g.engine=e;g.speed=0;g.dist=0
}
export function honk(g){
  const h=upcoming(g)
  if(h?.kind==='car'&&!h.clear) {h.clear=true;h.honk=g.dist;return true}
  return false
}
function impact(g,h,emit){
  const {Body}=globalThis.Matter
  h.done=true
  const car=h.kind==='car',bridge=h.kind==='bridge'
  if(car?h.clear:g.speed<=h.limit+.49){
    g.clean++
    if(bridge)h.clear=true
    emit('clean',h)
    return
  }
  const severity=bridge?1.4:car?1:clamp((g.speed-h.limit)/24,.12,1.15)*(h.kind==='hole'?.69:1)
  h.hit=true
  if(bridge){g.storrowed=true;g.penalty+=250}
  else if(car)g.penalty+=75
  let damage=0
  for(const o of g.goods){
    if(o.fixed)continue
    const b=o.body
    Body.setVelocity(b,{x:b.velocity.x*.35-severity*(3.3+(o.y< -100?1.9:.25)),y:-severity*(h.kind==='hump'?13:8)})
    Body.setAngularVelocity(b, (b.position.x<100?-.12:.08)*severity)
    const loss=Math.min(o.value-10,Math.round(severity*o.value*(['fish','lamp','tv'].includes(o.id)?.38:.145)))
    damage+=loss;o.value-=loss
  }
  g.damaged+=damage
  g.speed*=bridge?.1:car?.25:.8
  emit('hit',h,damage)
}
// 60 Hz fixed step, independent of rendering and input sampling.
export function step(g,gas,brake,emit){
  const {Engine,Composite}=globalThis.Matter
  const old=g.speed
  g.elapsed+=1/60
  g.speed=clamp(old+(brake?-37:gas?14-old*.105:-6)/60,0,48)
  g.engine.gravity.x=(old-g.speed)*.48
  const dx=g.speed*9/60
  g.dist+=dx;g.road+=dx
  const h=upcoming(g)
  if(h&&g.dist>=h.at)impact(g,h,emit)
  Engine.update(g.engine,1000/60)
  for(let j=g.goods.length-1;j>=0;j--){
    const o=g.goods[j]
    if(o.body.position.x< -4||o.body.position.y>12){
      g.goods.splice(j,1);g.lost.push(o);Composite.remove(g.engine.world,o.body)
      emit('lost',o)
    }
  }
  if(g.dist>=g.route[g.leg].length){
    // Preserve the original feasible layout at the next curb, letting loose stacks settle.
    for(const o of g.goods)delete o.body
    settle(g.goods);g.engine=null;g.speed=0
    return true
  }
  return false
}
