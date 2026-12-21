import assert from 'node:assert/strict'
import test from 'node:test'
import Matter from 'matter-js'
import {begin,create,initial,pack,settle,overlaps,honk,score,step,total,turn,upcoming} from './public/model.js'
globalThis.Matter=Matter

function check(items){
  for(const o of items){
    assert.ok(o.x>=0&&o.x+o.w<=360&&o.y>=-192&&o.y+o.h<=0)
    assert.ok(!items.some(b=>o!==b&&overlaps(o,b)))
  }
}
test('both seats start with the same stock and hazards',()=>{
  assert.deepEqual(initial(387),initial(387))
  assert.notDeepEqual(initial(387).route,initial(386).route)
})
test('loading, turning and unloading preserve the truck boundaries',()=>{
  for(let i=0;i<30;i++){
    const g=initial(i*195)
    for(const o of g.stock.flat()){
      if(i%2)turn(o)
      pack(g.goods,o,i%3?null:{x:150,y:-90})
      check(g.goods)
    }
    g.goods.splice(0,2);settle(g.goods);check(g.goods)
  }
  const cart=[]
  assert.ok(pack(cart,create('sofa'),{x:80,y:-30}))
  assert.ok(cart[0].x<15)
})
test('a careful run can keep every find across all three legs',()=>{
  const g=initial(4)
  g.stock[0].forEach(o=>pack(g.goods,o))
  const value=total(g.goods)
  for(g.leg=0;g.leg<3;g.leg++){
    begin(g)
    for(let i=0;i<6000;i++){
      const h=upcoming(g)
      if(h?.kind==='car')honk(g)
      const speed=h&&h.kind!=='car'&&h.at-g.dist<350?h.limit-1:48
      if(step(g,g.speed<speed,g.speed>speed+3,()=>{}))break
    }
    assert.equal(g.engine,null)
  }
  assert.equal(g.clean,12)
  assert.equal(g.penalty,0)
  assert.equal(total(g.goods),value)
  assert.ok(score(g)>value+180)
})
test('rushing can eject unsecured items but a strap holds through the bridge',()=>{
  const g=initial(9)
  g.leg=2
  g.stock[0].forEach(o=>pack(g.goods,o))
  g.goods[0].fixed=true
  begin(g)
  for(let i=0;i<4000;i++)if(step(g,true,false,()=>{}))break
  assert.ok(g.storrowed&&g.penalty>=250)
  assert.ok(g.lost.length>0)
  assert.equal(g.goods[0].id,'sofa')
  assert.equal(g.goods[0].value,245)
})

